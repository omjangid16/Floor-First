import { useMemo, useState } from "react";
import { Eye, LayoutGrid, PanelRight, PanelRightClose } from "lucide-react";
import ProductCard from "@/components/ProductCard";
import ProductDetailView from "@/components/ProductDetailView";
import { formatSqmDisplayPrice } from "@/lib/pricing";

export const buildPreviewProductFromForm = (form, autoCalculatedCoverage = "") => {
  const rawImages = Array.isArray(form?.images)
    ? form.images.filter((img) => img && typeof img.url === "string" && img.url.trim())
    : [];
  const primaryIdx = rawImages.findIndex((img) => img.isPrimary);
  const orderedImages =
    primaryIdx > 0
      ? [rawImages[primaryIdx], ...rawImages.filter((_, idx) => idx !== primaryIdx)]
      : rawImages;

  const sellingPrice = form?.sellingPrice === "" ? 0 : Math.max(0, Number(form?.sellingPrice) || 0);
  const mrp =
    form?.mrp === "" || form?.mrp === null || form?.mrp === undefined
      ? sellingPrice
      : Math.max(0, Number(form.mrp) || 0);
  const discountPercent =
    mrp > sellingPrice && mrp > 0 ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0;
  const installationPrice =
    form?.installationPrice === "" ? 0 : Math.max(0, Number(form?.installationPrice) || 0);

  const primaryUrl = orderedImages[0]?.url || "";
  const status = form?.status || "Draft";
  const availabilityStatus = form?.availabilityStatus || "In Stock";
  const isDiscontinued = status === "Discontinued" || availabilityStatus === "Discontinued";
  const inStock =
    !isDiscontinued && !["Out of Stock", "Discontinued"].includes(availabilityStatus);

  return {
    id: form?.slug || form?.sku?.toLowerCase() || "preview-product",
    sku: (form?.sku || "").trim().toUpperCase(),
    name: (form?.name || "").trim(),
    websiteDisplayName: (form?.websiteDisplayName || "").trim(),
    category: (form?.category || "").trim(),
    type: form?.type || "tile",
    brand: (form?.brand || "").trim(),
    shortDescription: (form?.shortDescription || "").trim(),
    description: (form?.description || "").trim(),
    material: (form?.material || "").trim(),
    finish: (form?.finish || "").trim(),
    pattern: (form?.pattern || "").trim(),
    warranty: (form?.warranty || "").trim(),
    waterResistance: (form?.waterResistance || "").trim(),
    trafficSuitability: form?.trafficSuitability || "",
    installationOption: (form?.installationOption || "").trim(),
    shadeName: (form?.shadeName || "").trim(),
    colourFamily: (form?.colourFamily || "").trim(),
    badge: (form?.badge || "").trim(),
    sellingPrice,
    mrp,
    discountPercent,
    pricingUnit: form?.pricingUnit || "sqft",
    currency: form?.currency || "AED",
    installationPrice,
    installationPriceUnit: form?.installationPriceUnit || form?.pricingUnit || "sqft",
    durabilityScore: Math.min(10, Math.max(1, Number(form?.durabilityScore) || 8)),
    maintenanceScore: Math.min(10, Math.max(1, Number(form?.maintenanceScore) || 8)),
    status,
    availabilityStatus,
    inStock,
    isDiscontinued,
    isVisible: Boolean(form?.isVisible),
    thumbnail: primaryUrl,
    image: primaryUrl,
    images: orderedImages,
    gallery: orderedImages.map((img) => img.url),
    useCases: String(form?.useCasesText || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    features: String(form?.featuresText || "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    benefits: String(form?.benefitsText || "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    dimensions: {
      ...(form?.dimensions || {}),
      coveragePerBox: autoCalculatedCoverage || form?.dimensions?.coveragePerBox || "",
    },
    technicalSpecs: form?.technicalSpecs || {},
    customSpecifications: Array.isArray(form?.customSpecifications)
      ? form.customSpecifications.filter((cs) => cs?.key?.trim() && cs?.value?.trim())
      : [],
    variants: Array.isArray(form?.variants)
      ? form.variants
        .filter((v) => v && (v.name || v.shadeName || v.size || v.sku))
        .map((v) => ({
          ...v,
          mrp: Number(v.mrp) || 0,
          sellingPrice: Number(v.sellingPrice) || 0,
        }))
      : [],
  };
};

const ProductLivePreview = ({
  form,
  isEdit = false,
  isClone = false,
  autoCalculatedCoverage = "",
  onCollapse,
}) => {
  const [previewMode, setPreviewMode] = useState("card");

  const previewProduct = useMemo(
    () => buildPreviewProductFromForm(form, autoCalculatedCoverage),
    [form, autoCalculatedCoverage]
  );

  const workflowLabel = isEdit
    ? "Editing Product"
    : isClone
      ? "Cloned Draft Preview"
      : "New Product Preview";

  const statusTone =
    previewProduct.status === "Active" && previewProduct.isVisible
      ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
      : previewProduct.status === "Draft"
        ? "bg-amber-500/10 text-amber-700 border-amber-500/20"
        : "bg-muted text-muted-foreground border-border";

  return (
    <aside
      aria-label="Live Website Preview"
      className="bg-card border border-border rounded-2xl shadow-luxury overflow-hidden xl:max-h-[calc(100vh-6rem)] flex flex-col"
    >
      {/* Header + Preview-only Status + Collapse */}
      <div className="p-4 border-b border-border bg-muted/30 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-accent/15 text-accent flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-foreground truncate">Live Website Preview</h3>
              <p className="text-[10px] text-muted-foreground truncate">
                {workflowLabel} · Preview only (not saved)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusTone}`}
            >
              {previewProduct.status}
              {!previewProduct.isVisible ? " · Hidden" : ""}
            </span>
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                aria-label="Collapse preview"
                title="Collapse preview"
                className="p-1.5 rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <PanelRightClose className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-background border border-border">
          <button
            type="button"
            onClick={() => setPreviewMode("card")}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${previewMode === "card"
                ? "bg-foreground text-background shadow-sm"
                : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Product Card Preview
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode("detail")}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${previewMode === "detail"
                ? "bg-foreground text-background shadow-sm"
                : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
            Product Details Preview
          </button>
        </div>
      </div>

      {/* Preview Body */}
      <div className="p-4 bg-background/70 overflow-y-auto flex-1 space-y-3">
        {previewMode === "card" ? (
          <div className="space-y-3">
            <div className="max-w-[300px] mx-auto">
              <ProductCard product={previewProduct} previewMode />
            </div>
            <div className="rounded-xl border border-border bg-card px-3.5 py-2.5 flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground">Installation Charge</span>
              <span className="font-semibold text-foreground">
                {(() => {
                  const installDisplay = formatSqmDisplayPrice({
                    price: previewProduct.installationPrice,
                    unit: previewProduct.installationPriceUnit || previewProduct.pricingUnit,
                    currency: previewProduct.currency,
                  });
                  return `+${installDisplay.currency} ${installDisplay.price.toLocaleString()}/${installDisplay.unit}`;
                })()}
              </span>
            </div>
          </div>
        ) : (
          <ProductDetailView product={previewProduct} previewMode compactPreview />
        )}
      </div>
    </aside>
  );
};

export default ProductLivePreview;
