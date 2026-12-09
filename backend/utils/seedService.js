import User from "../models/User.js";
import Category from "../models/Category.js";
import Product, { slugify } from "../models/Product.js";
import { products as legacyProducts } from "../data/products.js";
import {
  parentCategories,
  flooringSubcategories,
  resolveCategoryMetadata,
} from "../data/categoriesData.js";

const buildSeedSku = (legacyProduct) => {
  const cleanId = String(legacyProduct.id || "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
  return cleanId.startsWith("FF-") ? cleanId : `FF-${cleanId}`;
};

export const seedCategories = async () => {
  const parentMap = new Map();

  for (const parent of parentCategories) {
    let doc = await Category.findOne({ slug: parent.slug });
    if (!doc) {
      doc = await Category.create({
        ...parent,
        level: 0,
        parentCategory: null,
        isVisible: true,
        isArchived: false,
      });
    }
    parentMap.set(parent.legacyId, doc);
  }

  let subCount = 0;
  for (let i = 0; i < flooringSubcategories.length; i++) {
    const sub = flooringSubcategories[i];
    const parentDoc = parentMap.get(sub.parentLegacyId);
    const existing = await Category.findOne({ slug: sub.slug });
    if (!existing) {
      await Category.create({
        name: sub.name,
        slug: sub.slug,
        legacyId: sub.slug,
        parentCategory: parentDoc?._id || null,
        categoryGroup: sub.categoryGroup,
        level: 1,
        benefitText: sub.benefitText,
        startingPrice: sub.startingPrice,
        isVisible: true,
        isArchived: false,
        sortOrder: i + 1,
      });
      subCount++;
    }
  }

  return {
    parentCount: parentMap.size,
    createdSubcategories: subCount,
  };
};

export const seedUsers = async () => {
  const results = { demoCreated: false, adminCreated: false, adminPromoted: false };

  const demoEmail = process.env.DEMO_USER_EMAIL;
  const demoPassword = process.env.DEMO_USER_PASSWORD;
  if (demoEmail && demoPassword) {
    const existingDemo = await User.findOne({ email: demoEmail.toLowerCase().trim() });
    if (!existingDemo) {
      await User.create({
        email: demoEmail.toLowerCase().trim(),
        password: demoPassword,
        fullName: "Demo User",
        phone: "+971 50 123 4567",
        username: "demouser",
        role: "user",
      });
      results.demoCreated = true;
    }
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const normalizedEmail = adminEmail.toLowerCase().trim();
    const existingAdmin = await User.findOne({ email: normalizedEmail });
    if (!existingAdmin) {
      await User.create({
        email: normalizedEmail,
        password: adminPassword,
        fullName: "Floor First Admin",
        phone: "+971 4 000 0000",
        username: "admin",
        role: "admin",
      });
      results.adminCreated = true;
    } else if (existingAdmin.role !== "admin") {
      existingAdmin.role = "admin";
      await existingAdmin.save();
      results.adminPromoted = true;
    }
  }

  return results;
};

export const seedProducts = async () => {
  const existingCount = await Product.countDocuments();
  if (existingCount > 0) {
    return { seeded: 0, skipped: existingCount };
  }

  const categories = await Category.find().lean();
  const catByName = new Map(categories.map((c) => [c.name.toLowerCase(), c]));
  const catBySlug = new Map(categories.map((c) => [c.slug.toLowerCase(), c]));

  const created = [];
  for (let i = 0; i < legacyProducts.length; i++) {
    const p = legacyProducts[i];
    const meta = resolveCategoryMetadata(p.category, "");
    const matchedCat =
      catByName.get((meta.canonicalCategory || "").toLowerCase()) ||
      catByName.get((p.category || "").toLowerCase()) ||
      catBySlug.get((p.type || "").toLowerCase());

    const sku = buildSeedSku(p);
    const badge = p.badge || "";
    const isPopular = ["Bestseller", "Best Value", "Trending"].includes(badge);
    const isFeatured = ["Premium", "Luxury", "Ultra Luxury", "Designer Choice"].includes(badge);
    const sellingPrice = Number(p.pricePerSqft) || 0;
    const mrp = isPopular || badge === "Budget Friendly" ? Math.round(sellingPrice * 1.15) : sellingPrice;

    const doc = await Product.create({
      id: p.id,
      sku,
      name: p.name,
      websiteDisplayName: p.name,
      slug: slugify(`${p.name}-${p.id}`),
      shortDescription: (p.description || "").split(".")[0] ? `${(p.description || "").split(".")[0]}.` : "",
      description: p.description || "",
      type: p.type || meta.type || "tile",
      category: p.category,
      subCategory: meta.canonicalCategory || p.category,
      categoryGroup: meta.categoryGroup || matchedCat?.categoryGroup || "",
      websiteCategory: meta.canonicalCategory || p.category,
      categoryRef: matchedCat?._id || null,
      brand: "Floor First",
      space: Array.isArray(p.space) ? p.space : [],
      useCases: Array.isArray(p.useCases) ? p.useCases : [],
      features: Array.isArray(p.features) ? p.features : [],
      shade: p.shade || "",
      shadeName: p.shade ? p.shade.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "",
      material: p.material || "",
      pattern: p.pattern || "",
      finish: p.finish || "",
      warranty: p.warranty || "",
      durabilityScore: p.durabilityScore || 8,
      maintenanceScore: p.maintenanceScore || 8,
      trafficSuitability: p.trafficSuitability || "Medium",
      installationOption: p.installationOption || "Professional Installation",
      mrp,
      sellingPrice,
      pricingUnit: "sqft",
      pricePerSqft: sellingPrice,
      currency: p.currency || "AED",
      installationPrice: 25,
      installationPriceUnit: "sqft",
      status: "Active",
      isActive: true,
      isVisible: true,
      isArchived: false,
      isPopular,
      isFeatured,
      isNewArrival: i % 12 === 0,
      badge,
      websiteSortOrder: i + 1,
      stockQuantity: p.inStock === false ? 0 : 250,
      stockUnit: "sqft",
      lowStockThreshold: 25,
      availabilityStatus: p.inStock === false ? "Out of Stock" : "In Stock",
      inStock: p.inStock ?? true,
      image: p.image || "",
      thumbnail: p.image || "",
      gallery: Array.isArray(p.gallery) ? p.gallery : [],
      specs: {
        Material: p.material || "",
        Finish: p.finish || "",
        Pattern: p.pattern || "",
        Warranty: p.warranty || "",
        Traffic: p.trafficSuitability || "Medium",
        Installation: p.installationOption || "Professional Installation",
      },
      customSpecifications: [
        p.material ? { key: "Material", value: p.material, group: "General" } : null,
        p.finish ? { key: "Finish", value: p.finish, group: "Surface" } : null,
        p.pattern ? { key: "Pattern", value: p.pattern, group: "Design" } : null,
        p.warranty ? { key: "Warranty", value: p.warranty, group: "Warranty" } : null,
      ].filter(Boolean),
      createdBy: "seed",
      updatedBy: "seed",
    });

    created.push(doc);
  }

  return { seeded: created.length, skipped: 0 };
};

export const seedAllData = async () => {
  const userResult = await seedUsers();
  const categoryResult = await seedCategories();
  const productResult = await seedProducts();
  return { userResult, categoryResult, productResult };
};
