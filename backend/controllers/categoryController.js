import mongoose from "mongoose";
import Category from "../models/Category.js";
import Product, { slugify } from "../models/Product.js";
import { escapeRegex, isValidImageUrlOrPath } from "../utils/productHelpers.js";
import { seedCategories } from "../utils/seedService.js";

// @desc    Get visible public categories (tree + flat list)
// @route   GET /api/categories
export const getPublicCategories = async (req, res, next) => {
  try {
    const categories = await Category.find({
      isArchived: { $ne: true },
      isVisible: true,
    })
      .sort({ level: 1, sortOrder: 1, name: 1 })
      .lean();

    // Compute live product counts by type and category
    const activeProducts = await Product.find(
      { isArchived: { $ne: true }, isVisible: true, status: "Active" },
      { type: 1, category: 1, subCategory: 1, categoryRef: 1, sellingPrice: 1 }
    ).lean();

    const parents = categories.filter((c) => c.level === 0 || !c.parentCategory);
    const children = categories.filter((c) => c.level === 1 && c.parentCategory);

    const tree = parents.map((parent) => {
      const parentIdStr = parent._id.toString();
      const subs = children
        .filter((ch) => ch.parentCategory && ch.parentCategory.toString() === parentIdStr)
        .map((ch) => {
          const matched = activeProducts.filter(
            (p) =>
              (p.categoryRef && p.categoryRef.toString() === ch._id.toString()) ||
              p.subCategory?.toLowerCase() === ch.name.toLowerCase() ||
              p.category?.toLowerCase() === ch.name.toLowerCase()
          );
          const minPrice = matched.length > 0 ? Math.min(...matched.map((m) => m.sellingPrice || 0)) : ch.startingPrice || 0;
          return {
            id: ch._id.toString(),
            name: ch.name,
            slug: ch.slug,
            legacyId: ch.legacyId || ch.slug,
            categoryGroup: ch.categoryGroup,
            description: ch.description,
            benefitText: ch.benefitText,
            image: ch.image,
            startingPrice: ch.startingPrice || minPrice,
            minProductPrice: minPrice,
            productCount: matched.length,
            sortOrder: ch.sortOrder,
          };
        });

      const parentMatched = activeProducts.filter(
        (p) =>
          p.type === (parent.legacyId || parent.slug) ||
          (p.categoryRef && p.categoryRef.toString() === parentIdStr)
      );

      return {
        id: parent.legacyId || parent.slug,
        _id: parentIdStr,
        name: parent.name,
        slug: parent.slug,
        legacyId: parent.legacyId || parent.slug,
        categoryGroup: parent.categoryGroup,
        badge: parent.badge,
        description: parent.description,
        image: parent.image,
        bestFor: parent.bestFor || [],
        defaultSpecFields: parent.defaultSpecFields || [],
        productCount: parentMatched.length,
        sortOrder: parent.sortOrder,
        subcategories: subs,
      };
    });

    if (req.query.flat === "true") {
      return res.json({
        categories: categories.map((c) => ({
          ...c,
          id: c._id.toString(),
          parentCategory: c.parentCategory ? c.parentCategory.toString() : null,
        })),
        tree,
      });
    }

    res.json({ categories: tree });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single public category by slug or legacyId
// @route   GET /api/categories/:slug
export const getCategoryBySlug = async (req, res, next) => {
  try {
    const raw = String(req.params.slug || "").trim().toLowerCase();
    const category = await Category.findOne({
      isArchived: { $ne: true },
      isVisible: true,
      $or: [{ slug: raw }, { legacyId: raw }],
    }).lean();

    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    const subcategories = await Category.find({
      parentCategory: category._id,
      isArchived: { $ne: true },
      isVisible: true,
    })
      .sort({ sortOrder: 1, name: 1 })
      .lean();

    res.json({
      id: category.legacyId || category.slug,
      _id: category._id.toString(),
      ...category,
      subcategories: subcategories.map((s) => ({
        ...s,
        id: s._id.toString(),
      })),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin: List all categories with product counts
// @route   GET /api/admin/categories
export const getAdminCategories = async (req, res, next) => {
  try {
    const existingTypesCount = await Category.countDocuments({ level: 1 });
    if (existingTypesCount === 0) {
      await seedCategories();
    }

    const includeArchived = req.query.includeArchived === "true";
    const filter = includeArchived ? {} : { isArchived: { $ne: true } };

    const [categories, productStats] = await Promise.all([
      Category.find(filter)
        .populate("parentCategory", "name slug legacyId")
        .sort({ level: 1, sortOrder: 1, name: 1 }),
      Product.aggregate([
        { $match: { isArchived: { $ne: true } } },
        {
          $group: {
            _id: { categoryRef: "$categoryRef", type: "$type", category: "$category" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const enriched = categories.map((cat) => {
      const obj = cat.toJSON();
      const catId = obj.id;
      const catNameLower = (obj.name || "").toLowerCase();
      const catLegacyLower = (obj.legacyId || obj.slug || "").toLowerCase();

      let productCount = 0;
      for (const row of productStats) {
        const refMatch = row._id.categoryRef && row._id.categoryRef.toString() === catId;
        const nameMatch = row._id.category && row._id.category.toLowerCase() === catNameLower;
        const typeMatch = obj.level === 0 && row._id.type && row._id.type.toLowerCase() === catLegacyLower;
        if (refMatch || nameMatch || typeMatch) {
          productCount += row.count;
        }
      }

      return { ...obj, productCount };
    });

    res.json({ categories: enriched });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin: Create category
// @route   POST /api/admin/categories
export const createCategory = async (req, res, next) => {
  try {
    const {
      name,
      slug,
      legacyId,
      parentCategory,
      categoryGroup,
      description,
      benefitText,
      badge,
      image,
      bestFor,
      startingPrice,
      defaultSpecFields,
      isVisible = true,
      sortOrder = 0,
      seoTitle,
      seoDescription,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: "Category name is required" });
    }

    if (image && !isValidImageUrlOrPath(image)) {
      return res.status(400).json({ message: "Category image must be a valid URL or /path" });
    }

    const cleanSlug = slugify(slug || name);
    if (!cleanSlug) {
      return res.status(400).json({ message: "Valid category slug is required" });
    }

    const existing = await Category.findOne({ slug: cleanSlug });
    if (existing) {
      return res.status(409).json({ message: `Category with slug "${cleanSlug}" already exists` });
    }

    let parentDoc = null;
    if (parentCategory) {
      if (!mongoose.Types.ObjectId.isValid(parentCategory)) {
        return res.status(400).json({ message: "Invalid parent category ID" });
      }
      parentDoc = await Category.findById(parentCategory);
      if (!parentDoc) {
        return res.status(404).json({ message: "Parent category not found" });
      }
    }

    const category = await Category.create({
      name: String(name).trim(),
      slug: cleanSlug,
      legacyId: legacyId ? slugify(legacyId) : cleanSlug,
      parentCategory: parentDoc ? parentDoc._id : null,
      categoryGroup: categoryGroup || parentDoc?.categoryGroup || "",
      level: parentDoc ? 1 : 0,
      description: description || "",
      benefitText: benefitText || "",
      badge: badge || "",
      image: image || "",
      bestFor: Array.isArray(bestFor) ? bestFor : [],
      startingPrice: Number(startingPrice) || 0,
      defaultSpecFields: Array.isArray(defaultSpecFields) ? defaultSpecFields : [],
      isVisible: Boolean(isVisible),
      sortOrder: Number(sortOrder) || 0,
      seoTitle: seoTitle || "",
      seoDescription: seoDescription || "",
    });

    res.status(201).json({ message: "Category created", category });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin: Update category
// @route   PUT/PATCH /api/admin/categories/:id
export const updateCategory = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid category ID" });
    }

    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    const {
      name,
      slug,
      legacyId,
      parentCategory,
      categoryGroup,
      description,
      benefitText,
      badge,
      image,
      bestFor,
      startingPrice,
      defaultSpecFields,
      isVisible,
      isArchived,
      sortOrder,
      seoTitle,
      seoDescription,
    } = req.body;

    if (image !== undefined && image !== "" && !isValidImageUrlOrPath(image)) {
      return res.status(400).json({ message: "Category image must be a valid URL or /path" });
    }

    if (slug !== undefined) {
      const nextSlug = slugify(slug);
      if (!nextSlug) {
        return res.status(400).json({ message: "Category slug cannot be empty" });
      }
      const conflict = await Category.findOne({ slug: nextSlug, _id: { $ne: category._id } });
      if (conflict) {
        return res.status(409).json({ message: `Slug "${nextSlug}" is already in use` });
      }
      category.slug = nextSlug;
    }

    if (parentCategory !== undefined) {
      if (!parentCategory) {
        category.parentCategory = null;
        category.level = 0;
      } else {
        if (String(parentCategory) === category._id.toString()) {
          return res.status(400).json({ message: "A category cannot be its own parent" });
        }
        if (!mongoose.Types.ObjectId.isValid(parentCategory)) {
          return res.status(400).json({ message: "Invalid parent category ID" });
        }
        const parentDoc = await Category.findById(parentCategory);
        if (!parentDoc) {
          return res.status(404).json({ message: "Parent category not found" });
        }
        category.parentCategory = parentDoc._id;
        category.level = 1;
      }
    }

    if (name !== undefined && String(name).trim()) category.name = String(name).trim();
    if (legacyId !== undefined) category.legacyId = slugify(legacyId);
    if (categoryGroup !== undefined) category.categoryGroup = categoryGroup;
    if (description !== undefined) category.description = description;
    if (benefitText !== undefined) category.benefitText = benefitText;
    if (badge !== undefined) category.badge = badge;
    if (image !== undefined) category.image = image;
    if (bestFor !== undefined) category.bestFor = Array.isArray(bestFor) ? bestFor : [];
    if (startingPrice !== undefined) category.startingPrice = Math.max(0, Number(startingPrice) || 0);
    if (defaultSpecFields !== undefined) category.defaultSpecFields = Array.isArray(defaultSpecFields) ? defaultSpecFields : [];
    if (isVisible !== undefined) category.isVisible = Boolean(isVisible);
    if (isArchived !== undefined) {
      category.isArchived = Boolean(isArchived);
      if (category.isArchived) category.isVisible = false;
    }
    if (sortOrder !== undefined) category.sortOrder = Number(sortOrder) || 0;
    if (seoTitle !== undefined) category.seoTitle = seoTitle;
    if (seoDescription !== undefined) category.seoDescription = seoDescription;

    const updated = await category.save();
    res.json({ message: "Category updated", category: updated });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin: Toggle category visibility
// @route   PATCH /api/admin/categories/:id/visibility
export const toggleCategoryVisibility = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid category ID" });
    }
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }
    category.isVisible = req.body.isVisible !== undefined ? Boolean(req.body.isVisible) : !category.isVisible;
    await category.save();
    res.json({ message: "Category visibility updated", category });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin: Safely archive or delete category (never deletes products)
// @route   DELETE /api/admin/categories/:id
export const deleteCategory = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid category ID" });
    }
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    const hardDelete = req.query.hard === "true";
    const childCount = await Category.countDocuments({ parentCategory: category._id, isArchived: { $ne: true } });
    const attachedProducts = await Product.countDocuments({
      isArchived: { $ne: true },
      $or: [
        { categoryRef: category._id },
        { category: new RegExp(`^${escapeRegex(category.name)}$`, "i") },
        ...(category.level === 0 ? [{ type: category.legacyId || category.slug }] : []),
      ],
    });

    if (hardDelete) {
      if (childCount > 0) {
        return res.status(409).json({
          message: `Cannot permanently delete "${category.name}" while ${childCount} subcategories belong to it. Archive it or reassign subcategories first.`,
        });
      }
      if (attachedProducts > 0) {
        return res.status(409).json({
          message: `Cannot permanently delete "${category.name}" because ${attachedProducts} products are linked to it. Archive the category instead so existing products remain intact.`,
        });
      }
      await Category.deleteOne({ _id: category._id });
      return res.json({ message: "Category permanently deleted" });
    }

    category.isArchived = true;
    category.isVisible = false;
    await category.save();

    res.json({
      message: `Category "${category.name}" archived safely. ${attachedProducts} linked product(s) remain intact.`,
      category,
      linkedProducts: attachedProducts,
    });
  } catch (error) {
    next(error);
  }
};
