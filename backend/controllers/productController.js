import mongoose from "mongoose";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import { escapeRegex } from "../utils/productHelpers.js";

const buildPublicFilter = () => ({
  isArchived: { $ne: true },
  isVisible: true,
  status: "Active",
});

const sanitizeList = (docs) => docs.map((d) => Product.toPublicJSON(d));

// @desc    Get public products with filtering, search, sorting, optional pagination
// @route   GET /api/products
export const getProducts = async (req, res, next) => {
  try {
    const {
      category,
      sub,
      type,
      search,
      space,
      shade,
      traffic,
      popular,
      featured,
      onSale,
      newArrival,
      inStock,
      minPrice,
      maxPrice,
      budget,
      sort = "popular",
      page = "1",
      limit = "200",
      paginated,
    } = req.query;

    const filter = buildPublicFilter();
    const andConditions = [];

    if (type) {
      filter.type = String(type).trim().toLowerCase();
    }

    if (category) {
      const rx = new RegExp(`^${escapeRegex(category)}$`, "i");
      andConditions.push({
        $or: [{ category: rx }, { subCategory: rx }, { websiteCategory: rx }, { categoryGroup: rx }],
      });
    }

    if (sub) {
      const subClean = String(sub).trim().replace(/-/g, "[\\s\\-/]*");
      const rx = new RegExp(subClean, "i");
      andConditions.push({
        $or: [{ category: rx }, { subCategory: rx }, { websiteCategory: rx }, { slug: new RegExp(escapeRegex(sub), "i") }],
      });
    }

    if (space) {
      filter.space = { $in: [new RegExp(`^${escapeRegex(space)}$`, "i")] };
    }

    if (shade) {
      const rx = new RegExp(`^${escapeRegex(shade)}$`, "i");
      andConditions.push({
        $or: [{ shade: rx }, { shadeName: rx }, { colourFamily: rx }],
      });
    }

    if (traffic) {
      filter.trafficSuitability = new RegExp(`^${escapeRegex(traffic)}$`, "i");
    }

    if (popular === "true") {
      andConditions.push({
        $or: [{ isPopular: true }, { badge: { $in: ["Bestseller", "Best Value", "Trending"] } }],
      });
    }

    if (featured === "true") {
      filter.isFeatured = true;
    }

    if (onSale === "true") {
      andConditions.push({ $or: [{ isOnSale: true }, { discountPercent: { $gt: 0 } }] });
    }

    if (newArrival === "true") {
      filter.isNewArrival = true;
    }

    if (inStock === "true") {
      filter.inStock = true;
    }

    // Price / budget filter
    const priceRange = {};
    if (minPrice !== undefined && minPrice !== "" && !Number.isNaN(Number(minPrice))) {
      priceRange.$gte = Number(minPrice);
    }
    if (maxPrice !== undefined && maxPrice !== "" && !Number.isNaN(Number(maxPrice))) {
      priceRange.$lte = Number(maxPrice);
    }
    if (budget) {
      const budgetMap = {
        economy: { $gte: 59, $lte: 119 },
        mid: { $gte: 129, $lte: 199 },
        premium: { $gte: 200, $lte: 399 },
        luxury: { $gte: 400, $lte: 799 },
      };
      if (budgetMap[budget]) {
        Object.assign(priceRange, budgetMap[budget]);
      }
    }
    if (Object.keys(priceRange).length > 0) {
      filter.sellingPrice = priceRange;
    }

    if (search) {
      const rx = new RegExp(escapeRegex(String(search).trim()), "i");
      andConditions.push({
        $or: [
          { name: rx },
          { websiteDisplayName: rx },
          { sku: rx },
          { brand: rx },
          { material: rx },
          { category: rx },
          { subCategory: rx },
          { type: rx },
          { pattern: rx },
          { shade: rx },
          { shadeName: rx },
          { description: rx },
          { tags: rx },
        ],
      });
    }

    if (andConditions.length > 0) {
      filter.$and = andConditions;
    }

    let sortObj = { isPopular: -1, websiteSortOrder: 1, name: 1 };
    switch (sort) {
      case "price-low":
        sortObj = { sellingPrice: 1, name: 1 };
        break;
      case "price-high":
        sortObj = { sellingPrice: -1, name: 1 };
        break;
      case "name":
        sortObj = { name: 1 };
        break;
      case "new":
        sortObj = { isNewArrival: -1, createdAt: -1 };
        break;
      case "featured":
        sortObj = { isFeatured: -1, websiteSortOrder: 1, name: 1 };
        break;
      case "sortOrder":
        sortObj = { websiteSortOrder: 1, createdAt: -1 };
        break;
      default:
        sortObj = { isPopular: -1, isFeatured: -1, websiteSortOrder: 1, name: 1 };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 200));
    const skip = (pageNum - 1) * limitNum;

    const [total, docs] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter).sort(sortObj).skip(skip).limit(limitNum),
    ]);

    const products = sanitizeList(docs);
    res.set("X-Total-Count", String(total));

    // Preserve direct array response by default for backwards compatibility with existing clients/tests
    if (paginated === "true" || req.query.page !== undefined) {
      return res.json({
        products,
        items: products,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum),
        },
      });
    }

    return res.json(products);
  } catch (error) {
    next(error);
  }
};

// @desc    Get popular public products
// @route   GET /api/products/popular
export const getPopularProducts = async (req, res, next) => {
  try {
    const limitNum = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const filter = {
      ...buildPublicFilter(),
      $or: [{ isPopular: true }, { badge: { $in: ["Bestseller", "Best Value", "Trending"] } }],
    };

    let docs = await Product.find(filter)
      .sort({ isPopular: -1, websiteSortOrder: 1, updatedAt: -1 })
      .limit(limitNum);

    if (docs.length === 0) {
      docs = await Product.find(buildPublicFilter())
        .sort({ websiteSortOrder: 1, createdAt: -1 })
        .limit(limitNum);
    }

    res.json(sanitizeList(docs));
  } catch (error) {
    next(error);
  }
};

// @desc    Get featured public products
// @route   GET /api/products/featured
export const getFeaturedProducts = async (req, res, next) => {
  try {
    const limitNum = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const filter = {
      ...buildPublicFilter(),
      $or: [{ isFeatured: true }, { badge: { $in: ["Premium", "Luxury", "Ultra Luxury", "Designer Choice"] } }],
    };

    const docs = await Product.find(filter)
      .sort({ isFeatured: -1, websiteSortOrder: 1, updatedAt: -1 })
      .limit(limitNum);

    res.json(sanitizeList(docs));
  } catch (error) {
    next(error);
  }
};

// @desc    Get products by category slug or legacyId
// @route   GET /api/products/category/:slug
export const getProductsByCategory = async (req, res, next) => {
  try {
    const rawSlug = String(req.params.slug || "").trim().toLowerCase();
    const categoryDoc = await Category.findOne({
      isArchived: { $ne: true },
      isVisible: true,
      $or: [{ slug: rawSlug }, { legacyId: rawSlug }],
    });

    const filter = buildPublicFilter();
    if (categoryDoc) {
      if (categoryDoc.level === 0) {
        const subCats = await Category.find({
          parentCategory: categoryDoc._id,
          isArchived: { $ne: true },
        });
        const subIds = subCats.map((s) => s._id);
        const subNames = subCats.map((s) => new RegExp(`^${escapeRegex(s.name)}$`, "i"));
        filter.$or = [
          { type: categoryDoc.legacyId || categoryDoc.slug },
          { categoryRef: categoryDoc._id },
          ...(subIds.length ? [{ categoryRef: { $in: subIds } }] : []),
          ...(subNames.length ? [{ category: { $in: subNames } }, { subCategory: { $in: subNames } }] : []),
        ];
      } else {
        const rx = new RegExp(escapeRegex(categoryDoc.name), "i");
        filter.$or = [{ categoryRef: categoryDoc._id }, { category: rx }, { subCategory: rx }];
      }
    } else {
      const rx = new RegExp(escapeRegex(rawSlug.replace(/-/g, " ")), "i");
      filter.$or = [{ type: rawSlug }, { category: rx }, { subCategory: rx }];
    }

    const docs = await Product.find(filter).sort({ websiteSortOrder: 1, name: 1 });
    res.json({
      category: categoryDoc || null,
      products: sanitizeList(docs),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single public product by slug
// @route   GET /api/products/slug/:slug
export const getProductBySlug = async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const product = await Product.findOne({
      slug,
      isArchived: { $ne: true },
      isVisible: true,
      status: { $in: ["Active", "Discontinued"] },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const payload = Product.toPublicJSON(product);
    payload.isDiscontinued = product.status === "Discontinued" || product.availabilityStatus === "Discontinued";
    res.json(payload);
  } catch (error) {
    next(error);
  }
};

// @desc    Get single public product by id, sku, slug, or ObjectId
// @route   GET /api/products/:id
export const getProductById = async (req, res, next) => {
  try {
    const identifier = String(req.params.id || "").trim();
    const orQuery = [
      { id: identifier },
      { slug: identifier.toLowerCase() },
      { sku: identifier.toUpperCase() },
    ];
    if (mongoose.Types.ObjectId.isValid(identifier)) {
      orQuery.push({ _id: identifier });
    }

    const product = await Product.findOne({
      $or: orQuery,
      isArchived: { $ne: true },
      isVisible: true,
      status: { $in: ["Active", "Discontinued"] },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const payload = Product.toPublicJSON(product);
    payload.isDiscontinued = product.status === "Discontinued" || product.availabilityStatus === "Discontinued";
    res.json(payload);
  } catch (error) {
    next(error);
  }
};

// @desc    Batch lookup products for cart/wishlist hydration and availability checks
// @route   POST /api/products/lookup
export const lookupProducts = async (req, res, next) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ products: [], unavailable: [] });
    }

    const cleanIds = ids.slice(0, 100).map((id) => String(id).trim());
    const docs = await Product.find({ id: { $in: cleanIds } });
    const byId = new Map(docs.map((d) => [d.id, d]));

    const products = [];
    const unavailable = [];

    for (const id of cleanIds) {
      const doc = byId.get(id);
      if (!doc || doc.isArchived || !doc.isVisible || ["Draft", "Inactive"].includes(doc.status)) {
        unavailable.push({ product_id: id, reason: "hidden", message: "Product is no longer available" });
        continue;
      }
      if (doc.status === "Discontinued" || doc.availabilityStatus === "Discontinued") {
        unavailable.push({ product_id: id, reason: "discontinued", message: "Product has been discontinued" });
      } else if (!doc.inStock || doc.availabilityStatus === "Out of Stock") {
        unavailable.push({ product_id: id, reason: "out_of_stock", message: "Product is currently out of stock" });
      }
      products.push(Product.toPublicJSON(doc));
    }

    res.json({ products, unavailable });
  } catch (error) {
    next(error);
  }
};
