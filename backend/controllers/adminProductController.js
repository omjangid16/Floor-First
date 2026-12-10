import mongoose from "mongoose";
import Product, { slugify } from "../models/Product.js";
import Category from "../models/Category.js";
import Order from "../models/Order.js";
import ProductAuditLog from "../models/ProductAuditLog.js";
import { resolveCategoryMetadata } from "../data/categoriesData.js";
import {
  escapeRegex,
  validateProductPayload,
  computeProductDiffs,
  recordAuditLog,
} from "../utils/productHelpers.js";

const findProductByIdentifier = async (identifier) => {
  const clean = String(identifier || "").trim();
  const orQuery = [{ id: clean }, { sku: clean.toUpperCase() }, { slug: clean.toLowerCase() }];
  if (mongoose.Types.ObjectId.isValid(clean)) {
    orQuery.push({ _id: clean });
  }
  return Product.findOne({ $or: orQuery });
};

const findSortOrderConflict = async (sortOrder, excludeMongoId = null) => {
  const query = { websiteSortOrder: sortOrder };
  if (excludeMongoId) {
    query._id = { $ne: excludeMongoId };
  }
  return Product.findOne(query).select("id _id name sku websiteSortOrder status").lean();
};

const getNextAvailableSortOrder = async () => {
  const highest = await Product.findOne({ websiteSortOrder: { $gte: 0 } })
    .sort({ websiteSortOrder: -1 })
    .select("websiteSortOrder")
    .lean();
  return Number.isInteger(highest?.websiteSortOrder) ? highest.websiteSortOrder + 1 : 1;
};

const formatSortOrderConflictPayload = (sortOrder, conflict) => {
  const message = `Website Sort Order ${sortOrder} is already used by "${conflict.name}" (SKU: ${conflict.sku})`;
  return {
    message,
    conflict: {
      id: conflict.id,
      _id: String(conflict._id),
      name: conflict.name,
      sku: conflict.sku,
      websiteSortOrder: conflict.websiteSortOrder,
    },
    errors: [{ field: "websiteSortOrder", message }],
  };
};

// @desc    Get all non-archived products ordered for drag-and-drop website sorting
// @route   GET /api/admin/products/sort-order
export const getSortableProducts = async (req, res, next) => {
  try {
    const products = await Product.find({ isArchived: { $ne: true } })
      .select(
        "id _id sku name websiteDisplayName category type material sellingPrice mrp pricingUnit currency images isPopular isFeatured isVisible status availabilityStatus websiteSortOrder"
      )
      .sort({ websiteSortOrder: 1, name: 1, _id: 1 })
      .lean();

    res.json({ products });
  } catch (error) {
    next(error);
  }
};

// @desc    Persist reordered websiteSortOrder values (1..N) across products
// @route   PATCH /api/admin/products/sort-order
export const reorderWebsiteProducts = async (req, res, next) => {
  try {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({ message: "orderedIds must be a non-empty array" });
    }

    const cleanOrderedIds = orderedIds.map((val) => String(val || "").trim()).filter(Boolean);
    if (cleanOrderedIds.length === 0 || new Set(cleanOrderedIds).size !== cleanOrderedIds.length) {
      return res.status(400).json({ message: "orderedIds must contain unique non-empty product IDs" });
    }

    const allProducts = await Product.find({ isArchived: { $ne: true } })
      .select(
        "_id id sku name websiteDisplayName category type material sellingPrice mrp pricingUnit currency images isPopular isFeatured isVisible status availabilityStatus websiteSortOrder"
      )
      .sort({ websiteSortOrder: 1, name: 1, _id: 1 });

    const byIdentifier = new Map();
    for (const doc of allProducts) {
      if (doc.id) byIdentifier.set(String(doc.id), doc);
      byIdentifier.set(String(doc._id), doc);
      if (doc.sku) byIdentifier.set(String(doc.sku).toUpperCase(), doc);
    }

    const orderedDocs = [];
    const seenMongoIds = new Set();
    for (const rawId of cleanOrderedIds) {
      const matched = byIdentifier.get(rawId) || byIdentifier.get(rawId.toUpperCase());
      if (!matched) {
        return res.status(400).json({ message: `Product "${rawId}" was not found or is archived` });
      }
      const mongoKey = String(matched._id);
      if (!seenMongoIds.has(mongoKey)) {
        seenMongoIds.add(mongoKey);
        orderedDocs.push(matched);
      }
    }

    for (const doc of allProducts) {
      const mongoKey = String(doc._id);
      if (!seenMongoIds.has(mongoKey)) {
        seenMongoIds.add(mongoKey);
        orderedDocs.push(doc);
      }
    }

    const ops = [];
    const updatedProducts = [];
    const changedLogs = [];
    const updatedBy = req.user?.email || "";

    orderedDocs.forEach((doc, index) => {
      const nextSortOrder = index + 1;
      if (doc.websiteSortOrder !== nextSortOrder) {
        changedLogs.push({
          doc,
          oldOrder: doc.websiteSortOrder,
          newOrder: nextSortOrder,
        });
        ops.push({
          updateOne: {
            filter: { _id: doc._id },
            update: {
              $set: {
                websiteSortOrder: nextSortOrder,
                updatedBy,
              },
            },
          },
        });
        doc.websiteSortOrder = nextSortOrder;
      }
      updatedProducts.push(doc.toJSON());
    });

    if (ops.length > 0) {
      await Product.bulkWrite(ops);
    }

    if (changedLogs.length > 0 && changedLogs.length <= 50) {
      await Promise.all(
        changedLogs.map(({ doc, oldOrder, newOrder }) =>
          recordAuditLog({
            product: doc,
            action: "bulk_update",
            admin: req.user,
            changes: [
              {
                field: "websiteSortOrder",
                oldValue: oldOrder,
                newValue: newOrder,
              },
            ],
            source: "dashboard",
            note: `Reordered website sort order from #${oldOrder ?? 0} to #${newOrder}`,
          })
        )
      );
    }

    res.json({
      message: "Product website sort order updated",
      updatedCount: ops.length,
      products: updatedProducts,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Check if a websiteSortOrder number is already taken by another product
// @route   GET /api/admin/products/sort-order/check
export const checkWebsiteSortOrder = async (req, res, next) => {
  try {
    const { value, excludeId } = req.query;
    let excludeMongoId = null;

    if (excludeId) {
      const existing = await findProductByIdentifier(excludeId);
      if (existing) excludeMongoId = existing._id;
    }

    const nextAvailable = await getNextAvailableSortOrder();

    if (value === undefined || value === null || String(value).trim() === "") {
      return res.json({
        value: null,
        available: true,
        nextAvailable,
        conflict: null,
        message: "",
      });
    }

    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return res.json({
        value: null,
        available: false,
        nextAvailable,
        conflict: null,
        message: "Website sort order must be a whole number (0 or greater)",
      });
    }

    const conflict = await findSortOrderConflict(parsed, excludeMongoId);
    if (conflict) {
      const payload = formatSortOrderConflictPayload(parsed, conflict);
      return res.json({
        value: parsed,
        available: false,
        nextAvailable,
        conflict: payload.conflict,
        message: payload.message,
      });
    }

    return res.json({
      value: parsed,
      available: true,
      nextAvailable,
      conflict: null,
      message: `Website Sort Order ${parsed} is available`,
    });
  } catch (error) {
    next(error);
  }
};

const attachCategoryMetadata = async (data) => {
  const meta = resolveCategoryMetadata(data.category || data.subCategory, data.categoryGroup);
  let categoryDoc = null;

  if (data.categoryRef && mongoose.Types.ObjectId.isValid(data.categoryRef)) {
    categoryDoc = await Category.findById(data.categoryRef);
  } else if (data.category) {
    categoryDoc = await Category.findOne({
      $or: [
        { name: new RegExp(`^${escapeRegex(data.category)}$`, "i") },
        { slug: slugify(data.category) },
      ],
    });
  }

  let type = data.type || meta.type;
  let categoryGroup = data.categoryGroup || categoryDoc?.categoryGroup || meta.categoryGroup;

  if (categoryDoc && categoryDoc.parentCategory) {
    const parent = await Category.findById(categoryDoc.parentCategory);
    if (parent) {
      type = data.type || parent.legacyId || parent.slug;
      categoryGroup = categoryGroup || parent.categoryGroup;
    }
  } else if (categoryDoc && !data.type) {
    type = categoryDoc.legacyId || categoryDoc.slug || type;
  }

  return {
    type: String(type || "tile").toLowerCase(),
    categoryGroup: categoryGroup || "",
    categoryRef: categoryDoc?._id || data.categoryRef || null,
  };
};

// @desc    Admin dashboard overview stats (live MongoDB aggregations)
// @route   GET /api/admin/products/stats
export const getAdminProductStats = async (req, res, next) => {
  try {
    const nonArchived = { isArchived: { $ne: true } };

    const [
      totalProducts,
      activeProducts,
      draftProducts,
      inactiveProducts,
      hiddenProducts,
      archivedProducts,
      popularProducts,
      featuredProducts,
      newArrivalProducts,
      onSaleProducts,
      inStockProducts,
      lowStockProducts,
      outOfStockProducts,
      discontinuedProducts,
      madeToOrderProducts,
      totalCategories,
      categoryBreakdown,
      stockBreakdown,
      recentlyUpdated,
    ] = await Promise.all([
      Product.countDocuments(nonArchived),
      Product.countDocuments({ ...nonArchived, status: "Active", isVisible: true }),
      Product.countDocuments({ ...nonArchived, status: "Draft" }),
      Product.countDocuments({ ...nonArchived, status: "Inactive" }),
      Product.countDocuments({
        ...nonArchived,
        $or: [{ isVisible: false }, { status: { $in: ["Draft", "Inactive"] } }],
      }),
      Product.countDocuments({ isArchived: true }),
      Product.countDocuments({ ...nonArchived, isPopular: true }),
      Product.countDocuments({ ...nonArchived, isFeatured: true }),
      Product.countDocuments({ ...nonArchived, isNewArrival: true }),
      Product.countDocuments({
        ...nonArchived,
        $or: [{ isOnSale: true }, { discountPercent: { $gt: 0 } }],
      }),
      Product.countDocuments({ ...nonArchived, availabilityStatus: "In Stock" }),
      Product.countDocuments({ ...nonArchived, availabilityStatus: "Low Stock" }),
      Product.countDocuments({ ...nonArchived, availabilityStatus: "Out of Stock" }),
      Product.countDocuments({
        ...nonArchived,
        $or: [{ status: "Discontinued" }, { availabilityStatus: "Discontinued" }],
      }),
      Product.countDocuments({
        ...nonArchived,
        availabilityStatus: { $in: ["Made to Order", "Pre-Order", "On Request"] },
      }),
      Category.countDocuments({ isArchived: { $ne: true } }),
      Product.aggregate([
        { $match: nonArchived },
        {
          $group: {
            _id: { $ifNull: ["$type", "other"] },
            count: { $sum: 1 },
            avgPrice: { $avg: "$sellingPrice" },
            totalStock: { $sum: "$stockQuantity" },
          },
        },
        { $sort: { count: -1 } },
      ]),
      Product.aggregate([
        { $match: nonArchived },
        {
          $group: {
            _id: "$availabilityStatus",
            count: { $sum: 1 },
          },
        },
      ]),
      Product.find(nonArchived)
        .sort({ updatedAt: -1 })
        .limit(8)
        .select("id sku name category type sellingPrice mrp discountPercent pricingUnit currency stockQuantity stockUnit availabilityStatus status isVisible isPopular isFeatured thumbnail image updatedAt"),
    ]);

    res.json({
      overview: {
        totalProducts,
        activeProducts,
        draftProducts,
        inactiveProducts,
        hiddenProducts,
        archivedProducts,
        popularProducts,
        featuredProducts,
        newArrivalProducts,
        onSaleProducts,
        inStockProducts,
        lowStockProducts,
        outOfStockProducts,
        discontinuedProducts,
        madeToOrderProducts,
        totalCategories,
      },
      categoryBreakdown: categoryBreakdown.map((item) => ({
        type: item._id || "other",
        count: item.count,
        avgPrice: Math.round(item.avgPrice || 0),
        totalStock: item.totalStock || 0,
      })),
      stockBreakdown: stockBreakdown.map((item) => ({
        status: item._id || "Unknown",
        count: item.count,
      })),
      recentlyUpdated,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin paginated products listing with filters, search & sorting
// @route   GET /api/admin/products
export const getAdminProducts = async (req, res, next) => {
  try {
    const {
      page = "1",
      limit = "20",
      search = "",
      category = "",
      type = "",
      availability = "",
      status = "",
      popular = "",
      featured = "",
      visibility = "",
      includeArchived = "false",
      sortBy = "updatedAt",
      sortOrder = "desc",
    } = req.query;

    const filter = {};
    if (includeArchived !== "true") {
      filter.isArchived = { $ne: true };
    }

    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), "i");
      filter.$or = [
        { name: rx },
        { sku: rx },
        { id: rx },
        { category: rx },
        { subCategory: rx },
        { brand: rx },
        { material: rx },
        { shadeName: rx },
      ];
    }

    if (category) {
      const rx = new RegExp(`^${escapeRegex(category)}$`, "i");
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [{ category: rx }, { subCategory: rx }, { categoryGroup: rx }],
      });
    }

    if (type) {
      filter.type = String(type).trim().toLowerCase();
    }

    if (availability) {
      filter.availabilityStatus = availability;
    }

    if (status) {
      filter.status = status;
    }

    if (popular === "true") filter.isPopular = true;
    if (popular === "false") filter.isPopular = false;

    if (featured === "true") filter.isFeatured = true;
    if (featured === "false") filter.isFeatured = false;

    if (visibility === "visible") filter.isVisible = true;
    if (visibility === "hidden") filter.isVisible = false;

    const allowedSort = {
      name: "name",
      sku: "sku",
      price: "sellingPrice",
      sellingPrice: "sellingPrice",
      stock: "stockQuantity",
      stockQuantity: "stockQuantity",
      updatedAt: "updatedAt",
      createdAt: "createdAt",
      sortOrder: "websiteSortOrder",
    };

    const sortField = allowedSort[sortBy] || "updatedAt";
    const sortDir = sortOrder === "asc" ? 1 : -1;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [total, products] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter)
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limitNum),
    ]);

    res.json({
      products,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin single product details
// @route   GET /api/admin/products/:id
export const getAdminProductById = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.json({ product });
  } catch (error) {
    next(error);
  }
};

const generateUniqueCloneSku = async (sourceSku = "PRD") => {
  const cleanedBase = String(sourceSku || "PRD")
    .toUpperCase()
    .replace(/-COPY(?:-[A-Z0-9]+)?$/i, "")
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 48) || "PRD";

  for (let i = 0; i < 10; i++) {
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const candidate = `${cleanedBase}-COPY-${suffix}`.slice(0, 64);
    const exists = await Product.exists({ sku: candidate });
    if (!exists) return candidate;
  }
  return `${cleanedBase}-COPY-${Date.now().toString().slice(-6)}`.slice(0, 64);
};

// @desc    Create a new product
// @route   POST /api/admin/products
export const createAdminProduct = async (req, res, next) => {
  try {
    const cloneSourceRef = req.body?.clonedFromId || req.body?.clonedFrom;
    let sourceProduct = null;
    const rawPayload = { ...(req.body || {}) };

    if (cloneSourceRef) {
      sourceProduct = await findProductByIdentifier(cloneSourceRef);
      if (!sourceProduct) {
        return res.status(404).json({ message: "Original product to clone was not found" });
      }
      if (!rawPayload.sku || !String(rawPayload.sku).trim()) {
        rawPayload.sku = await generateUniqueCloneSku(sourceProduct.sku);
      }
    }

    const { errors, normalized } = validateProductPayload(rawPayload, { isUpdate: false });
    if (errors.length > 0) {
      return res.status(400).json({
        message: errors[0].message,
        errors,
      });
    }

    const existingSku = await Product.findOne({ sku: normalized.sku });
    if (existingSku) {
      return res.status(409).json({
        message: `A product with SKU "${normalized.sku}" already exists`,
        errors: [{ field: "sku", message: `SKU "${normalized.sku}" is already in use` }],
      });
    }

    const hasExplicitSortOrder =
      rawPayload.websiteSortOrder !== undefined &&
      rawPayload.websiteSortOrder !== null &&
      String(rawPayload.websiteSortOrder).trim() !== "";

    if (hasExplicitSortOrder) {
      const sortConflict = await findSortOrderConflict(normalized.websiteSortOrder);
      if (sortConflict) {
        return res.status(409).json(
          formatSortOrderConflictPayload(normalized.websiteSortOrder, sortConflict)
        );
      }
    } else {
      normalized.websiteSortOrder = await getNextAvailableSortOrder();
    }

    // Never trust client-supplied identifiers, timestamps, ratings, reviews, or sales stats
    delete normalized._id;
    delete normalized._mongoId;
    delete normalized.id;
    delete normalized.createdAt;
    delete normalized.updatedAt;
    delete normalized.createdBy;
    delete normalized.updatedBy;
    delete normalized.clonedFromId;
    delete normalized.clonedFrom;
    delete normalized.salesCount;
    delete normalized.totalSales;

    const desiredSlug = slugify(normalized.slug || `${normalized.name}-${normalized.sku}`);
    const existingSlug = await Product.findOne({ slug: desiredSlug });
    if (existingSlug) {
      normalized.slug = `${desiredSlug}-${Date.now().toString().slice(-4)}`;
    } else {
      normalized.slug = desiredSlug;
    }

    normalized.id = normalized.sku.toLowerCase();
    const existingId = await Product.findOne({ id: normalized.id });
    if (existingId) {
      normalized.id = `${normalized.id}-${Date.now().toString().slice(-4)}`;
    }

    if (Array.isArray(normalized.variants)) {
      normalized.variants = normalized.variants.map((variant) => {
        const cleanVariant = { ...(variant || {}) };
        delete cleanVariant._id;
        return cleanVariant;
      });
    }

    if (sourceProduct) {
      normalized.clonedFrom = sourceProduct._id;
      normalized.rating = 0;
      normalized.reviews = 0;
      if (rawPayload.status === undefined) normalized.status = "Draft";
      if (rawPayload.isVisible === undefined) normalized.isVisible = false;
      if (rawPayload.stockQuantity === undefined) {
        normalized.stockQuantity = 0;
        normalized.availabilityStatus = "Out of Stock";
      }
    } else {
      delete normalized.rating;
      normalized.reviews = 0;
    }

    const catMeta = await attachCategoryMetadata(normalized);

    const product = await Product.create({
      ...normalized,
      ...catMeta,
      createdBy: req.user?.email || "",
      updatedBy: req.user?.email || "",
    });

    await recordAuditLog({
      product,
      action: "create",
      admin: req.user,
      changes: [
        { field: "sku", oldValue: null, newValue: product.sku },
        ...(sourceProduct
          ? [{ field: "clonedFrom", oldValue: null, newValue: sourceProduct.sku }]
          : []),
      ],
      source: "dashboard",
      note: sourceProduct
        ? `Cloned from "${sourceProduct.name}" (${sourceProduct.sku})`
        : "Created via Admin Dashboard",
    });

    res.status(201).json({ message: "Product created successfully", product });
  } catch (error) {
    next(error);
  }
};

// @desc    Update an existing product
// @route   PUT/PATCH /api/admin/products/:id
export const updateAdminProduct = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const { errors, normalized } = validateProductPayload(req.body, {
      isUpdate: true,
      allowPriceAboveMrp: Boolean(req.body.allowPriceAboveMrp ?? product.allowPriceAboveMrp),
    });
    if (errors.length > 0) {
      return res.status(400).json({
        message: errors[0].message,
        errors,
      });
    }

    if (normalized.sku && normalized.sku !== product.sku) {
      const skuConflict = await Product.findOne({ sku: normalized.sku, _id: { $ne: product._id } });
      if (skuConflict) {
        return res.status(409).json({
          message: `SKU "${normalized.sku}" is already used by another product`,
          errors: [{ field: "sku", message: "Duplicate SKU" }],
        });
      }
    }

    if (normalized.slug && normalized.slug !== product.slug) {
      const slugConflict = await Product.findOne({ slug: normalized.slug, _id: { $ne: product._id } });
      if (slugConflict) {
        return res.status(409).json({
          message: `Slug "${normalized.slug}" is already used by another product`,
          errors: [{ field: "slug", message: "Duplicate slug" }],
        });
      }
    }

    const hasExplicitSortOrder =
      req.body.websiteSortOrder !== undefined &&
      req.body.websiteSortOrder !== null &&
      String(req.body.websiteSortOrder).trim() !== "";

    if (hasExplicitSortOrder && normalized.websiteSortOrder !== product.websiteSortOrder) {
      const sortConflict = await findSortOrderConflict(normalized.websiteSortOrder, product._id);
      if (sortConflict) {
        return res.status(409).json(
          formatSortOrderConflictPayload(normalized.websiteSortOrder, sortConflict)
        );
      }
    } else if (!hasExplicitSortOrder && req.body.websiteSortOrder !== undefined) {
      delete normalized.websiteSortOrder;
    }

    const beforeSnapshot = product.toJSON();

    // Prevent overwriting immutable primary identifiers unexpectedly
    delete normalized._id;
    delete normalized._mongoId;
    delete normalized.id;

    const mergedDimensions = normalized.dimensions
      ? { ...(product.dimensions?.toObject?.() || product.dimensions || {}), ...normalized.dimensions }
      : undefined;
    const mergedTechnicalSpecs = normalized.technicalSpecs
      ? { ...(product.technicalSpecs?.toObject?.() || product.technicalSpecs || {}), ...normalized.technicalSpecs }
      : undefined;
    delete normalized.dimensions;
    delete normalized.technicalSpecs;

    Object.assign(product, normalized);
    if (mergedDimensions) product.dimensions = mergedDimensions;
    if (mergedTechnicalSpecs) product.technicalSpecs = mergedTechnicalSpecs;

    if (normalized.category !== undefined || normalized.categoryRef !== undefined || normalized.type !== undefined) {
      const catMeta = await attachCategoryMetadata(product);
      product.type = catMeta.type;
      product.categoryGroup = catMeta.categoryGroup;
      product.categoryRef = catMeta.categoryRef;
    }

    product.updatedBy = req.user?.email || "";
    const updated = await product.save();
    const afterSnapshot = updated.toJSON();
    const diffs = computeProductDiffs(beforeSnapshot, afterSnapshot);

    if (diffs.length > 0) {
      await recordAuditLog({
        product: updated,
        action: "update",
        admin: req.user,
        changes: diffs,
        source: "dashboard",
      });
    }

    res.json({ message: "Product updated successfully", product: updated });
  } catch (error) {
    next(error);
  }
};

// @desc    Safe archive (default) or permanent delete (only if unused in orders)
// @route   DELETE /api/admin/products/:id
export const deleteAdminProduct = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const permanent = req.query.permanent === "true";

    if (permanent) {
      const usedInOrders = await Order.exists({ "order_items.product_id": product.id });
      if (usedInOrders) {
        return res.status(409).json({
          message:
            "This product appears in historical customer orders and cannot be permanently deleted. Archive it instead to preserve order integrity.",
        });
      }

      const snapshot = { id: product.id, sku: product.sku, name: product.name };
      await Product.deleteOne({ _id: product._id });
      await recordAuditLog({
        productId: snapshot.id,
        sku: snapshot.sku,
        productName: snapshot.name,
        action: "delete",
        admin: req.user,
        source: "dashboard",
        note: "Permanently deleted",
      });

      return res.json({ message: "Product permanently deleted" });
    }

    product.isArchived = true;
    product.isVisible = false;
    product.isActive = false;
    product.updatedBy = req.user?.email || "";
    await product.save();

    await recordAuditLog({
      product,
      action: "archive",
      admin: req.user,
      changes: [{ field: "isArchived", oldValue: false, newValue: true }],
      source: "dashboard",
    });

    res.json({ message: "Product archived safely", product });
  } catch (error) {
    next(error);
  }
};

// @desc    Restore an archived product
// @route   PATCH /api/admin/products/:id/restore
export const restoreAdminProduct = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    product.isArchived = false;
    product.isVisible = true;
    if (product.status === "Inactive") product.status = "Active";
    product.updatedBy = req.user?.email || "";
    await product.save();

    await recordAuditLog({
      product,
      action: "restore",
      admin: req.user,
      changes: [{ field: "isArchived", oldValue: true, newValue: false }],
      source: "dashboard",
    });

    res.json({ message: "Product restored", product });
  } catch (error) {
    next(error);
  }
};

// @desc    Quick toggle Popular status
// @route   PATCH /api/admin/products/:id/popular
export const toggleProductPopular = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    const prev = product.isPopular;
    product.isPopular = req.body.isPopular !== undefined ? Boolean(req.body.isPopular) : !product.isPopular;
    product.updatedBy = req.user?.email || "";
    await product.save();

    await recordAuditLog({
      product,
      action: "quick_toggle",
      admin: req.user,
      changes: [{ field: "isPopular", oldValue: prev, newValue: product.isPopular }],
      source: "dashboard",
    });

    res.json({ message: "Popular status updated", product });
  } catch (error) {
    next(error);
  }
};

// @desc    Quick toggle Featured status
// @route   PATCH /api/admin/products/:id/featured
export const toggleProductFeatured = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    const prev = product.isFeatured;
    product.isFeatured = req.body.isFeatured !== undefined ? Boolean(req.body.isFeatured) : !product.isFeatured;
    product.updatedBy = req.user?.email || "";
    await product.save();

    await recordAuditLog({
      product,
      action: "quick_toggle",
      admin: req.user,
      changes: [{ field: "isFeatured", oldValue: prev, newValue: product.isFeatured }],
      source: "dashboard",
    });

    res.json({ message: "Featured status updated", product });
  } catch (error) {
    next(error);
  }
};

// @desc    Quick update Availability status
// @route   PATCH /api/admin/products/:id/availability
export const toggleProductAvailability = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    const prev = product.availabilityStatus;
    const { availabilityStatus, inStock } = req.body || {};

    if (availabilityStatus !== undefined) {
      const { errors } = validateProductPayload({ availabilityStatus }, { isUpdate: true });
      if (errors.length > 0) return res.status(400).json({ message: errors[0].message, errors });
      product.availabilityStatus = availabilityStatus;
      if (availabilityStatus === "Discontinued") {
        product.status = "Discontinued";
      } else if (product.status === "Discontinued") {
        product.status = "Active";
      }
    } else if (inStock !== undefined) {
      product.availabilityStatus = Boolean(inStock) ? (product.stockQuantity > 0 ? "In Stock" : "Made to Order") : "Out of Stock";
    } else {
      product.availabilityStatus = product.inStock ? "Out of Stock" : "In Stock";
      if (product.availabilityStatus === "In Stock" && product.stockQuantity <= 0) {
        product.stockQuantity = Math.max(50, (product.lowStockThreshold || 25) + 10);
      }
    }

    product.updatedBy = req.user?.email || "";
    await product.save();

    await recordAuditLog({
      product,
      action: "quick_toggle",
      admin: req.user,
      changes: [{ field: "availabilityStatus", oldValue: prev, newValue: product.availabilityStatus }],
      source: "dashboard",
    });

    res.json({ message: "Availability updated", product });
  } catch (error) {
    next(error);
  }
};

// @desc    Quick toggle Website Visibility
// @route   PATCH /api/admin/products/:id/visibility
export const toggleProductVisibility = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    const prev = product.isVisible;
    product.isVisible = req.body.isVisible !== undefined ? Boolean(req.body.isVisible) : !product.isVisible;
    product.updatedBy = req.user?.email || "";
    await product.save();

    await recordAuditLog({
      product,
      action: "quick_toggle",
      admin: req.user,
      changes: [{ field: "isVisible", oldValue: prev, newValue: product.isVisible }],
      source: "dashboard",
    });

    res.json({ message: "Visibility updated", product });
  } catch (error) {
    next(error);
  }
};

// @desc    Update inventory stock level and threshold
// @route   PATCH /api/admin/products/:id/stock
export const updateProductStock = async (req, res, next) => {
  try {
    const product = await findProductByIdentifier(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    const { stockQuantity, lowStockThreshold, availabilityStatus, stockUnit } = req.body || {};
    const { errors } = validateProductPayload(
      { stockQuantity, lowStockThreshold, availabilityStatus },
      { isUpdate: true }
    );
    if (errors.length > 0) {
      return res.status(400).json({ message: errors[0].message, errors });
    }

    const before = {
      stockQuantity: product.stockQuantity,
      lowStockThreshold: product.lowStockThreshold,
      availabilityStatus: product.availabilityStatus,
    };

    if (stockQuantity !== undefined && stockQuantity !== "") {
      product.stockQuantity = Number(stockQuantity);
    }
    if (lowStockThreshold !== undefined && lowStockThreshold !== "") {
      product.lowStockThreshold = Number(lowStockThreshold);
    }
    if (stockUnit) {
      product.stockUnit = String(stockUnit).trim();
    }
    if (availabilityStatus) {
      product.availabilityStatus = availabilityStatus;
      if (availabilityStatus === "Discontinued") {
        product.status = "Discontinued";
      } else if (product.status === "Discontinued") {
        product.status = "Active";
      }
    } else if (!["Made to Order", "Pre-Order", "Discontinued", "On Request"].includes(product.availabilityStatus)) {
      // Allow automatic recalculation on stock change
      product.availabilityStatus = product.stockQuantity <= 0 ? "Out of Stock" : "In Stock";
    }

    product.updatedBy = req.user?.email || "";
    const updated = await product.save();

    const diffs = computeProductDiffs(before, {
      stockQuantity: updated.stockQuantity,
      lowStockThreshold: updated.lowStockThreshold,
      availabilityStatus: updated.availabilityStatus,
    });

    if (diffs.length > 0) {
      await recordAuditLog({
        product: updated,
        action: "stock_update",
        admin: req.user,
        changes: diffs,
        source: "inventory",
      });
    }

    res.json({ message: "Inventory updated", product: updated });
  } catch (error) {
    next(error);
  }
};

// @desc    Bulk update selected products
// @route   POST /api/admin/products/bulk
export const bulkUpdateProducts = async (req, res, next) => {
  try {
    const { productIds, action, value } = req.body || {};

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ message: "Please select at least one product" });
    }

    const allowedActions = [
      "mark_popular",
      "unmark_popular",
      "mark_featured",
      "unmark_featured",
      "enable_availability",
      "disable_availability",
      "show_visible",
      "hide_visible",
      "archive",
      "restore",
      "update_status",
    ];

    if (!allowedActions.includes(action)) {
      return res.status(400).json({ message: `Unsupported bulk action "${action}"` });
    }

    if (action === "update_status" && !["Draft", "Active", "Inactive", "Discontinued"].includes(value)) {
      return res.status(400).json({ message: "Invalid target status for bulk update" });
    }

    const cleanIds = productIds.map((v) => String(v).trim());
    const products = await Product.find({
      $or: [{ id: { $in: cleanIds } }, { sku: { $in: cleanIds.map((x) => x.toUpperCase()) } }],
    });

    if (products.length === 0) {
      return res.status(404).json({ message: "No matching products found" });
    }

    let updatedCount = 0;
    for (const product of products) {
      const before = product.toJSON();
      switch (action) {
        case "mark_popular":
          product.isPopular = true;
          break;
        case "unmark_popular":
          product.isPopular = false;
          break;
        case "mark_featured":
          product.isFeatured = true;
          break;
        case "unmark_featured":
          product.isFeatured = false;
          break;
        case "enable_availability":
          product.availabilityStatus = "In Stock";
          if (product.stockQuantity <= 0) product.stockQuantity = Math.max(50, (product.lowStockThreshold || 25) + 10);
          if (product.status === "Discontinued") product.status = "Active";
          break;
        case "disable_availability":
          product.availabilityStatus = "Out of Stock";
          break;
        case "show_visible":
          product.isVisible = true;
          break;
        case "hide_visible":
          product.isVisible = false;
          break;
        case "archive":
          product.isArchived = true;
          product.isVisible = false;
          product.isActive = false;
          break;
        case "restore":
          product.isArchived = false;
          product.isVisible = true;
          break;
        case "update_status":
          product.status = value;
          break;
      }

      product.updatedBy = req.user?.email || "";
      await product.save();
      updatedCount++;

      const diffs = computeProductDiffs(before, product.toJSON());
      if (diffs.length > 0) {
        await recordAuditLog({
          product,
          action: "bulk_update",
          admin: req.user,
          changes: diffs,
          source: "bulk_action",
          note: `Bulk action: ${action}`,
        });
      }
    }

    res.json({
      message: `Bulk action "${action}" applied to ${updatedCount} product(s)`,
      updatedCount,
      action,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get product change audit logs
// @route   GET /api/admin/products/audit-logs & /api/admin/products/:id/audit-logs
export const getAuditLogs = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const filter = {};

    if (req.params.id) {
      filter.$or = [{ productId: req.params.id }, { sku: String(req.params.id).toUpperCase() }];
    }
    if (req.query.action) {
      filter.action = req.query.action;
    }
    if (req.query.sku) {
      filter.sku = new RegExp(escapeRegex(req.query.sku), "i");
    }

    const [total, logs] = await Promise.all([
      ProductAuditLog.countDocuments(filter),
      ProductAuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    res.json({
      logs,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
};
