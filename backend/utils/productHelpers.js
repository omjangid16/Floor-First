import {
  PRICING_UNITS,
  CURRENCIES,
  PRODUCT_STATUSES,
  AVAILABILITY_STATUSES,
  slugify,
} from "../models/Product.js";
import ProductAuditLog from "../models/ProductAuditLog.js";
import {
  parseMmNumeric,
  normalizeDimensionsAndSpecs,
} from "./dimensions.js";

export const escapeRegex = (str = "") =>
  String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const isValidImageUrlOrPath = (val) => {
  if (!val || typeof val !== "string") return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const normalizeUnit = (unit, fallback = "sqft") => {
  if (!unit) return fallback;
  const normalized = String(unit).trim().toLowerCase();
  const aliases = {
    "sq ft": "sqft",
    "sq.ft": "sqft",
    "per sqft": "sqft",
    "sq m": "sqm",
    "sq.m": "sqm",
    sqmt: "sqm",
    "per sqm": "sqm",
    pcs: "piece",
    pc: "piece",
    pieces: "piece",
    boxes: "box",
    tiles: "tile",
    planks: "plank",
    packs: "pack",
    rolls: "roll",
    slabs: "slab",
    boards: "board",
    liter: "litre",
    litres: "litre",
    liters: "litre",
  };
  return aliases[normalized] || normalized;
};

/**
 * Validates and normalizes product payload for both API forms and Excel imports.
 * Returns { errors: [{ field, message }], normalized: Object }.
 */
export const validateProductPayload = (payload = {}, options = {}) => {
  const { isUpdate = false, allowPriceAboveMrp = Boolean(payload.allowPriceAboveMrp) } = options;
  const errors = [];

  if (!isUpdate || payload.sku !== undefined) {
    const sku = String(payload.sku || "").trim().toUpperCase();
    if (!sku) {
      errors.push({ field: "sku", message: "SKU is required" });
    } else if (!/^[A-Z0-9][A-Z0-9_-]{1,63}$/.test(sku)) {
      errors.push({
        field: "sku",
        message: "SKU must be 2–64 characters using letters, numbers, hyphens, or underscores",
      });
    }
  }

  if (!isUpdate || payload.name !== undefined) {
    const name = String(payload.name || "").trim();
    if (!name) {
      errors.push({ field: "name", message: "Product name is required" });
    }
  }

  if (!isUpdate || payload.category !== undefined) {
    const category = String(payload.category || "").trim();
    if (!category) {
      errors.push({ field: "category", message: "Category is required" });
    }
  }

  const hasSellingPrice = payload.sellingPrice !== undefined || payload.pricePerSqft !== undefined;
  const sellingPriceRaw = payload.sellingPrice ?? payload.pricePerSqft;
  let sellingPriceNum;
  if (!isUpdate || hasSellingPrice) {
    sellingPriceNum = Number(sellingPriceRaw);
    if (sellingPriceRaw === "" || sellingPriceRaw === null || sellingPriceRaw === undefined || Number.isNaN(sellingPriceNum)) {
      errors.push({ field: "sellingPrice", message: "Selling price must be a valid number" });
    } else if (sellingPriceNum < 0) {
      errors.push({ field: "sellingPrice", message: "Selling price cannot be negative" });
    }
  }

  let mrpNum;
  if (payload.mrp !== undefined && payload.mrp !== "" && payload.mrp !== null) {
    mrpNum = Number(payload.mrp);
    if (Number.isNaN(mrpNum) || mrpNum < 0) {
      errors.push({ field: "mrp", message: "MRP must be a valid non-negative number" });
    } else if (
      sellingPriceNum !== undefined &&
      !Number.isNaN(sellingPriceNum) &&
      mrpNum > 0 &&
      sellingPriceNum > mrpNum &&
      !allowPriceAboveMrp
    ) {
      errors.push({
        field: "sellingPrice",
        message: "Selling price cannot exceed MRP unless explicitly allowed",
      });
    }
  }

  if (payload.stockQuantity !== undefined && payload.stockQuantity !== "" && payload.stockQuantity !== null) {
    const stock = Number(payload.stockQuantity);
    if (Number.isNaN(stock) || stock < 0) {
      errors.push({ field: "stockQuantity", message: "Stock quantity must be 0 or greater" });
    }
  }

  if (payload.lowStockThreshold !== undefined && payload.lowStockThreshold !== "" && payload.lowStockThreshold !== null) {
    const threshold = Number(payload.lowStockThreshold);
    if (Number.isNaN(threshold) || threshold < 0) {
      errors.push({ field: "lowStockThreshold", message: "Low stock threshold must be 0 or greater" });
    }
  }

  if (payload.websiteSortOrder !== undefined && payload.websiteSortOrder !== "" && payload.websiteSortOrder !== null) {
    const sortOrderNum = Number(payload.websiteSortOrder);
    if (!Number.isInteger(sortOrderNum) || sortOrderNum < 0) {
      errors.push({
        field: "websiteSortOrder",
        message: "Website sort order must be a whole number (0 or greater)",
      });
    }
  }

  if (payload.pricingUnit !== undefined && payload.pricingUnit !== "") {
    const u = normalizeUnit(payload.pricingUnit);
    if (!PRICING_UNITS.includes(u)) {
      errors.push({
        field: "pricingUnit",
        message: `Unsupported pricing unit "${payload.pricingUnit}". Supported: ${PRICING_UNITS.join(", ")}`,
      });
    }
  }

  if (payload.currency !== undefined && payload.currency !== "") {
    const cur = String(payload.currency).trim().toUpperCase();
    if (!CURRENCIES.includes(cur)) {
      errors.push({
        field: "currency",
        message: `Unsupported currency "${payload.currency}". Supported: ${CURRENCIES.join(", ")}`,
      });
    }
  }

  if (payload.status !== undefined && payload.status !== "") {
    if (!PRODUCT_STATUSES.includes(payload.status)) {
      errors.push({
        field: "status",
        message: `Invalid status "${payload.status}". Expected: ${PRODUCT_STATUSES.join(", ")}`,
      });
    }
  }

  if (payload.availabilityStatus !== undefined && payload.availabilityStatus !== "") {
    if (!AVAILABILITY_STATUSES.includes(payload.availabilityStatus)) {
      errors.push({
        field: "availabilityStatus",
        message: `Invalid availability status "${payload.availabilityStatus}". Expected: ${AVAILABILITY_STATUSES.join(", ")}`,
      });
    }
  }

  // Validate image URLs when provided
  if (payload.thumbnail && !isValidImageUrlOrPath(payload.thumbnail)) {
    errors.push({ field: "thumbnail", message: "Thumbnail must be a valid http(s) URL or relative /path" });
  }
  if (payload.image && !isValidImageUrlOrPath(payload.image)) {
    errors.push({ field: "image", message: "Image must be a valid http(s) URL or relative /path" });
  }
  if (Array.isArray(payload.images)) {
    payload.images.forEach((img, idx) => {
      const url = typeof img === "string" ? img : img?.url;
      if (url && !isValidImageUrlOrPath(url)) {
        errors.push({
          field: `images[${idx}]`,
          message: `Image #${idx + 1} has an invalid URL or path`,
        });
      }
    });
  }
  if (payload.swatchImageUrl && !isValidImageUrlOrPath(payload.swatchImageUrl)) {
    errors.push({ field: "swatchImageUrl", message: "Swatch image must be a valid http(s) URL or relative /path" });
  }
  if (payload.installationImageUrl && !isValidImageUrlOrPath(payload.installationImageUrl)) {
    errors.push({
      field: "installationImageUrl",
      message: "Installation reference image must be a valid http(s) URL or relative /path",
    });
  }

  // Validate variant SKUs / prices if provided
  if (Array.isArray(payload.variants)) {
    const seenVariantSkus = new Set();
    payload.variants.forEach((v, idx) => {
      if (v.sku) {
        const vSku = String(v.sku).trim().toUpperCase();
        if (seenVariantSkus.has(vSku)) {
          errors.push({ field: `variants[${idx}].sku`, message: `Duplicate variant SKU "${vSku}"` });
        }
        seenVariantSkus.add(vSku);
      }
      if (v.sellingPrice !== undefined && v.sellingPrice !== "" && (Number.isNaN(Number(v.sellingPrice)) || Number(v.sellingPrice) < 0)) {
        errors.push({ field: `variants[${idx}].sellingPrice`, message: `Variant #${idx + 1} selling price is invalid` });
      }
      if (v.stockQuantity !== undefined && v.stockQuantity !== "" && (Number.isNaN(Number(v.stockQuantity)) || Number(v.stockQuantity) < 0)) {
        errors.push({ field: `variants[${idx}].stockQuantity`, message: `Variant #${idx + 1} stock quantity is invalid` });
      }
    });
  }

  if (payload.dimensions && typeof payload.dimensions === "object") {
    const dimLabels = {
      length: "Length (mm)",
      width: "Width (mm)",
      thickness: "Thickness / Height (mm)",
      piecesPerBox: "Pieces per Box",
      coveragePerBox: "Coverage per Box",
    };
    for (const [key, label] of Object.entries(dimLabels)) {
      const parsed = parseMmNumeric(payload.dimensions[key]);
      if (parsed !== null && parsed < 0) {
        errors.push({ field: `dimensions.${key}`, message: `${label} cannot be negative` });
      }
    }
  }
  if (payload.technicalSpecs?.wearLayerThickness !== undefined) {
    const wearParsed = parseMmNumeric(payload.technicalSpecs.wearLayerThickness);
    if (wearParsed !== null && wearParsed < 0) {
      errors.push({
        field: "technicalSpecs.wearLayerThickness",
        message: "Wear Layer Thickness (mm) cannot be negative",
      });
    }
  }

  const normalized = { ...payload };
  if (normalized.sku) normalized.sku = String(normalized.sku).trim().toUpperCase();
  if (normalized.pricingUnit) normalized.pricingUnit = normalizeUnit(normalized.pricingUnit);
  if (normalized.currency) normalized.currency = String(normalized.currency).trim().toUpperCase();
  if (normalized.slug) normalized.slug = slugify(normalized.slug);
  if (normalized.websiteSortOrder !== undefined && normalized.websiteSortOrder !== "" && normalized.websiteSortOrder !== null) {
    const parsedSortOrder = Number(normalized.websiteSortOrder);
    if (Number.isInteger(parsedSortOrder) && parsedSortOrder >= 0) {
      normalized.websiteSortOrder = parsedSortOrder;
    }
  }

  if (normalized.dimensions || normalized.technicalSpecs) {
    const { dimensions: normDims, technicalSpecs: normTech } = normalizeDimensionsAndSpecs(
      normalized.dimensions || {},
      normalized.technicalSpecs || {}
    );
    if (normalized.dimensions) normalized.dimensions = normDims;
    if (normalized.technicalSpecs) normalized.technicalSpecs = normTech;
  }

  for (const listField of ["features", "benefits", "seoKeywords", "tags", "useCases"]) {
    if (Array.isArray(normalized[listField])) {
      normalized[listField] = normalized[listField]
        .map((item) => String(item || "").trim())
        .filter(Boolean);
    }
  }

  if (Array.isArray(normalized.images)) {
    normalized.images = normalized.images
      .map((img, index) => {
        if (typeof img === "string") {
          return { url: img.trim(), alt: normalized.name || "", isPrimary: index === 0, sortOrder: index, kind: "gallery" };
        }
        if (img && img.url) {
          return {
            url: String(img.url).trim(),
            alt: String(img.alt || normalized.name || "").trim(),
            isPrimary: Boolean(img.isPrimary),
            sortOrder: Number.isFinite(Number(img.sortOrder)) ? Number(img.sortOrder) : index,
            kind: img.kind || "gallery",
          };
        }
        return null;
      })
      .filter(Boolean);
  }

  return { errors, normalized };
};

const TRACKED_AUDIT_FIELDS = [
  "name",
  "sku",
  "category",
  "type",
  "brand",
  "mrp",
  "sellingPrice",
  "discountPercent",
  "pricingUnit",
  "currency",
  "status",
  "isVisible",
  "isArchived",
  "isPopular",
  "isFeatured",
  "isNewArrival",
  "isOnSale",
  "stockQuantity",
  "stockUnit",
  "lowStockThreshold",
  "availabilityStatus",
  "thumbnail",
  "description",
];

export const computeProductDiffs = (beforeObj = {}, afterObj = {}) => {
  const changes = [];
  for (const field of TRACKED_AUDIT_FIELDS) {
    const prev = beforeObj[field] ?? null;
    const next = afterObj[field] ?? null;
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      changes.push({ field, oldValue: prev, newValue: next });
    }
  }
  return changes;
};

export const recordAuditLog = async ({
  product = null,
  productId = "",
  sku = "",
  productName = "",
  action,
  admin = null,
  changes = [],
  source = "dashboard",
  importBatchId = null,
  note = "",
}) => {
  try {
    await ProductAuditLog.create({
      product: product?._id || null,
      productId: product?.id || productId,
      sku: product?.sku || sku,
      productName: product?.name || productName,
      action,
      admin: admin?._id || null,
      adminEmail: admin?.email || "",
      adminName: admin?.fullName || admin?.username || "",
      changes,
      source,
      importBatchId,
      note,
    });
  } catch (err) {
    console.error("[AuditLog] Failed to write audit entry:", err.message);
  }
};
