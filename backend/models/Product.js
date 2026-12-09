import mongoose from "mongoose";
import { normalizeDimensionsAndSpecs } from "../utils/dimensions.js";

export const PRICING_UNITS = [
  "sqft",
  "sqm",
  "box",
  "tile",
  "plank",
  "piece",
  "slab",
  "board",
  "pack",
  "roll",
  "kg",
  "litre",
  "kit",
  "bag",
  "set",
];

export const CURRENCIES = [
  "AED",
  "USD",
  "EUR",
  "GBP",
  "INR",
  "SAR",
  "OMR",
  "QAR",
  "BHD",
  "KWD",
];

export const PRODUCT_STATUSES = ["Draft", "Active", "Inactive", "Discontinued"];

export const AVAILABILITY_STATUSES = [
  "In Stock",
  "Low Stock",
  "Out of Stock",
  "Made to Order",
  "Pre-Order",
  "Discontinued",
  "On Request",
];

export const slugify = (text = "") =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const imageItemSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    alt: { type: String, default: "", trim: true },
    isPrimary: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    kind: {
      type: String,
      enum: ["gallery", "swatch", "installation"],
      default: "gallery",
    },
  },
  { _id: false }
);

const customSpecSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    value: { type: String, default: "", trim: true },
    group: { type: String, default: "General", trim: true },
  },
  { _id: false }
);

const variantSchema = new mongoose.Schema(
  {
    sku: { type: String, trim: true, uppercase: true, default: "" },
    name: { type: String, trim: true, default: "" },
    shadeName: { type: String, trim: true, default: "" },
    shadeCode: { type: String, trim: true, default: "" },
    colourFamily: { type: String, trim: true, default: "" },
    size: { type: String, trim: true, default: "" },
    thickness: { type: String, trim: true, default: "" },
    finish: { type: String, trim: true, default: "" },
    packSize: { type: String, trim: true, default: "" },
    mrp: { type: Number, min: 0, default: 0 },
    sellingPrice: { type: Number, min: 0, default: 0 },
    stockQuantity: { type: Number, min: 0, default: 0 },
    stockUnit: { type: String, trim: true, default: "sqft" },
    availabilityStatus: {
      type: String,
      enum: AVAILABILITY_STATUSES,
      default: "In Stock",
    },
    image: { type: String, trim: true, default: "" },
    attributes: { type: mongoose.Schema.Types.Mixed, default: {} },
    isActive: { type: Boolean, default: true },
  },
  { _id: true }
);

const productSchema = new mongoose.Schema(
  {
    // Legacy & public stable identifier (e.g. "tile-001", "PRD-000097")
    id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    sku: {
      type: String,
      required: [true, "SKU is required"],
      unique: true,
      uppercase: true,
      trim: true,
    },
    parentSku: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
    },
    websiteDisplayName: {
      type: String,
      trim: true,
      default: "",
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    shortDescription: {
      type: String,
      default: "",
    },
    description: {
      type: String,
      default: "",
    },

    // Taxonomy
    type: {
      type: String,
      trim: true,
      lowercase: true,
      default: "tile",
      index: true,
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      index: true,
    },
    subCategory: {
      type: String,
      trim: true,
      default: "",
    },
    categoryGroup: {
      type: String,
      trim: true,
      default: "",
    },
    websiteCategory: {
      type: String,
      trim: true,
      default: "",
    },
    categoryRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
      index: true,
    },
    brand: {
      type: String,
      trim: true,
      default: "Floor First",
    },
    manufacturer: {
      type: String,
      trim: true,
      default: "",
    },
    collectionName: {
      type: String,
      trim: true,
      default: "",
    },
    countryOfOrigin: {
      type: String,
      trim: true,
      default: "",
    },
    barcode: {
      type: String,
      trim: true,
      default: "",
    },
    tags: {
      type: [String],
      default: [],
    },
    space: {
      type: [String],
      default: [],
    },
    useCases: {
      type: [String],
      default: [],
    },
    features: {
      type: [String],
      default: [],
    },
    benefits: {
      type: [String],
      default: [],
    },

    // Shade & Colour
    shade: {
      type: String,
      trim: true,
      default: "",
    },
    shadeName: {
      type: String,
      trim: true,
      default: "",
    },
    shadeCode: {
      type: String,
      trim: true,
      default: "",
    },
    colourFamily: {
      type: String,
      trim: true,
      default: "",
    },
    colourDescription: {
      type: String,
      trim: true,
      default: "",
    },

    // Pricing & Commercial
    mrp: {
      type: Number,
      min: [0, "MRP cannot be negative"],
      default: 0,
    },
    sellingPrice: {
      type: Number,
      required: [true, "Selling price is required"],
      min: [0, "Selling price cannot be negative"],
    },
    discountPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    pricingUnit: {
      type: String,
      enum: PRICING_UNITS,
      default: "sqft",
    },
    pricePerSqft: {
      type: Number,
      min: 0,
      default: 0,
    },
    currency: {
      type: String,
      enum: CURRENCIES,
      default: "AED",
    },
    costPrice: {
      type: Number,
      min: 0,
      default: null,
    },
    costPriceUnit: {
      type: String,
      trim: true,
      default: "sqft",
    },
    installationPrice: {
      type: Number,
      min: 0,
      default: 25,
    },
    installationPriceUnit: {
      type: String,
      trim: true,
      default: "sqft",
    },
    removalPrice: {
      type: Number,
      min: 0,
      default: 0,
    },
    wastageDefaultPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 7,
    },
    wastageSpecialPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 12,
    },
    minOrderQty: {
      type: Number,
      min: 0,
      default: 1,
    },
    minOrderUnit: {
      type: String,
      trim: true,
      default: "sqft",
    },
    vatTreatment: {
      type: String,
      trim: true,
      default: "Standard rated",
    },
    priceIncludesVat: {
      type: Boolean,
      default: true,
    },
    priceValidUntil: {
      type: Date,
      default: null,
    },
    allowPriceAboveMrp: {
      type: Boolean,
      default: false,
    },

    // Status & Flags
    status: {
      type: String,
      enum: PRODUCT_STATUSES,
      default: "Active",
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isVisible: {
      type: Boolean,
      default: true,
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    isPopular: {
      type: Boolean,
      default: false,
      index: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isNewArrival: {
      type: Boolean,
      default: false,
      index: true,
    },
    isOnSale: {
      type: Boolean,
      default: false,
    },
    badge: {
      type: String,
      trim: true,
      default: "",
    },
    websiteSortOrder: {
      type: Number,
      default: 0,
    },

    // Inventory & Supply
    stockQuantity: {
      type: Number,
      min: [0, "Stock quantity cannot be negative"],
      default: 250,
    },
    stockUnit: {
      type: String,
      trim: true,
      default: "sqft",
    },
    lowStockThreshold: {
      type: Number,
      min: [0, "Low stock threshold cannot be negative"],
      default: 25,
    },
    availabilityStatus: {
      type: String,
      enum: AVAILABILITY_STATUSES,
      default: "In Stock",
      index: true,
    },
    inStock: {
      type: Boolean,
      default: true,
      index: true,
    },
    madeToOrder: {
      type: Boolean,
      default: false,
    },
    procurementLeadTimeDays: {
      type: Number,
      min: 0,
      default: 0,
    },
    supplierName: {
      type: String,
      trim: true,
      default: "",
    },
    supplierCode: {
      type: String,
      trim: true,
      default: "",
    },
    supplierProductRef: {
      type: String,
      trim: true,
      default: "",
    },
    sampleAvailable: {
      type: Boolean,
      default: false,
    },
    sampleSku: {
      type: String,
      trim: true,
      default: "",
    },
    sampleStockQuantity: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Dimensions & Packaging
    dimensions: {
      productForm: { type: String, trim: true, default: "" },
      length: { type: String, trim: true, default: "" },
      width: { type: String, trim: true, default: "" },
      thickness: { type: String, trim: true, default: "" },
      plankWidth: { type: String, trim: true, default: "" },
      rollWidth: { type: String, trim: true, default: "" },
      tilePanelSize: { type: String, trim: true, default: "" },
      dimensionUnit: { type: String, trim: true, default: "mm" },
      coveragePerPiece: { type: String, trim: true, default: "" },
      coverageUnit: { type: String, trim: true, default: "sqm" },
      piecesPerBox: { type: String, trim: true, default: "" },
      coveragePerBox: { type: String, trim: true, default: "" },
      packagingUnit: { type: String, trim: true, default: "box" },
      weightPerPiece: { type: String, trim: true, default: "" },
      weightUnit: { type: String, trim: true, default: "kg" },
      palletQuantity: { type: String, trim: true, default: "" },
    },

    // Common & Flooring-Specific Specifications
    material: {
      type: String,
      trim: true,
      default: "",
    },
    finish: {
      type: String,
      trim: true,
      default: "",
    },
    pattern: {
      type: String,
      trim: true,
      default: "",
    },
    warranty: {
      type: String,
      trim: true,
      default: "",
    },
    durabilityScore: {
      type: Number,
      min: 1,
      max: 10,
      default: 8,
    },
    maintenanceScore: {
      type: Number,
      min: 1,
      max: 10,
      default: 8,
    },
    trafficSuitability: {
      type: String,
      trim: true,
      default: "Medium",
    },
    installationOption: {
      type: String,
      trim: true,
      default: "Professional Installation",
    },
    waterResistance: {
      type: String,
      trim: true,
      default: "",
    },
    indoorOutdoorUse: {
      type: String,
      trim: true,
      default: "Indoor",
    },
    compatibleLayingPatterns: {
      type: [String],
      default: [],
    },
    technicalSpecs: {
      baseMaterial: { type: String, trim: true, default: "" },
      coreType: { type: String, trim: true, default: "" },
      wearLayerThickness: { type: String, trim: true, default: "" },
      totalWearLayer: { type: String, trim: true, default: "" },
      surfaceTexture: { type: String, trim: true, default: "" },
      edgeProfile: { type: String, trim: true, default: "" },
      recommendedSubfloor: { type: String, trim: true, default: "" },
      underlayRequirement: { type: String, trim: true, default: "" },
      slipResistance: { type: String, trim: true, default: "" },
      fireRating: { type: String, trim: true, default: "" },
      acousticRating: { type: String, trim: true, default: "" },
      thermalCompatibility: { type: String, trim: true, default: "" },
      uvResistance: { type: String, trim: true, default: "" },
      abrasionClass: { type: String, trim: true, default: "" },
      hardnessDensity: { type: String, trim: true, default: "" },
      waterAbsorption: { type: String, trim: true, default: "" },
      chemicalResistance: { type: String, trim: true, default: "" },
      maintenanceRequirements: { type: String, trim: true, default: "" },
      certifications: { type: String, trim: true, default: "" },
      technicalNotes: { type: String, trim: true, default: "" },
    },
    customSpecifications: {
      type: [customSpecSchema],
      default: [],
    },
    // Flexible map retained for backward compatibility
    specs: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    // Variants
    variants: {
      type: [variantSchema],
      default: [],
    },

    // Media & Documents
    thumbnail: {
      type: String,
      trim: true,
      default: "",
    },
    image: {
      type: String,
      trim: true,
      default: "",
    },
    images: {
      type: [imageItemSchema],
      default: [],
    },
    gallery: {
      type: [String],
      default: [],
    },
    swatchImageUrl: {
      type: String,
      trim: true,
      default: "",
    },
    installationImageUrl: {
      type: String,
      trim: true,
      default: "",
    },
    datasheetUrl: {
      type: String,
      trim: true,
      default: "",
    },
    installationGuideUrl: {
      type: String,
      trim: true,
      default: "",
    },

    // Ratings & SEO
    rating: {
      type: Number,
      default: 4.8,
      min: 0,
      max: 5,
    },
    reviews: {
      type: Number,
      default: 0,
      min: 0,
    },
    seoTitle: {
      type: String,
      trim: true,
      default: "",
    },
    seoDescription: {
      type: String,
      trim: true,
      default: "",
    },
    seoKeywords: {
      type: [String],
      default: [],
    },

    // Admin Metadata
    clonedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },
    internalNotes: {
      type: String,
      default: "",
    },
    createdBy: {
      type: String,
      default: "",
    },
    updatedBy: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret._mongoId = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

productSchema.index({ name: "text", sku: "text", category: "text", brand: "text", material: "text", tags: "text" });
productSchema.index({ isArchived: 1, isVisible: 1, status: 1 });
productSchema.index({ isPopular: 1, isFeatured: 1 });
productSchema.index({ type: 1, category: 1 });
productSchema.index({ sellingPrice: 1 });
productSchema.index({ stockQuantity: 1 });
productSchema.index({ updatedAt: -1 });
productSchema.index({ websiteSortOrder: 1 });

productSchema.pre("validate", function () {
  if (this.sku) {
    this.sku = this.sku.trim().toUpperCase();
  }
  if (!this.id) {
    this.id = this.sku ? this.sku.toLowerCase() : `prd-${Date.now()}`;
  }
  if (!this.slug) {
    const base = slugify(this.name || this.id);
    const suffix = slugify(this.sku || this.id);
    this.slug = base && suffix && !base.includes(suffix) ? `${base}-${suffix}` : base || suffix || `product-${Date.now()}`;
  } else {
    this.slug = slugify(this.slug);
  }
});

productSchema.pre("save", function () {
  if (!this.websiteDisplayName) {
    this.websiteDisplayName = this.name;
  }

  // Pricing normalization
  if (this.sellingPrice === undefined || this.sellingPrice === null) {
    this.sellingPrice = this.pricePerSqft || 0;
  }
  if (!this.mrp || this.mrp < 0) {
    this.mrp = this.sellingPrice;
  }
  if (this.mrp > this.sellingPrice && this.mrp > 0) {
    this.discountPercent = Math.round(((this.mrp - this.sellingPrice) / this.mrp) * 100);
    this.isOnSale = true;
  } else {
    this.discountPercent = 0;
  }

  // Keep pricePerSqft synchronized for storefront compatibility
  if (this.pricingUnit === "sqft") {
    this.pricePerSqft = this.sellingPrice;
  } else if (this.pricingUnit === "sqm") {
    this.pricePerSqft = Number((this.sellingPrice / 10.7639).toFixed(2));
  } else if (!this.pricePerSqft) {
    this.pricePerSqft = this.sellingPrice;
  }

  // Media synchronization
  if (Array.isArray(this.images) && this.images.length > 0) {
    const hasPrimary = this.images.some((img) => img.isPrimary);
    if (!hasPrimary) {
      this.images[0].isPrimary = true;
    }
    const primary = this.images.find((img) => img.isPrimary) || this.images[0];
    this.thumbnail = primary.url;
    this.image = primary.url;
    this.gallery = this.images.map((img) => img.url);
  } else if (this.thumbnail || this.image) {
    const primaryUrl = this.thumbnail || this.image;
    this.thumbnail = primaryUrl;
    this.image = primaryUrl;
    this.images = [{ url: primaryUrl, alt: this.name || "", isPrimary: true, sortOrder: 0, kind: "gallery" }];
    if (!this.gallery || this.gallery.length === 0) {
      this.gallery = [primaryUrl];
    }
  } else {
    this.thumbnail = "";
    this.image = "";
  }

  // Status & Availability normalization
  if (this.isArchived) {
    this.isVisible = false;
    this.isActive = false;
  } else {
    this.isActive = this.status === "Active";
  }

  const manualSpecialAvailability = ["Made to Order", "Pre-Order", "Discontinued", "On Request"].includes(
    this.availabilityStatus
  );
  const explicitOutOfStock =
    this.isModified("availabilityStatus") && this.availabilityStatus === "Out of Stock";

  if (this.status === "Discontinued") {
    this.availabilityStatus = "Discontinued";
  } else if (explicitOutOfStock) {
    this.availabilityStatus = "Out of Stock";
  } else if (
    !manualSpecialAvailability &&
    (this.isModified("stockQuantity") || this.isModified("availabilityStatus") || this.isNew || this.availabilityStatus !== "Out of Stock")
  ) {
    if (this.stockQuantity <= 0) {
      this.availabilityStatus = "Out of Stock";
    } else if (this.stockQuantity <= (this.lowStockThreshold ?? 25)) {
      this.availabilityStatus = "Low Stock";
    } else {
      this.availabilityStatus = "In Stock";
    }
  }

  this.inStock =
    this.status !== "Discontinued" &&
    !["Out of Stock", "Discontinued"].includes(this.availabilityStatus);

  // Dimensions & technical specs normalization (mm unit + automatic coveragePerBox)
  const currentDimensions = this.dimensions?.toObject?.() || this.dimensions || {};
  const currentTechnicalSpecs = this.technicalSpecs?.toObject?.() || this.technicalSpecs || {};
  const { dimensions: normalizedDims, technicalSpecs: normalizedTech } = normalizeDimensionsAndSpecs(
    currentDimensions,
    currentTechnicalSpecs
  );
  this.dimensions = normalizedDims;
  this.technicalSpecs = normalizedTech;

  // Sync specs object from customSpecifications for legacy compatibility
  if (Array.isArray(this.customSpecifications) && this.customSpecifications.length > 0) {
    const merged = { ...(this.specs || {}) };
    for (const item of this.customSpecifications) {
      if (item.key) merged[item.key] = item.value;
    }
    this.specs = merged;
  }
});

/**
 * Strips sensitive admin-only fields before returning product data to public endpoints.
 */
productSchema.statics.toPublicJSON = function (doc) {
  const obj = typeof doc.toJSON === "function" ? doc.toJSON() : { ...doc };
  delete obj.costPrice;
  delete obj.costPriceUnit;
  delete obj.supplierName;
  delete obj.supplierCode;
  delete obj.supplierProductRef;
  delete obj.internalNotes;
  delete obj.createdBy;
  delete obj.updatedBy;
  return obj;
};

const Product = mongoose.model("Product", productSchema);
export default Product;
