import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Star,
  ArrowUp,
  ArrowDown,
  Upload,
  AlertCircle,
  Layers,
  Tag,
  Boxes,
  Image as ImageIcon,
  Sliders,
  Sparkles,
  Copy,
  Eye,
  ChevronDown,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { invalidateCatalogQueries } from "@/hooks/useCatalog";
import { useToast } from "@/hooks/use-toast";
import { calculateCoveragePerBox, normalizeMmInput } from "@/lib/dimensions";
import AiDescriptionModal from "@/components/admin/AiDescriptionModal";
import AiImageGeneratorPanel from "@/components/admin/AiImageGeneratorPanel";
import ProductLivePreview from "@/components/admin/ProductLivePreview";

const PRICING_UNITS = [
  "sqft", "sqm", "box", "tile", "plank", "piece", "slab", "board", "pack", "roll", "kg", "litre", "kit", "bag", "set",
];
const CURRENCIES = ["AED", "USD", "EUR", "GBP", "INR", "SAR", "OMR", "QAR", "BHD", "KWD"];
const STATUSES = ["Active", "Draft", "Inactive", "Discontinued"];
const AVAILABILITY_STATUSES = [
  "In Stock",
  "Low Stock",
  "Out of Stock",
  "Made to Order",
  "Pre-Order",
  "On Request",
  "Discontinued",
];
const SPACE_OPTIONS = ["residential", "commercial", "industrial", "hospitality", "retail", "sports"];
const PRODUCT_FORMS = [
  "Plank", "Tile", "Slab", "Sheet", "Roll", "Board", "Panel", "Block", "Liquid / Resin", "Powder / Dry Mix", "Aggregate / Granule", "Rug", "Other",
];
const MATERIAL_OPTIONS = [
  "Clay",
  "porcelain",
  "Ceramic",
  "stone",
  "Vitrified ceramic",
  "Marble chips",
  "cement/resin",
  "Pigmented cement",
  "Natural stone",
  "Natural hardwood",
  "Multi-layer wood",
  "HDF laminate",
  "vinyl parquet",
  "PVC vinyl",
  "Synthetic polymer",
  "Epoxy resin",
  "Polyurethane resin",
  "Resin",
  "Methyl Methacrylate",
  "Textile fibers",
  "Nylon / polypropylene",
  "Natural timber",
];
const PATTERN_OPTIONS = [
  "Straight / Grid",
  "Staggered / Running Bond",
  "Mosaic / Patterned",
  "Modular / Versailles",
  "Border & Inlay Designs",
  "Random / Mixed Width",
  "Parquet & Geometric Styles",
  "Herringbone",
  "Chevron",
  "Other",
];

const ScrollableDropdown = ({
  id,
  value,
  options = [],
  placeholder = "Select...",
  onChange,
  hasError = false,
  allowClear = true,
  triggerClassName = "",
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const normalizedOptions = options.map((opt) =>
    typeof opt === "object" && opt !== null
      ? { value: String(opt.value), label: String(opt.label ?? opt.value) }
      : { value: String(opt), label: String(opt) }
  );

  const normalizedValue = String(value ?? "").trim();
  const hasCurrent =
    normalizedValue !== "" &&
    normalizedOptions.some((o) => o.value.toLowerCase() === normalizedValue.toLowerCase());

  const displayOptions =
    normalizedValue !== "" && !hasCurrent
      ? [{ value: normalizedValue, label: normalizedValue }, ...normalizedOptions]
      : normalizedOptions;

  const selectedOption = displayOptions.find(
    (o) => o.value.toLowerCase() === normalizedValue.toLowerCase()
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3.5 py-2.5 rounded-xl border bg-background flex items-center justify-between gap-2 text-left transition-colors ${hasError
            ? "border-destructive"
            : open
              ? "border-ring ring-2 ring-ring/20"
              : "border-border"
          } ${triggerClassName}`}
      >
        <span className={`truncate ${selectedOption ? "text-foreground" : "text-muted-foreground"}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""
            }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1 z-50 max-h-60 overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground shadow-luxury py-1"
        >
          {allowClear && (
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2 text-xs transition-colors ${!value
                  ? "bg-accent text-accent-foreground font-medium"
                  : "text-muted-foreground hover:bg-muted"
                }`}
            >
              {placeholder}
            </button>
          )}
          {displayOptions.map((opt) => {
            const selected =
              normalizedValue !== "" && opt.value.toLowerCase() === normalizedValue.toLowerCase();
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2 text-xs transition-colors ${selected
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-foreground hover:bg-muted"
                  }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const slugifyLocal = (text = "") =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const generateCloneCandidateSku = (sourceSku = "") => {
  const cleaned =
    String(sourceSku || "PRD")
      .toUpperCase()
      .replace(/-COPY(?:-[A-Z0-9]+)?$/i, "")
      .replace(/[^A-Z0-9_-]/g, "")
      .slice(0, 48) || "PRD";
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${cleaned}-COPY-${rand}`.slice(0, 64);
};

const MmInput = ({ value, onChange, placeholder }) => (
  <div className="relative flex items-center">
    <input
      type="text"
      inputMode="decimal"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full pl-3 pr-11 py-2 rounded-xl border border-border bg-background"
    />
    <span className="pointer-events-none absolute right-3 text-xs font-semibold text-muted-foreground">
      mm
    </span>
  </div>
);

const initialFormState = {
  name: "",
  websiteDisplayName: "",
  sku: "",
  parentSku: "",
  slug: "",
  category: "",
  categoryGroup: "",
  type: "tile",
  brand: "Floor First",
  manufacturer: "",
  collectionName: "",
  countryOfOrigin: "",
  barcode: "",
  shortDescription: "",
  description: "",
  tagsText: "",
  useCasesText: "",
  featuresText: "",
  benefitsText: "",
  space: ["residential"],
  shadeName: "",
  shadeCode: "",
  colourFamily: "",
  colourDescription: "",

  mrp: "",
  sellingPrice: "",
  pricingUnit: "sqft",
  currency: "AED",
  allowPriceAboveMrp: false,
  costPrice: "",
  costPriceUnit: "sqft",
  installationPrice: "25",
  installationPriceUnit: "sqft",
  removalPrice: "",
  wastageDefaultPercent: "7",
  wastageSpecialPercent: "12",
  minOrderQty: "1",
  minOrderUnit: "sqft",
  vatTreatment: "Standard rated",
  priceIncludesVat: true,

  status: "Active",
  isVisible: true,
  isPopular: false,
  isFeatured: false,
  isNewArrival: false,
  isOnSale: false,
  badge: "",
  websiteSortOrder: "",

  stockQuantity: "250",
  stockUnit: "sqft",
  lowStockThreshold: "25",
  availabilityStatus: "In Stock",
  madeToOrder: false,
  procurementLeadTimeDays: "0",
  supplierName: "",
  supplierCode: "",
  supplierProductRef: "",
  sampleAvailable: false,
  sampleSku: "",
  sampleStockQuantity: "0",

  material: "",
  finish: "",
  pattern: "",
  warranty: "",
  durabilityScore: "8",
  maintenanceScore: "8",
  trafficSuitability: "Medium",
  installationOption: "Professional Installation",
  waterResistance: "",
  indoorOutdoorUse: "Indoor",
  compatibleLayingPatternsText: "",

  dimensions: {
    productForm: "",
    length: "",
    width: "",
    thickness: "",
    plankWidth: "",
    rollWidth: "",
    tilePanelSize: "",
    dimensionUnit: "mm",
    coveragePerPiece: "",
    coverageUnit: "sqm",
    piecesPerBox: "",
    coveragePerBox: "",
    packagingUnit: "box",
    weightPerPiece: "",
    weightUnit: "kg",
    palletQuantity: "",
  },
  technicalSpecs: {
    baseMaterial: "",
    coreType: "",
    wearLayerThickness: "",
    totalWearLayer: "",
    surfaceTexture: "",
    edgeProfile: "",
    recommendedSubfloor: "",
    underlayRequirement: "",
    slipResistance: "",
    fireRating: "",
    acousticRating: "",
    thermalCompatibility: "",
    uvResistance: "",
    abrasionClass: "",
    hardnessDensity: "",
    waterAbsorption: "",
    chemicalResistance: "",
    maintenanceRequirements: "",
    certifications: "",
    technicalNotes: "",
  },
  customSpecifications: [],
  variants: [],
  images: [],
  swatchImageUrl: "",
  installationImageUrl: "",
  datasheetUrl: "",
  installationGuideUrl: "",
  seoTitle: "",
  seoDescription: "",
  seoKeywordsText: "",
  internalNotes: "",
};

const TABS = [
  { id: "basic", label: "Basic Info", icon: Tag },
  { id: "pricing", label: "Pricing & Flags", icon: Sparkles },
  { id: "inventory", label: "Inventory", icon: Boxes },
  { id: "specs", label: "Specs & Dimensions", icon: Sliders },
  { id: "variants", label: "Variants", icon: Layers },
  { id: "media", label: "Media & SEO", icon: ImageIcon },
];

const buildFormStateFromProduct = (p, { isClone = false } = {}) => {
  const cloneSku = isClone ? generateCloneCandidateSku(p.sku || p.id) : p.sku || "";
  const cloneName = isClone ? `${p.name || "Product"} (Copy)` : p.name || "";
  const clonedImages =
    Array.isArray(p.images) && p.images.length > 0
      ? p.images.map((img, idx) => ({
        url: img.url,
        alt: img.alt || cloneName,
        isPrimary: Boolean(img.isPrimary),
        sortOrder: Number.isFinite(Number(img.sortOrder)) ? Number(img.sortOrder) : idx,
        kind: img.kind || "gallery",
      }))
      : p.thumbnail || p.image
        ? [{ url: p.thumbnail || p.image, alt: cloneName, isPrimary: true, sortOrder: 0, kind: "gallery" }]
        : [];

  const clonedVariants = Array.isArray(p.variants)
    ? p.variants.map((v, idx) => {
      if (!isClone) return v;
      const cleanVariant = { ...v };
      delete cleanVariant._id;
      return {
        ...cleanVariant,
        sku: cloneSku ? `${cloneSku}-V${idx + 1}`.slice(0, 64) : "",
        stockQuantity: 0,
        availabilityStatus: "Out of Stock",
      };
    })
    : [];

  return {
    ...initialFormState,
    name: cloneName,
    websiteDisplayName: isClone
      ? p.websiteDisplayName
        ? `${p.websiteDisplayName} (Copy)`
        : cloneName
      : p.websiteDisplayName || "",
    sku: cloneSku,
    parentSku: p.parentSku || "",
    slug: isClone ? slugifyLocal(`${cloneName} ${cloneSku}`) : p.slug || "",
    category: p.category || "",
    categoryGroup: p.categoryGroup || "",
    type: p.type || "tile",
    brand: p.brand || "Floor First",
    manufacturer: p.manufacturer || "",
    collectionName: p.collectionName || "",
    countryOfOrigin: p.countryOfOrigin || "",
    barcode: isClone ? "" : p.barcode || "",
    shortDescription: p.shortDescription || "",
    description: p.description || "",
    tagsText: (p.tags || []).join(", "),
    useCasesText: (p.useCases || []).join(", "),
    featuresText: (p.features || []).join("\n"),
    benefitsText: (p.benefits || []).join("\n"),
    space: Array.isArray(p.space) && p.space.length ? p.space : ["residential"],
    shadeName: p.shadeName || "",
    shadeCode: p.shadeCode || "",
    colourFamily: p.colourFamily || "",
    colourDescription: p.colourDescription || "",

    mrp: p.mrp ?? "",
    sellingPrice: p.sellingPrice ?? p.pricePerSqft ?? "",
    pricingUnit: p.pricingUnit || "sqft",
    currency: p.currency || "AED",
    allowPriceAboveMrp: Boolean(p.allowPriceAboveMrp),
    costPrice: p.costPrice ?? "",
    costPriceUnit: p.costPriceUnit || "sqft",
    installationPrice: p.installationPrice ?? "25",
    installationPriceUnit: p.installationPriceUnit || "sqft",
    removalPrice: p.removalPrice ?? "",
    wastageDefaultPercent: p.wastageDefaultPercent ?? "7",
    wastageSpecialPercent: p.wastageSpecialPercent ?? "12",
    minOrderQty: p.minOrderQty ?? "1",
    minOrderUnit: p.minOrderUnit || "sqft",
    vatTreatment: p.vatTreatment || "Standard rated",
    priceIncludesVat: p.priceIncludesVat ?? true,

    status: isClone ? "Draft" : p.status || "Active",
    isVisible: isClone ? false : p.isVisible ?? true,
    isPopular: isClone ? false : Boolean(p.isPopular),
    isFeatured: isClone ? false : Boolean(p.isFeatured),
    isNewArrival: isClone ? false : Boolean(p.isNewArrival),
    isOnSale: isClone ? false : Boolean(p.isOnSale),
    badge: isClone ? "" : p.badge || "",
    websiteSortOrder: isClone ? "" : String(p.websiteSortOrder ?? 0),

    stockQuantity: isClone ? "0" : String(p.stockQuantity ?? 0),
    stockUnit: p.stockUnit || "sqft",
    lowStockThreshold: String(p.lowStockThreshold ?? 25),
    availabilityStatus: isClone ? "Out of Stock" : p.availabilityStatus || "In Stock",
    madeToOrder: Boolean(p.madeToOrder),
    procurementLeadTimeDays: String(p.procurementLeadTimeDays ?? 0),
    supplierName: p.supplierName || "",
    supplierCode: p.supplierCode || "",
    supplierProductRef: p.supplierProductRef || "",
    sampleAvailable: Boolean(p.sampleAvailable),
    sampleSku: isClone ? "" : p.sampleSku || "",
    sampleStockQuantity: isClone ? "0" : String(p.sampleStockQuantity ?? 0),

    material: (() => {
      const rawMat = String(p.material || p.technicalSpecs?.baseMaterial || "").trim();
      if (!rawMat) return "";
      return MATERIAL_OPTIONS.find((m) => m.toLowerCase() === rawMat.toLowerCase()) || rawMat;
    })(),
    finish: p.finish || "",
    pattern: (() => {
      const rawPat = String(
        p.pattern || (Array.isArray(p.compatibleLayingPatterns) ? p.compatibleLayingPatterns[0] : "") || ""
      ).trim();
      if (!rawPat) return "";
      return PATTERN_OPTIONS.find((pat) => pat.toLowerCase() === rawPat.toLowerCase()) || rawPat;
    })(),
    warranty: p.warranty || "",
    durabilityScore: String(p.durabilityScore ?? 8),
    maintenanceScore: String(p.maintenanceScore ?? 8),
    trafficSuitability: p.trafficSuitability || "Medium",
    installationOption: p.installationOption || "Professional Installation",
    waterResistance: p.waterResistance || "",
    indoorOutdoorUse: p.indoorOutdoorUse || "Indoor",
    compatibleLayingPatternsText: (p.compatibleLayingPatterns || []).join("; "),

    dimensions: (() => {
      const mergedDims = {
        ...initialFormState.dimensions,
        ...(p.dimensions || {}),
        dimensionUnit: p.dimensions?.dimensionUnit || "mm",
      };
      if (mergedDims.dimensionUnit === "mm") {
        mergedDims.length = normalizeMmInput(mergedDims.length);
        mergedDims.width = normalizeMmInput(mergedDims.width);
        mergedDims.thickness = normalizeMmInput(mergedDims.thickness);
      }
      mergedDims.piecesPerBox = normalizeMmInput(mergedDims.piecesPerBox);
      const computedCov = calculateCoveragePerBox(mergedDims);
      if (computedCov) mergedDims.coveragePerBox = computedCov;
      return mergedDims;
    })(),
    technicalSpecs: {
      ...initialFormState.technicalSpecs,
      ...(p.technicalSpecs || {}),
      wearLayerThickness: normalizeMmInput(p.technicalSpecs?.wearLayerThickness || ""),
    },
    customSpecifications: Array.isArray(p.customSpecifications)
      ? p.customSpecifications.map((cs) => ({
        key: cs.key,
        value: cs.value,
        group: cs.group || "General",
      }))
      : [],
    variants: clonedVariants,
    images: clonedImages,
    swatchImageUrl: p.swatchImageUrl || "",
    installationImageUrl: p.installationImageUrl || "",
    datasheetUrl: p.datasheetUrl || "",
    installationGuideUrl: p.installationGuideUrl || "",
    seoTitle: p.seoTitle || "",
    seoDescription: p.seoDescription || "",
    seoKeywordsText: (p.seoKeywords || []).join(", "),
    internalNotes: p.internalNotes || "",
  };
};

const AdminProductForm = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const cloneFromId = !isEdit ? searchParams.get("clone") || "" : "";
  const isClone = Boolean(cloneFromId);
  const sourceProductId = isEdit ? id : cloneFromId;

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState("basic");
  const [form, setForm] = useState(initialFormState);
  const [slugLocked, setSlugLocked] = useState(false);
  const [newImageUrl, setNewImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [aiDescOpen, setAiDescOpen] = useState(false);
  const [aiDescLoading, setAiDescLoading] = useState(false);
  const [aiDescData, setAiDescData] = useState(null);
  const [aiDescError, setAiDescError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sortOrderDirty, setSortOrderDirty] = useState(false);
  const [sortOrderCheck, setSortOrderCheck] = useState(null);
  const [checkingSortOrder, setCheckingSortOrder] = useState(false);
  const [nextAvailableSortOrder, setNextAvailableSortOrder] = useState(null);
  const hasSortOrderChecker = typeof adminApi?.checkWebsiteSortOrder === "function";

  const { data: catData } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => adminApi.getCategories(false),
  });

  const {
    data: existingData,
    isLoading: loadingExisting,
    isError: errorLoadingSource,
    error: sourceLoadError,
  } = useQuery({
    queryKey: ["admin-product", sourceProductId],
    queryFn: () => adminApi.getProduct(sourceProductId),
    enabled: Boolean(sourceProductId),
  });

  const allCategories = catData?.categories || [];
  const parentCategories = allCategories.filter((c) => c.level === 0);
  const selectedParentCat = parentCategories.find(
    (c) => (c.legacyId || c.slug) === form.type
  );

  useEffect(() => {
    setSortOrderDirty(false);
    setSortOrderCheck(null);
    if (!sourceProductId) {
      setForm(initialFormState);
      setSlugLocked(false);
      return;
    }
    const p = existingData?.product;
    if (!p) return;

    setSlugLocked(isEdit);
    setForm(buildFormStateFromProduct(p, { isClone }));
  }, [existingData, sourceProductId, isEdit, isClone]);

  // Suggest next available sort order automatically when creating or cloning a product
  useEffect(() => {
    if (isEdit || !hasSortOrderChecker || sortOrderDirty) return;
    if (nextAvailableSortOrder !== null) {
      setForm((prev) => {
        if (String(prev.websiteSortOrder ?? "").trim() !== "") return prev;
        return { ...prev, websiteSortOrder: String(nextAvailableSortOrder) };
      });
      return;
    }
    let cancelled = false;
    adminApi
      .checkWebsiteSortOrder({})
      .then((res) => {
        if (cancelled || res?.nextAvailable === undefined || res?.nextAvailable === null) return;
        setNextAvailableSortOrder(res.nextAvailable);
        setForm((prev) => {
          if (String(prev.websiteSortOrder ?? "").trim() !== "") return prev;
          return { ...prev, websiteSortOrder: String(res.nextAvailable) };
        });
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [isEdit, hasSortOrderChecker, sortOrderDirty, nextAvailableSortOrder, existingData]);

  // Check Website Sort Order uniqueness in real time while typing
  useEffect(() => {
    const trimmed = String(form.websiteSortOrder ?? "").trim();
    if (!trimmed) {
      setCheckingSortOrder(false);
      setSortOrderCheck(null);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed < 0) {
      setCheckingSortOrder(false);
      setSortOrderCheck({
        checkedValue: trimmed,
        available: false,
        conflict: null,
        nextAvailable: nextAvailableSortOrder,
        message: "Website sort order must be a whole number (0 or greater)",
      });
      return;
    }
    if (!hasSortOrderChecker) return;

    let cancelled = false;
    setCheckingSortOrder(true);
    const timer = setTimeout(async () => {
      try {
        const res = await adminApi.checkWebsiteSortOrder({
          value: trimmed,
          ...(isEdit ? { excludeId: id } : {}),
        });
        if (cancelled) return;
        if (res?.nextAvailable !== undefined && res?.nextAvailable !== null) {
          setNextAvailableSortOrder(res.nextAvailable);
        }
        const nextCheck = {
          checkedValue: trimmed,
          available: Boolean(res?.available),
          conflict: res?.conflict || null,
          nextAvailable: res?.nextAvailable ?? nextAvailableSortOrder,
          message: res?.message || "",
        };
        setSortOrderCheck(nextCheck);
        setFieldErrors((prev) => {
          if (nextCheck.available === false && nextCheck.message) {
            return { ...prev, websiteSortOrder: nextCheck.message };
          }
          if (prev.websiteSortOrder) {
            const cleaned = { ...prev };
            delete cleaned.websiteSortOrder;
            return cleaned;
          }
          return prev;
        });
      } catch {
        if (!cancelled) setSortOrderCheck(null);
      } finally {
        if (!cancelled) setCheckingSortOrder(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.websiteSortOrder, isEdit, id, hasSortOrderChecker, nextAvailableSortOrder]);

  // Auto-generate slug for new products unless manually edited
  useEffect(() => {
    if (!isEdit && !slugLocked) {
      const generated = slugifyLocal(`${form.name} ${form.sku}`);
      setForm((prev) => ({ ...prev, slug: generated }));
    }
  }, [form.name, form.sku, isEdit, slugLocked]);

  const mrpNum = Number(form.mrp);
  const sellNum = Number(form.sellingPrice);
  const computedDiscount =
    mrpNum > 0 && sellNum >= 0 && mrpNum > sellNum
      ? Math.round(((mrpNum - sellNum) / mrpNum) * 100)
      : 0;

  const autoCalculatedCoverage = calculateCoveragePerBox(form.dimensions);
  const hasAutoCoverage = Boolean(autoCalculatedCoverage);

  const updateDimensionField = (field, value) => {
    setForm((prev) => {
      const nextDims = {
        ...prev.dimensions,
        dimensionUnit: "mm",
        [field]: value,
      };
      if (["length", "width", "piecesPerBox", "coverageUnit"].includes(field)) {
        const computed = calculateCoveragePerBox(nextDims);
        if (computed) {
          nextDims.coveragePerBox = computed;
        } else if (field !== "coverageUnit") {
          nextDims.coveragePerBox = "";
        }
      }
      return { ...prev, dimensions: nextDims };
    });
  };

  const validateClient = () => {
    const errs = {};
    if (!form.name.trim()) errs.name = "Product name is required";
    if (!form.sku.trim()) errs.sku = "SKU is required";
    else if (!/^[A-Z0-9][A-Z0-9_-]{1,63}$/i.test(form.sku.trim())) {
      errs.sku = "SKU must be 2–64 alphanumeric/hyphen/underscore characters";
    }
    if (!form.material.trim() && !form.category.trim()) {
      errs.material = "Material is required";
    }
    if (form.sellingPrice === "" || Number.isNaN(Number(form.sellingPrice)) || Number(form.sellingPrice) < 0) {
      errs.sellingPrice = "Selling price must be 0 or greater";
    }
    if (form.mrp !== "" && (Number.isNaN(Number(form.mrp)) || Number(form.mrp) < 0)) {
      errs.mrp = "MRP must be 0 or greater";
    }
    if (
      form.mrp !== "" &&
      Number(form.mrp) > 0 &&
      Number(form.sellingPrice) > Number(form.mrp) &&
      !form.allowPriceAboveMrp
    ) {
      errs.sellingPrice = "Selling price cannot exceed MRP unless explicitly allowed";
    }
    if (form.stockQuantity === "" || Number.isNaN(Number(form.stockQuantity)) || Number(form.stockQuantity) < 0) {
      errs.stockQuantity = "Stock quantity must be 0 or greater";
    }
    const trimmedSort = String(form.websiteSortOrder ?? "").trim();
    if (trimmedSort !== "") {
      const sortNum = Number(trimmedSort);
      if (!Number.isInteger(sortNum) || sortNum < 0) {
        errs.websiteSortOrder = "Website sort order must be a whole number (0 or greater)";
      } else if (
        sortOrderCheck &&
        sortOrderCheck.checkedValue === trimmedSort &&
        sortOrderCheck.available === false &&
        sortOrderCheck.message
      ) {
        errs.websiteSortOrder = sortOrderCheck.message;
      }
    }
    setFieldErrors(errs);
    return errs;
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        websiteDisplayName: form.websiteDisplayName.trim() || form.name.trim(),
        sku: form.sku.trim().toUpperCase(),
        parentSku: form.parentSku.trim().toUpperCase(),
        slug: form.slug.trim(),
        category:
          form.category.trim() ||
          form.material.trim() ||
          selectedParentCat?.name ||
          "Flooring",
        categoryGroup: form.categoryGroup.trim() || selectedParentCat?.categoryGroup || "",
        type: form.type,
        brand: form.brand.trim(),
        manufacturer: form.manufacturer.trim(),
        collectionName: form.collectionName.trim(),
        countryOfOrigin: form.countryOfOrigin.trim(),
        barcode: form.barcode.trim(),
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        tags: form.tagsText.split(",").map((s) => s.trim()).filter(Boolean),
        useCases: form.useCasesText.split(",").map((s) => s.trim()).filter(Boolean),
        features: form.featuresText.split("\n").map((s) => s.trim()).filter(Boolean),
        benefits: form.benefitsText.split("\n").map((s) => s.trim()).filter(Boolean),
        space: form.space,
        shadeName: form.shadeName.trim(),
        shadeCode: form.shadeCode.trim(),
        colourFamily: form.colourFamily.trim(),
        colourDescription: form.colourDescription.trim(),

        mrp: form.mrp === "" ? Number(form.sellingPrice) : Number(form.mrp),
        sellingPrice: Number(form.sellingPrice),
        pricingUnit: form.pricingUnit,
        currency: form.currency,
        allowPriceAboveMrp: form.allowPriceAboveMrp,
        costPrice: form.costPrice === "" ? null : Number(form.costPrice),
        costPriceUnit: form.costPriceUnit,
        installationPrice: form.installationPrice === "" ? 0 : Number(form.installationPrice),
        installationPriceUnit: form.installationPriceUnit,
        removalPrice: form.removalPrice === "" ? 0 : Number(form.removalPrice),
        wastageDefaultPercent: Number(form.wastageDefaultPercent) || 0,
        wastageSpecialPercent: Number(form.wastageSpecialPercent) || 0,
        minOrderQty: Number(form.minOrderQty) || 1,
        minOrderUnit: form.minOrderUnit,
        vatTreatment: form.vatTreatment,
        priceIncludesVat: form.priceIncludesVat,

        status: form.status,
        isVisible: form.isVisible,
        isPopular: form.isPopular,
        isFeatured: form.isFeatured,
        isNewArrival: form.isNewArrival,
        isOnSale: form.isOnSale,
        badge: form.badge.trim(),
        ...(String(form.websiteSortOrder ?? "").trim() !== ""
          ? { websiteSortOrder: Number(form.websiteSortOrder) }
          : {}),

        stockQuantity: Number(form.stockQuantity) || 0,
        stockUnit: form.stockUnit,
        lowStockThreshold: Number(form.lowStockThreshold) || 0,
        availabilityStatus: form.availabilityStatus,
        madeToOrder: form.madeToOrder,
        procurementLeadTimeDays: Number(form.procurementLeadTimeDays) || 0,
        supplierName: form.supplierName.trim(),
        supplierCode: form.supplierCode.trim(),
        supplierProductRef: form.supplierProductRef.trim(),
        sampleAvailable: form.sampleAvailable,
        sampleSku: form.sampleSku.trim(),
        sampleStockQuantity: Number(form.sampleStockQuantity) || 0,

        material: form.material.trim(),
        finish: form.finish.trim(),
        pattern: form.pattern.trim(),
        warranty: form.warranty.trim(),
        durabilityScore: Math.min(10, Math.max(1, Number(form.durabilityScore) || 8)),
        maintenanceScore: Math.min(10, Math.max(1, Number(form.maintenanceScore) || 8)),
        trafficSuitability: form.trafficSuitability,
        installationOption: form.installationOption.trim(),
        waterResistance: form.waterResistance.trim(),
        indoorOutdoorUse: form.indoorOutdoorUse,
        compatibleLayingPatterns: form.compatibleLayingPatternsText
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean),

        dimensions: {
          ...form.dimensions,
          dimensionUnit: "mm",
          coveragePerBox: autoCalculatedCoverage || form.dimensions.coveragePerBox,
        },
        technicalSpecs: form.technicalSpecs,
        customSpecifications: form.customSpecifications.filter((c) => c.key?.trim()),
        variants: form.variants.map((v) => ({
          ...v,
          mrp: Number(v.mrp) || 0,
          sellingPrice: Number(v.sellingPrice) || 0,
          stockQuantity: Number(v.stockQuantity) || 0,
        })),
        images: form.images,
        swatchImageUrl: form.swatchImageUrl.trim(),
        installationImageUrl: form.installationImageUrl.trim(),
        datasheetUrl: form.datasheetUrl.trim(),
        installationGuideUrl: form.installationGuideUrl.trim(),
        seoTitle: form.seoTitle.trim(),
        seoDescription: form.seoDescription.trim(),
        seoKeywords: form.seoKeywordsText.split(",").map((s) => s.trim()).filter(Boolean),
        internalNotes: form.internalNotes.trim(),
        ...(isClone ? { clonedFromId: cloneFromId } : {}),
      };

      if (isEdit) {
        return adminApi.updateProduct(id, payload);
      }
      return adminApi.createProduct(payload);
    },
    onSuccess: async (res) => {
      await invalidateCatalogQueries(queryClient);
      toast({
        title: isEdit ? "Product Updated" : isClone ? "Cloned Product Created" : "Product Created",
        description: res?.message || "Changes saved to MongoDB.",
      });
      navigate("/admin/products");
    },
    onError: (err) => {
      const serverErrs = err?.data?.errors;
      if (Array.isArray(serverErrs)) {
        const mapped = {};
        serverErrs.forEach((e) => {
          mapped[e.field] = e.message;
        });
        setFieldErrors((prev) => ({ ...prev, ...mapped }));
        if (mapped.websiteSortOrder || mapped.sellingPrice || mapped.mrp) {
          setActiveTab("pricing");
        }
      }
      toast({
        title: "Validation / Save Error",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clientErrs = validateClient();
    if (Object.keys(clientErrs).length > 0) {
      if (clientErrs.websiteSortOrder && !clientErrs.name && !clientErrs.sku && !clientErrs.material) {
        setActiveTab("pricing");
      } else if (clientErrs.name || clientErrs.sku || clientErrs.material) {
        setActiveTab("basic");
      }
      toast({
        title: clientErrs.websiteSortOrder ? "Duplicate Website Sort Order" : "Please check highlighted fields",
        description: clientErrs.websiteSortOrder || "Some required fields or pricing values need attention.",
        variant: "destructive",
      });
      return;
    }

    const trimmedSort = String(form.websiteSortOrder ?? "").trim();
    if (
      trimmedSort !== "" &&
      hasSortOrderChecker &&
      (!sortOrderCheck || sortOrderCheck.checkedValue !== trimmedSort)
    ) {
      try {
        setCheckingSortOrder(true);
        const liveRes = await adminApi.checkWebsiteSortOrder({
          value: trimmedSort,
          ...(isEdit ? { excludeId: id } : {}),
        });
        if (liveRes?.nextAvailable !== undefined && liveRes?.nextAvailable !== null) {
          setNextAvailableSortOrder(liveRes.nextAvailable);
        }
        const checkedState = {
          checkedValue: trimmedSort,
          available: Boolean(liveRes?.available),
          conflict: liveRes?.conflict || null,
          nextAvailable: liveRes?.nextAvailable ?? nextAvailableSortOrder,
          message: liveRes?.message || "",
        };
        setSortOrderCheck(checkedState);
        if (checkedState.available === false && checkedState.message) {
          setFieldErrors((prev) => ({ ...prev, websiteSortOrder: checkedState.message }));
          setActiveTab("pricing");
          toast({
            title: "Duplicate Website Sort Order",
            description: checkedState.message,
            variant: "destructive",
          });
          return;
        }
      } catch {
        // Fall through to server-side validation if pre-check fails transiently
      } finally {
        setCheckingSortOrder(false);
      }
    }

    saveMutation.mutate();
  };

  const handleAddImageUrl = () => {
    const clean = newImageUrl.trim();
    if (!clean) return;
    setForm((prev) => ({
      ...prev,
      images: [
        ...prev.images,
        {
          url: clean,
          alt: prev.name || "Product image",
          isPrimary: prev.images.length === 0,
          sortOrder: prev.images.length,
          kind: "gallery",
        },
      ],
    }));
    setNewImageUrl("");
  };

  const handleUploadImageFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await adminApi.uploadImage(file);
      if (res?.url) {
        setForm((prev) => ({
          ...prev,
          images: [
            ...prev.images,
            {
              url: res.url,
              alt: prev.name || "Product image",
              isPrimary: prev.images.length === 0,
              sortOrder: prev.images.length,
              kind: "gallery",
            },
          ],
        }));
        toast({ title: "Image uploaded", description: `Saved via ${res.provider}` });
      }
    } catch (err) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const setPrimaryImage = (idx) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.map((img, i) => ({ ...img, isPrimary: i === idx })),
    }));
  };

  const moveImage = (idx, dir) => {
    setForm((prev) => {
      const next = [...prev.images];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, images: next.map((img, i) => ({ ...img, sortOrder: i })) };
    });
  };

  const removeImage = (idx) => {
    setForm((prev) => {
      const next = prev.images.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some((i) => i.isPrimary)) {
        next[0].isPrimary = true;
      }
      return { ...prev, images: next };
    });
  };

  const addCustomSpec = (presetKey = "") => {
    setForm((prev) => ({
      ...prev,
      customSpecifications: [
        ...prev.customSpecifications,
        { key: presetKey, value: "", group: "General" },
      ],
    }));
  };

  const addVariant = () => {
    setForm((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        {
          sku: prev.sku ? `${prev.sku}-V${prev.variants.length + 1}` : "",
          name: "",
          shadeName: "",
          size: "",
          thickness: "",
          finish: "",
          packSize: "",
          mrp: prev.mrp || 0,
          sellingPrice: prev.sellingPrice || 0,
          stockQuantity: 0,
          stockUnit: prev.stockUnit || "sqft",
          availabilityStatus: "In Stock",
          isActive: true,
        },
      ],
    }));
  };

  const suggestedSpecFields = selectedParentCat?.defaultSpecFields || [];

  const hasRequiredAiFields = Boolean(form.name.trim() && (form.material.trim() || form.category.trim()));

  const notifyMissingAiFields = () => {
    toast({
      title: "Enter Product Name & Material first",
      description: "AI generation uses your entered Product Name, Material, and specifications.",
      variant: "destructive",
    });
  };

  const buildAiProductContext = () => ({
    name: form.name.trim(),
    category: form.category.trim() || form.material.trim() || selectedParentCat?.name || "",
    type: form.type,
    brand: form.brand.trim(),
    collectionName: form.collectionName.trim(),
    material: form.material.trim(),
    colourFamily: form.colourFamily.trim(),
    shadeName: form.shadeName.trim(),
    colourDescription: form.colourDescription.trim(),
    finish: form.finish.trim(),
    pattern: form.pattern.trim(),
    installationOption: form.installationOption.trim(),
    waterResistance: form.waterResistance.trim(),
    indoorOutdoorUse: form.indoorOutdoorUse,
    trafficSuitability: form.trafficSuitability,
    warranty: form.warranty.trim(),
    countryOfOrigin: form.countryOfOrigin.trim(),
    space: form.space,
    useCases: form.useCasesText.split(",").map((s) => s.trim()).filter(Boolean),
    tags: form.tagsText.split(",").map((s) => s.trim()).filter(Boolean),
    dimensions: {
      ...form.dimensions,
      dimensionUnit: "mm",
      coveragePerBox: autoCalculatedCoverage || form.dimensions.coveragePerBox,
    },
    technicalSpecs: form.technicalSpecs,
    customSpecifications: form.customSpecifications.filter((c) => c.key?.trim()),
  });

  const handleGenerateAiDescriptions = async () => {
    if (!hasRequiredAiFields) {
      notifyMissingAiFields();
      return;
    }
    setAiDescError("");
    setAiDescOpen(true);
    setAiDescLoading(true);
    try {
      const res = await adminApi.aiGenerateDescription(buildAiProductContext());
      setAiDescData(res?.generated || null);
    } catch (err) {
      const msg = err?.message || "Failed to generate product description with AI.";
      setAiDescError(msg);
      toast({
        title: "AI Description Error",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setAiDescLoading(false);
    }
  };

  const handleApplyAiDescriptions = (patch, { alsoSyncTags } = {}) => {
    setForm((prev) => {
      const next = { ...prev };
      if (patch.shortDescription !== undefined) next.shortDescription = patch.shortDescription;
      if (patch.description !== undefined) next.description = patch.description;
      if (patch.keyFeatures !== undefined) next.featuresText = patch.keyFeatures;
      if (patch.benefits !== undefined) next.benefitsText = patch.benefits;
      if (patch.recommendedApplications !== undefined) {
        next.useCasesText = patch.recommendedApplications;
      }
      if (patch.seoTitle !== undefined) next.seoTitle = patch.seoTitle;
      if (patch.seoDescription !== undefined) next.seoDescription = patch.seoDescription;
      if (patch.seoKeywords !== undefined) {
        next.seoKeywordsText = patch.seoKeywords;
        if (alsoSyncTags && patch.seoKeywords.trim()) {
          const existingTags = prev.tagsText
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          const incomingTags = patch.seoKeywords
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          next.tagsText = Array.from(new Set([...existingTags, ...incomingTags])).join(", ");
        }
      }
      return next;
    });

    toast({
      title: "AI Content Applied",
      description: "Review your form anytime and click Save Changes / Create Product to store in MongoDB.",
    });
  };

  const handleApplyAiImages = ({ images, replaceExisting, swatchUrl }) => {
    setForm((prev) => {
      const base = replaceExisting ? [] : prev.images.map((img) => ({ ...img }));
      const hasPrimaryIncoming = images.some((i) => i.isPrimary);
      const cleanedBase = hasPrimaryIncoming
        ? base.map((img) => ({ ...img, isPrimary: false }))
        : base;

      const combined = [...cleanedBase, ...images].map((img, idx) => ({
        ...img,
        sortOrder: idx,
      }));
      if (combined.length > 0 && !combined.some((i) => i.isPrimary)) {
        combined[0].isPrimary = true;
      }

      return {
        ...prev,
        images: combined,
        ...(swatchUrl ? { swatchImageUrl: swatchUrl } : {}),
      };
    });

    toast({
      title: "AI Images Added to Gallery",
      description: "Selected images are staged in your gallery. Click Save Changes / Create Product to persist.",
    });
  };

  if ((isEdit || isClone) && loadingExisting) {
    return (
      <div className="bg-card border border-border rounded-2xl p-8 space-y-4">
        <div className="h-8 w-64 bg-muted rounded animate-pulse" />
        <div className="h-64 bg-muted rounded-xl animate-pulse" />
      </div>
    );
  }

  if ((isEdit || isClone) && errorLoadingSource) {
    return (
      <div className="bg-card border border-destructive/30 rounded-2xl p-8 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
        <h2 className="text-base font-bold text-foreground">
          {isClone ? "Source product for cloning could not be loaded" : "Product could not be loaded"}
        </h2>
        <p className="text-xs text-muted-foreground">
          {sourceLoadError?.message || "The requested product does not exist or could not be fetched."}
        </p>
        <Link
          to="/admin/products"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Products
        </Link>
      </div>
    );
  }

  const sourceProduct = existingData?.product;

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-12">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-luxury">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/products"
            className="w-9 h-9 rounded-xl border border-border flex items-center justify-center hover:bg-muted"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-base font-bold text-foreground">
              {isEdit
                ? `Edit: ${form.name || id}`
                : isClone
                  ? `Clone Product: ${form.name || sourceProduct?.name || cloneFromId}`
                  : "Create New Flooring Product"}
            </h2>
            <p className="text-xs text-muted-foreground">
              SKU: <span className="font-mono">{form.sku || "NEW"}</span> · Status: {form.status}
              {isClone ? " · New Cloned Draft" : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen((prev) => !prev)}
            aria-expanded={previewOpen}
            aria-pressed={previewOpen}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-semibold transition-colors ${previewOpen
                ? "border-accent bg-accent/10 text-accent"
                : "border-border bg-background text-foreground hover:bg-muted"
              }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {previewOpen ? "Hide Preview" : "Preview"}
          </button>
          <Link
            to="/admin/products"
            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl gradient-accent text-accent-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saveMutation.isPending ? "Saving..." : isEdit ? "Save Changes" : "Create Product"}
          </button>
        </div>
      </div>

      {/* Clone Mode Indicator Banner */}
      {isClone && (
        <div className="bg-accent/10 border border-accent/30 rounded-2xl p-4 flex items-start gap-3">
          <Copy className="w-5 h-5 text-accent shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-foreground">
              Clone Mode — You are creating a new product based on an existing product
              {sourceProduct ? `: ${sourceProduct.name} (${sourceProduct.sku})` : "."}
            </p>
            <p className="text-muted-foreground">
              A new unique SKU has been pre-filled, stock quantity has been reset to 0, ratings and reviews were not copied, and status is set to{" "}
              <strong className="text-foreground">Draft</strong> (hidden from the storefront) until you publish it. Edit any field below and click{" "}
              <strong className="text-foreground">Create Product</strong> to save.
            </p>
          </div>
        </div>
      )}

      {/* Validation Summary Banner */}
      {Object.keys(fieldErrors).length > 0 && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-2xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
          <div className="text-xs text-destructive space-y-1">
            <p className="font-bold">Please fix the following errors:</p>
            <ul className="list-disc list-inside">
              {Object.entries(fieldErrors).map(([k, msg]) => (
                <li key={k}>
                  <strong>{k}:</strong> {msg}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className={previewOpen ? "grid grid-cols-1 xl:grid-cols-12 gap-6 items-start" : ""}>
        <div className={previewOpen ? "xl:col-span-7 min-w-0 space-y-6" : "space-y-6"}>
          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-1.5 pb-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all ${activeTab === t.id
                    ? "bg-foreground text-background shadow-sm"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground"
                  }`}
              >
                <t.icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: BASIC INFO */}
          {activeTab === "basic" && (
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-luxury space-y-5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="font-semibold block mb-1">Product Name *</label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Calacatta Gold Marble Tile"
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-background ${fieldErrors.name ? "border-destructive" : "border-border"
                      }`}
                  />
                  {fieldErrors.name && <p className="text-destructive mt-1">{fieldErrors.name}</p>}
                </div>
                <div>
                  <label className="font-semibold block mb-1">SKU Code *</label>
                  <input
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                    placeholder="e.g. FF-TILE-001"
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-background font-mono ${fieldErrors.sku ? "border-destructive" : "border-border"
                      }`}
                  />
                  {fieldErrors.sku && <p className="text-destructive mt-1">{fieldErrors.sku}</p>}
                </div>

                <div>
                  <label htmlFor="basic-material" className="font-semibold block mb-1">
                    Material
                  </label>
                  <ScrollableDropdown
                    id="basic-material"
                    value={form.material}
                    options={MATERIAL_OPTIONS}
                    placeholder="Select material..."
                    hasError={Boolean(fieldErrors.material)}
                    onChange={(val) => {
                      setForm({ ...form, material: val });
                      setFieldErrors((prev) => {
                        if (!prev.material) return prev;
                        const cleaned = { ...prev };
                        delete cleaned.material;
                        return cleaned;
                      });
                    }}
                  />
                  {fieldErrors.material && <p className="text-destructive mt-1">{fieldErrors.material}</p>}
                </div>

                <div>
                  <label htmlFor="basic-pattern" className="font-semibold block mb-1">
                    Pattern
                  </label>
                  <ScrollableDropdown
                    id="basic-pattern"
                    value={form.pattern}
                    options={PATTERN_OPTIONS}
                    placeholder="Select pattern..."
                    onChange={(val) => setForm({ ...form, pattern: val })}
                  />
                </div>

                <div>
                  <label htmlFor="basic-flooring-group" className="font-semibold block mb-1">
                    Flooring Group (Type)
                  </label>
                  <ScrollableDropdown
                    id="basic-flooring-group"
                    value={form.type}
                    options={parentCategories.map((p) => ({
                      value: p.legacyId || p.slug,
                      label: p.name,
                    }))}
                    allowClear={false}
                    placeholder="Select group..."
                    onChange={(val) => setForm({ ...form, type: val })}
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Brand</label>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Slug</label>
                  <input
                    value={form.slug}
                    onChange={(e) => {
                      setSlugLocked(true);
                      setForm({ ...form, slug: e.target.value });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">Parent / Collection SKU</label>
                  <input
                    value={form.parentSku}
                    onChange={(e) => setForm({ ...form, parentSku: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background font-mono"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="font-semibold block mb-1">Website Display Name</label>
                  <input
                    value={form.websiteDisplayName}
                    onChange={(e) => setForm({ ...form, websiteDisplayName: e.target.value })}
                    placeholder="Defaults to Product Name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="font-semibold block mb-1">Shade Name</label>
                  <input
                    value={form.shadeName}
                    onChange={(e) => setForm({ ...form, shadeName: e.target.value })}
                    placeholder="e.g. Natural Oak"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Shade Code</label>
                  <input
                    value={form.shadeCode}
                    onChange={(e) => setForm({ ...form, shadeCode: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Manufacturer</label>
                  <input
                    value={form.manufacturer}
                    onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Country of Origin</label>
                  <input
                    value={form.countryOfOrigin}
                    onChange={(e) => setForm({ ...form, countryOfOrigin: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                <div>
                  <h3 className="text-xs font-bold text-foreground">Descriptions & Key Highlights</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Write manually or click Generate with AI to draft descriptions, features, and SEO copy.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={aiDescLoading}
                  onClick={handleGenerateAiDescriptions}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl gradient-accent text-accent-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiDescLoading ? "Generating..." : "Generate with AI ✨"}
                </button>
              </div>

              <div>
                <label className="font-semibold block mb-1">Short Description</label>
                <input
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Full Product Description</label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold block mb-1">Tags (comma separated)</label>
                  <input
                    value={form.tagsText}
                    onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                    placeholder="waterproof, villa, click-lock"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Use Cases / Recommended Applications (comma separated)</label>
                  <input
                    value={form.useCasesText}
                    onChange={(e) => setForm({ ...form, useCasesText: e.target.value })}
                    placeholder="Living Rooms, Kitchens, Hotel Lobbies"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold block mb-1">Key Features (one bullet per line)</label>
                  <textarea
                    rows={3}
                    value={form.featuresText}
                    onChange={(e) => setForm({ ...form, featuresText: e.target.value })}
                    placeholder="Rigid SPC waterproof core&#10;Click-lock floating installation"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Product Benefits (one bullet per line)</label>
                  <textarea
                    rows={3}
                    value={form.benefitsText}
                    onChange={(e) => setForm({ ...form, benefitsText: e.target.value })}
                    placeholder="Low everyday maintenance&#10;Consistent natural wood-grain appearance"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-2">Suitable Spaces</label>
                <div className="flex flex-wrap gap-2">
                  {SPACE_OPTIONS.map((sp) => {
                    const checked = form.space.includes(sp);
                    return (
                      <button
                        key={sp}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            space: checked ? prev.space.filter((s) => s !== sp) : [...prev.space, sp],
                          }))
                        }
                        className={`px-3 py-1.5 rounded-xl border capitalize font-medium ${checked
                            ? "bg-foreground text-background border-foreground"
                            : "bg-background border-border text-muted-foreground"
                          }`}
                      >
                        {sp}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRICING & FLAGS */}
          {activeTab === "pricing" && (
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-luxury space-y-6 text-xs">
              <div>
                <h3 className="text-sm font-bold text-foreground mb-3">Pricing & Units</h3>
                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 ${previewOpen ? "lg:grid-cols-3" : "lg:grid-cols-5"
                    } gap-4 items-start`}
                >
                  <div>
                    <label className="font-semibold block mb-1.5">MRP</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.mrp}
                      onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                      placeholder="List price"
                      className="w-full h-[42px] px-3 rounded-xl border border-border bg-background"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1.5">Selling Price *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.sellingPrice}
                      onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                      className={`w-full h-[42px] px-3 rounded-xl border bg-background font-bold ${fieldErrors.sellingPrice ? "border-destructive" : "border-border"
                        }`}
                    />
                    {fieldErrors.sellingPrice && (
                      <p className="text-destructive mt-1">{fieldErrors.sellingPrice}</p>
                    )}
                  </div>
                  <div>
                    <label className="font-semibold block mb-1.5">Discount</label>
                    <div className="h-[42px] px-3 rounded-xl border border-border bg-muted font-bold text-accent flex items-center">
                      {computedDiscount}% OFF
                    </div>
                  </div>
                  <div>
                    <label htmlFor="pricing-unit" className="font-semibold block mb-1.5">
                      Pricing Unit
                    </label>
                    <ScrollableDropdown
                      id="pricing-unit"
                      value={form.pricingUnit}
                      options={PRICING_UNITS.map((u) => ({ value: u, label: `per ${u}` }))}
                      allowClear={false}
                      triggerClassName="h-[42px] px-3 py-0"
                      onChange={(val) => setForm({ ...form, pricingUnit: val })}
                    />
                  </div>
                  <div>
                    <label htmlFor="pricing-currency" className="font-semibold block mb-1.5">
                      Currency
                    </label>
                    <ScrollableDropdown
                      id="pricing-currency"
                      value={form.currency}
                      options={CURRENCIES}
                      allowClear={false}
                      triggerClassName="h-[42px] px-3 py-0"
                      onChange={(val) => setForm({ ...form, currency: val })}
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 mt-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.allowPriceAboveMrp}
                    onChange={(e) => setForm({ ...form, allowPriceAboveMrp: e.target.checked })}
                    className="accent-burnt-orange"
                  />
                  <span className="text-muted-foreground">Allow selling price above MRP</span>
                </label>
              </div>

              <div
                className={`grid grid-cols-1 sm:grid-cols-2 ${previewOpen ? "lg:grid-cols-2" : "lg:grid-cols-4"
                  } gap-4 items-end pt-4 border-t border-border`}
              >
                <div>
                  <label className="font-semibold block mb-1.5">Purchase Cost Price (Admin only)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                    className="w-full h-[42px] px-3 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1.5">Installation Price (sqm)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.installationPrice}
                    onChange={(e) => setForm({ ...form, installationPrice: e.target.value })}
                    className="w-full h-[42px] px-3 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1.5">Default Wastage %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.wastageDefaultPercent}
                    onChange={(e) => setForm({ ...form, wastageDefaultPercent: e.target.value })}
                    className="w-full h-[42px] px-3 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1.5">Special Pattern Wastage %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.wastageSpecialPercent}
                    onChange={(e) => setForm({ ...form, wastageSpecialPercent: e.target.value })}
                    className="w-full h-[42px] px-3 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              {/* Status & Flags */}
              <div className="pt-4 border-t border-border space-y-4">
                <h3 className="text-sm font-bold text-foreground">Status, Visibility & Merchandising Flags</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="product-status" className="font-semibold block mb-1">
                      Product Status
                    </label>
                    <ScrollableDropdown
                      id="product-status"
                      value={form.status}
                      options={STATUSES}
                      allowClear={false}
                      onChange={(val) => setForm({ ...form, status: val })}
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Badge Text</label>
                    <input
                      value={form.badge}
                      onChange={(e) => setForm({ ...form, badge: e.target.value })}
                      placeholder="e.g. Bestseller, Trending, Luxury"
                      className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="website-sort-order" className="font-semibold block mb-1">
                      Website Sort Order
                    </label>
                    <input
                      id="website-sort-order"
                      type="number"
                      min="0"
                      step="1"
                      value={form.websiteSortOrder}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setSortOrderDirty(true);
                        setForm({ ...form, websiteSortOrder: nextVal });
                        setFieldErrors((prev) => {
                          if (!prev.websiteSortOrder) return prev;
                          const cleaned = { ...prev };
                          delete cleaned.websiteSortOrder;
                          return cleaned;
                        });
                      }}
                      placeholder="Auto (next available)"
                      className={`w-full px-3 py-2.5 rounded-xl border bg-background ${fieldErrors.websiteSortOrder ||
                          (sortOrderCheck?.checkedValue === String(form.websiteSortOrder ?? "").trim() &&
                            sortOrderCheck?.available === false)
                          ? "border-destructive focus:outline-none focus:ring-2 focus:ring-destructive/20"
                          : "border-border"
                        }`}
                    />
                    {(() => {
                      const trimmedSort = String(form.websiteSortOrder ?? "").trim();
                      const matchingCheck =
                        sortOrderCheck && sortOrderCheck.checkedValue === trimmedSort ? sortOrderCheck : null;
                      const conflictMsg =
                        fieldErrors.websiteSortOrder ||
                        (matchingCheck?.available === false ? matchingCheck.message : "");
                      const suggestedNext = matchingCheck?.nextAvailable ?? nextAvailableSortOrder;

                      if (conflictMsg) {
                        return (
                          <div className="mt-1.5 text-destructive text-[11px] leading-snug space-y-1">
                            <p role="alert" className="font-medium break-words">
                              {conflictMsg}
                            </p>
                            {suggestedNext !== null && suggestedNext !== undefined && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSortOrderDirty(true);
                                  setForm((prev) => ({ ...prev, websiteSortOrder: String(suggestedNext) }));
                                  setFieldErrors((prev) => {
                                    const cleaned = { ...prev };
                                    delete cleaned.websiteSortOrder;
                                    return cleaned;
                                  });
                                }}
                                className="text-accent hover:underline font-semibold"
                              >
                                Use next available ({suggestedNext})
                              </button>
                            )}
                          </div>
                        );
                      }

                      if (checkingSortOrder && trimmedSort) {
                        return (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Checking availability...
                          </p>
                        );
                      }

                      if (matchingCheck?.available && trimmedSort) {
                        return (
                          <p className="mt-1 text-[11px] text-emerald-600 font-medium">
                            Sort order {trimmedSort} is available
                          </p>
                        );
                      }

                      if (!isEdit && nextAvailableSortOrder !== null) {
                        return (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Next available sort order: {nextAvailableSortOrder}
                          </p>
                        );
                      }

                      return null;
                    })()}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {[
                    { key: "isVisible", label: "Visible on Website" },
                    { key: "isPopular", label: "Popular Product" },
                    { key: "isFeatured", label: "Featured Product" },
                    { key: "isNewArrival", label: "New Arrival" },
                    { key: "isOnSale", label: "On Sale" },
                  ].map((flag) => (
                    <label
                      key={flag.key}
                      className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-background cursor-pointer hover:border-accent/40"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(form[flag.key])}
                        onChange={(e) => setForm({ ...form, [flag.key]: e.target.checked })}
                        className="accent-burnt-orange"
                      />
                      <span className="font-semibold">{flag.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: INVENTORY */}
          {activeTab === "inventory" && (
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-luxury space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="availability-status" className="font-semibold block mb-1">
                    Availability Status
                  </label>
                  <ScrollableDropdown
                    id="availability-status"
                    value={form.availabilityStatus}
                    options={AVAILABILITY_STATUSES}
                    allowClear={false}
                    onChange={(val) => setForm({ ...form, availabilityStatus: val })}
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Stock Quantity *</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stockQuantity}
                    onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                    className={`w-full px-3 py-2.5 rounded-xl border bg-background ${fieldErrors.stockQuantity ? "border-destructive" : "border-border"
                      }`}
                  />
                </div>
                <div>
                  <label htmlFor="stock-unit" className="font-semibold block mb-1">
                    Stock Unit
                  </label>
                  <ScrollableDropdown
                    id="stock-unit"
                    value={form.stockUnit}
                    options={PRICING_UNITS}
                    allowClear={false}
                    onChange={(val) => setForm({ ...form, stockUnit: val })}
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Low Stock Threshold</label>
                  <input
                    type="number"
                    min="0"
                    value={form.lowStockThreshold}
                    onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-border">
                <div>
                  <label className="font-semibold block mb-1">Supplier Name (Admin only)</label>
                  <input
                    value={form.supplierName}
                    onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Supplier Code</label>
                  <input
                    value={form.supplierCode}
                    onChange={(e) => setForm({ ...form, supplierCode: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Procurement Lead Time (Days)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.procurementLeadTimeDays}
                    onChange={(e) => setForm({ ...form, procurementLeadTimeDays: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-border">
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-background cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.sampleAvailable}
                    onChange={(e) => setForm({ ...form, sampleAvailable: e.target.checked })}
                    className="accent-burnt-orange"
                  />
                  <span className="font-semibold">Physical Sample Available</span>
                </label>
                <div>
                  <label className="font-semibold block mb-1">Sample SKU</label>
                  <input
                    value={form.sampleSku}
                    onChange={(e) => setForm({ ...form, sampleSku: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Sample Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    value={form.sampleStockQuantity}
                    onChange={(e) => setForm({ ...form, sampleStockQuantity: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SPECIFICATIONS & DIMENSIONS */}
          {activeTab === "specs" && (
            <div className="space-y-6 text-xs">
              <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-luxury space-y-4">
                <h3 className="text-sm font-bold text-foreground">Core Flooring Specifications</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="font-semibold block mb-1">Material</label>
                    <ScrollableDropdown
                      value={form.material}
                      options={MATERIAL_OPTIONS}
                      placeholder="Select material..."
                      triggerClassName="px-3 py-2"
                      onChange={(val) => setForm({ ...form, material: val })}
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Surface Finish</label>
                    <input
                      value={form.finish}
                      onChange={(e) => setForm({ ...form, finish: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Pattern</label>
                    <ScrollableDropdown
                      value={form.pattern}
                      options={PATTERN_OPTIONS}
                      placeholder="Select pattern..."
                      triggerClassName="px-3 py-2"
                      onChange={(val) => setForm({ ...form, pattern: val })}
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Warranty Period (Year)</label>
                    <input
                      value={form.warranty}
                      onChange={(e) => setForm({ ...form, warranty: e.target.value })}
                      placeholder="e.g. 20 Years"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Installation Method</label>
                    <input
                      value={form.installationOption}
                      onChange={(e) => setForm({ ...form, installationOption: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Water Resistance</label>
                    <input
                      value={form.waterResistance}
                      onChange={(e) => setForm({ ...form, waterResistance: e.target.value })}
                      placeholder="Waterproof / Water-resistant"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                  <div>
                    <label htmlFor="traffic-suitability" className="font-semibold block mb-1">
                      Traffic Suitability
                    </label>
                    <ScrollableDropdown
                      id="traffic-suitability"
                      value={form.trafficSuitability}
                      options={["Low", "Medium", "High", "Very High"]}
                      allowClear={false}
                      triggerClassName="px-3 py-2"
                      onChange={(val) => setForm({ ...form, trafficSuitability: val })}
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Indoor / Outdoor Use</label>
                    <input
                      value={form.indoorOutdoorUse}
                      onChange={(e) => setForm({ ...form, indoorOutdoorUse: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-border">
                  <div>
                    <label htmlFor="product-form-select" className="font-semibold block mb-1">
                      Product Form
                    </label>
                    <ScrollableDropdown
                      id="product-form-select"
                      value={form.dimensions.productForm}
                      options={PRODUCT_FORMS}
                      placeholder="Select form..."
                      triggerClassName="px-3 py-2"
                      onChange={(val) => updateDimensionField("productForm", val)}
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Length</label>
                    <MmInput
                      value={form.dimensions.length}
                      onChange={(val) => updateDimensionField("length", val)}
                      placeholder="e.g. 1220"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Width</label>
                    <MmInput
                      value={form.dimensions.width}
                      onChange={(val) => updateDimensionField("width", val)}
                      placeholder="e.g. 180"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Thickness / Height</label>
                    <MmInput
                      value={form.dimensions.thickness}
                      onChange={(val) => updateDimensionField("thickness", val)}
                      placeholder="e.g. 5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Number of Tiles / Pieces per Box</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={form.dimensions.piecesPerBox}
                      onChange={(e) => updateDimensionField("piecesPerBox", e.target.value)}
                      placeholder="e.g. 10"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                  <div>
                    <label htmlFor="coverage-unit-select" className="font-semibold block mb-1">
                      Coverage Unit
                    </label>
                    <ScrollableDropdown
                      id="coverage-unit-select"
                      value={form.dimensions.coverageUnit || "sqm"}
                      options={["sqm", "sqft"]}
                      allowClear={false}
                      triggerClassName="px-3 py-2"
                      onChange={(val) => updateDimensionField("coverageUnit", val)}
                    />
                  </div>
                  <div className="col-span-2">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="font-semibold">
                        Coverage per Box
                      </label>
                      <span className="text-[11px] font-medium text-primary">
                        {hasAutoCoverage ? "Auto-calculated" : "Auto: Length × Width × Tiles/Box"}
                      </span>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        value={hasAutoCoverage ? autoCalculatedCoverage : form.dimensions.coveragePerBox}
                        readOnly={hasAutoCoverage}
                        onChange={(e) => {
                          if (!hasAutoCoverage) {
                            updateDimensionField("coveragePerBox", e.target.value);
                          }
                        }}
                        placeholder="Auto-calculated from L × W × Tiles per Box"
                        className={`w-full pl-3 pr-14 py-2 rounded-xl border border-border ${hasAutoCoverage ? "bg-muted/50 text-foreground cursor-not-allowed" : "bg-background"
                          }`}
                      />
                      <span className="pointer-events-none absolute right-3 text-xs font-semibold text-muted-foreground">
                        {form.dimensions.coverageUnit || "sqm"}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {hasAutoCoverage
                        ? `${form.dimensions.length} mm × ${form.dimensions.width} mm × ${form.dimensions.piecesPerBox} pcs = ${autoCalculatedCoverage} ${form.dimensions.coverageUnit || "sqm"}`
                        : "Enter Length (mm), Width (mm), and Tiles/Pieces per Box to auto-generate coverage."}
                    </p>
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Wear Layer Thickness (mm)</label>
                    <MmInput
                      value={form.technicalSpecs.wearLayerThickness}
                      onChange={(val) =>
                        setForm({
                          ...form,
                          technicalSpecs: {
                            ...form.technicalSpecs,
                            wearLayerThickness: val,
                          },
                        })
                      }
                      placeholder="e.g. 0.5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Slip Resistance Rating</label>
                    <input
                      value={form.technicalSpecs.slipResistance}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          technicalSpecs: { ...form.technicalSpecs, slipResistance: e.target.value },
                        })
                      }
                      placeholder="e.g. R10 / R11"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold block mb-1">Technical Specification Notes</label>
                  <textarea
                    rows={2}
                    value={form.technicalSpecs.technicalNotes}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        technicalSpecs: { ...form.technicalSpecs, technicalNotes: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              {/* Dynamic Custom Specifications Editor */}
              <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-luxury space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">Dynamic Specifications Editor</h3>
                    <p className="text-xs text-muted-foreground">
                      Add any category-specific attributes (e.g., Pile Height, Mix Ratio, Vein Grade).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addCustomSpec("")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-foreground text-background text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Specification
                  </button>
                </div>

                {suggestedSpecFields.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-muted-foreground mr-1">Quick add for {form.type}:</span>
                    {suggestedSpecFields.map((sf) => (
                      <button
                        key={sf}
                        type="button"
                        onClick={() => addCustomSpec(sf)}
                        className="px-2.5 py-1 rounded-lg bg-muted hover:bg-accent/15 hover:text-accent text-[11px] font-medium transition-colors"
                      >
                        + {sf}
                      </button>
                    ))}
                  </div>
                )}

                {form.customSpecifications.length === 0 ? (
                  <p className="text-muted-foreground py-4 text-center border border-dashed border-border rounded-xl">
                    No custom specifications added yet. Click &ldquo;Add Specification&rdquo; above.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {form.customSpecifications.map((spec, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          value={spec.key}
                          onChange={(e) => {
                            const next = [...form.customSpecifications];
                            next[idx] = { ...next[idx], key: e.target.value };
                            setForm({ ...form, customSpecifications: next });
                          }}
                          placeholder="Specification Name (e.g. Core Density)"
                          className="sm:col-span-4 px-3 py-2 rounded-xl border border-border bg-background"
                        />
                        <input
                          value={spec.value}
                          onChange={(e) => {
                            const next = [...form.customSpecifications];
                            next[idx] = { ...next[idx], value: e.target.value };
                            setForm({ ...form, customSpecifications: next });
                          }}
                          placeholder="Value (e.g. 2000 kg/m³)"
                          className="sm:col-span-5 px-3 py-2 rounded-xl border border-border bg-background"
                        />
                        <input
                          value={spec.group || ""}
                          onChange={(e) => {
                            const next = [...form.customSpecifications];
                            next[idx] = { ...next[idx], group: e.target.value };
                            setForm({ ...form, customSpecifications: next });
                          }}
                          placeholder="Group"
                          className="sm:col-span-2 px-3 py-2 rounded-xl border border-border bg-background"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              customSpecifications: form.customSpecifications.filter((_, i) => i !== idx),
                            })
                          }
                          className="sm:col-span-1 p-2 rounded-xl text-destructive hover:bg-destructive/10 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: VARIANTS */}
          {activeTab === "variants" && (
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-luxury space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-foreground">Product Variants ({form.variants.length})</h3>
                  <p className="text-xs text-muted-foreground">
                    Optional sub-variants for different sizes, thicknesses, shades, or pack sizes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addVariant}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-foreground text-background text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Variant
                </button>
              </div>

              {form.variants.length === 0 ? (
                <p className="text-center text-muted-foreground py-8 border border-dashed border-border rounded-xl">
                  No variants defined. Add variants if this SKU has multiple selectable configurations.
                </p>
              ) : (
                <div className="space-y-4">
                  {form.variants.map((v, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-border bg-background space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-foreground">Variant #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setForm({ ...form, variants: form.variants.filter((_, i) => i !== idx) })
                          }
                          className="text-destructive hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <input
                          value={v.sku}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[idx] = { ...next[idx], sku: e.target.value.toUpperCase() };
                            setForm({ ...form, variants: next });
                          }}
                          placeholder="Variant SKU"
                          className="px-3 py-2 rounded-xl border border-border bg-card font-mono"
                        />
                        <input
                          value={v.name}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setForm({ ...form, variants: next });
                          }}
                          placeholder="Variant Name"
                          className="px-3 py-2 rounded-xl border border-border bg-card"
                        />
                        <input
                          value={v.shadeName}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[idx] = { ...next[idx], shadeName: e.target.value };
                            setForm({ ...form, variants: next });
                          }}
                          placeholder="Shade / Tone"
                          className="px-3 py-2 rounded-xl border border-border bg-card"
                        />
                        <input
                          value={v.size}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[idx] = { ...next[idx], size: e.target.value };
                            setForm({ ...form, variants: next });
                          }}
                          placeholder="Size (e.g. 60x120 cm)"
                          className="px-3 py-2 rounded-xl border border-border bg-card"
                        />
                        <input
                          value={v.thickness}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[idx] = { ...next[idx], thickness: e.target.value };
                            setForm({ ...form, variants: next });
                          }}
                          placeholder="Thickness (e.g. 5mm)"
                          className="px-3 py-2 rounded-xl border border-border bg-card"
                        />
                        <input
                          type="number"
                          min="0"
                          value={v.sellingPrice}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[idx] = { ...next[idx], sellingPrice: e.target.value };
                            setForm({ ...form, variants: next });
                          }}
                          placeholder="Selling Price"
                          className="px-3 py-2 rounded-xl border border-border bg-card"
                        />
                        <input
                          type="number"
                          min="0"
                          value={v.stockQuantity}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[idx] = { ...next[idx], stockQuantity: e.target.value };
                            setForm({ ...form, variants: next });
                          }}
                          placeholder="Stock Qty"
                          className="px-3 py-2 rounded-xl border border-border bg-card"
                        />
                        <ScrollableDropdown
                          value={v.availabilityStatus || "In Stock"}
                          options={AVAILABILITY_STATUSES}
                          allowClear={false}
                          triggerClassName="px-3 py-2 bg-card"
                          onChange={(val) => {
                            const next = [...form.variants];
                            next[idx] = { ...next[idx], availabilityStatus: val };
                            setForm({ ...form, variants: next });
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: MEDIA & SEO */}
          {activeTab === "media" && (
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-luxury space-y-6 text-xs">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-foreground">Product Images</h3>
                <p className="text-muted-foreground">
                  Add images via URL or upload directly (uses Cloudinary when configured, otherwise local media path).
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="https://example.com/floor-image.jpg"
                    className="flex-1 min-w-[240px] px-3.5 py-2.5 rounded-xl border border-border bg-background"
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    className="px-4 py-2.5 rounded-xl bg-foreground text-background font-semibold"
                  >
                    Add Image URL
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-border font-semibold cursor-pointer hover:bg-muted">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingImage ? "Uploading..." : "Upload File"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadImageFile}
                      className="hidden"
                    />
                  </label>
                </div>

                {form.images.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                    {form.images.map((img, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl border p-3 flex items-center gap-3 ${img.isPrimary ? "border-accent bg-accent/5" : "border-border bg-background"
                          }`}
                      >
                        <img
                          src={img.url}
                          alt={img.alt || "Product"}
                          className="w-16 h-16 rounded-lg object-cover border border-border shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <p className="truncate font-mono text-[10px] text-muted-foreground">{img.url}</p>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPrimaryImage(idx)}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 ${img.isPrimary
                                  ? "bg-accent text-accent-foreground"
                                  : "bg-muted text-muted-foreground hover:text-foreground"
                                }`}
                            >
                              <Star className="w-2.5 h-2.5" />
                              {img.isPrimary ? "Primary" : "Set Primary"}
                            </button>
                            <button
                              type="button"
                              onClick={() => moveImage(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded hover:bg-muted disabled:opacity-30"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveImage(idx, 1)}
                              disabled={idx === form.images.length - 1}
                              className="p-1 rounded hover:bg-muted disabled:opacity-30"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeImage(idx)}
                              className="p-1 rounded text-destructive hover:bg-destructive/10 ml-auto"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <AiImageGeneratorPanel
                  productContext={buildAiProductContext()}
                  hasRequiredFields={hasRequiredAiFields}
                  onMissingFields={notifyMissingAiFields}
                  existingImagesCount={form.images.length}
                  currentSwatchUrl={form.swatchImageUrl}
                  onGenerateBatch={(count) => adminApi.aiGenerateImages(buildAiProductContext(), count)}
                  onRegenerateSingle={(variationKey, refUrl) =>
                    adminApi.aiRegenerateImage(buildAiProductContext(), variationKey, refUrl)
                  }
                  onCleanupUnused={(urls) => adminApi.aiCleanupUnusedImages(urls)}
                  onApplySelectedImages={handleApplyAiImages}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-border">
                <div>
                  <label className="font-semibold block mb-1">Texture / Swatch Image URL</label>
                  <input
                    value={form.swatchImageUrl}
                    onChange={(e) => setForm({ ...form, swatchImageUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Installation Reference Image URL</label>
                  <input
                    value={form.installationImageUrl}
                    onChange={(e) => setForm({ ...form, installationImageUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Technical Datasheet URL</label>
                  <input
                    value={form.datasheetUrl}
                    onChange={(e) => setForm({ ...form, datasheetUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Installation Guide URL</label>
                  <input
                    value={form.installationGuideUrl}
                    onChange={(e) => setForm({ ...form, installationGuideUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-border">
                <h3 className="text-sm font-bold text-foreground">SEO & Internal Notes</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="font-semibold block mb-1">SEO Page Title</label>
                    <input
                      value={form.seoTitle}
                      onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Internal Admin Notes</label>
                    <input
                      value={form.internalNotes}
                      onChange={(e) => setForm({ ...form, internalNotes: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-semibold block mb-1">SEO Description</label>
                  <textarea
                    rows={2}
                    value={form.seoDescription}
                    onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">SEO Keywords (comma separated)</label>
                  <input
                    value={form.seoKeywordsText}
                    onChange={(e) => setForm({ ...form, seoKeywordsText: e.target.value })}
                    placeholder="spc flooring, waterproof oak plank, click lock flooring"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>
            </div>
          )}

          <AiDescriptionModal
            open={aiDescOpen}
            onClose={() => setAiDescOpen(false)}
            form={form}
            generatedData={aiDescData}
            isGenerating={aiDescLoading}
            errorMessage={aiDescError}
            onRegenerate={handleGenerateAiDescriptions}
            onApplyAccepted={handleApplyAiDescriptions}
          />
        </div>

        {previewOpen && (
          <div className="xl:col-span-5 min-w-0 xl:sticky xl:top-20">
            <ProductLivePreview
              form={form}
              isEdit={isEdit}
              isClone={isClone}
              autoCalculatedCoverage={autoCalculatedCoverage}
              onCollapse={() => setPreviewOpen(false)}
            />
          </div>
        )}
      </div>
    </form>
  );
};

export default AdminProductForm;
