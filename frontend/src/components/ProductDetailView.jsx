import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ShoppingCart,
  FileText,
  Calendar,
  Wrench,
  Check,
  Shield,
  Star,
  Minus,
  Plus,
  Heart,
  Share2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Package,
  Calculator,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { resolveProductImage, formatProductPrice } from "@/hooks/useCatalog";
import { SQFT_PER_SQM, formatSqmDisplayPrice } from "@/lib/pricing";
import { formatMmValue, normalizeMmInput } from "@/lib/dimensions";

const SpecItem = ({ label, value }) => (
  <div className="flex items-center justify-between py-3 border-b border-border/50 last:border-0 gap-4">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span className="text-xs font-semibold text-foreground text-right">{value}</span>
  </div>
);

export const buildProductSpecRows = (product, activeVariant = null) => {
  if (!product) return [];
  const skuVal = activeVariant?.sku || product.sku;
  const dims = product.dimensions || {};
  const tech = product.technicalSpecs || {};
  const dimensionValue =
    dims.length && dims.width
      ? `${normalizeMmInput(dims.length)} × ${normalizeMmInput(dims.width)}${dims.thickness ? ` × ${normalizeMmInput(dims.thickness)}` : ""
      } ${dims.dimensionUnit || "mm"}`
      : dims.thickness
        ? `${normalizeMmInput(dims.thickness)} ${dims.dimensionUnit || "mm"}`
        : "";

  const colourValue = [product.colourFamily, product.shadeName].filter(Boolean).join(" · ");

  return [
    skuVal ? { label: "SKU", value: skuVal } : null,
    product.brand ? { label: "Brand", value: product.brand } : null,
    product.material ? { label: "Material", value: product.material } : null,
    colourValue ? { label: "Shade / Tone", value: colourValue } : null,
    product.finish ? { label: "Finish", value: product.finish } : null,
    product.pattern ? { label: "Pattern", value: product.pattern } : null,
    tech.surfaceTexture ? { label: "Surface Type", value: tech.surfaceTexture } : null,
    product.warranty ? { label: "Warranty", value: product.warranty } : null,
    product.waterResistance ? { label: "Water Resistance", value: product.waterResistance } : null,
    product.trafficSuitability ? { label: "Traffic", value: product.trafficSuitability } : null,
    product.installationOption ? { label: "Installation", value: product.installationOption } : null,
    dimensionValue ? { label: "Dimensions", value: dimensionValue } : null,
    tech.wearLayerThickness
      ? { label: "Wear Layer Thickness", value: formatMmValue(tech.wearLayerThickness) }
      : null,
    dims.piecesPerBox
      ? { label: "Tiles / Pieces per Box", value: String(dims.piecesPerBox) }
      : null,
    dims.coveragePerBox
      ? { label: "Coverage / Box", value: `${dims.coveragePerBox} ${dims.coverageUnit || "sqm"}` }
      : null,
    ...(product.customSpecifications || [])
      .filter((cs) => cs?.key && cs?.value)
      .map((cs) => ({
        label: cs.key,
        value: cs.value,
      })),
  ].filter(Boolean);
};

const ActionLinkOrSpan = ({ previewMode, to, className, children }) =>
  previewMode ? (
    <span className={`${className} opacity-75 cursor-default`}>{children}</span>
  ) : (
    <Link to={to} className={className}>
      {children}
    </Link>
  );

const MIN_AREA_SQM = 20;
const MAX_AREA_SQM = 500;
const UNDERLAY_RATE_SQM = Math.round(8 * SQFT_PER_SQM);

const roundMoney = (val) => Math.round(Number(val) || 0);
const formatUnitRate = (val) => {
  const num = Number(val) || 0;
  return Number.isInteger(num) ? num.toLocaleString() : Number(num.toFixed(2)).toLocaleString();
};

const ProductDetailView = ({
  product,
  previewMode = false,
  compactPreview = false,
  savedInWishlist = false,
  onToggleWishlist,
  onCopyLink,
  onAddToCart,
  onBuyNow,
  onAddSample,
}) => {
  const isDesktopViewport = () => {
    if (compactPreview || typeof window === "undefined") return false;
    if (typeof window.matchMedia === "function") {
      return window.matchMedia("(min-width: 1024px)").matches;
    }
    return window.innerWidth >= 1024;
  };

  const [area, setArea] = useState(20);
  const [includeInstallation, setIncludeInstallation] = useState(false);
  const [includeUnderlay, setIncludeUnderlay] = useState(false);
  const [includeSkirting, setIncludeSkirting] = useState(false);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [specsOpen, setSpecsOpen] = useState(isDesktopViewport);
  const [descOpen, setDescOpen] = useState(isDesktopViewport);
  const [touchStartX, setTouchStartX] = useState(null);
  const [pointerStartX, setPointerStartX] = useState(null);

  if (!product) return null;

  const activeVariants = (product.variants || []).filter((v) => v.isActive !== false);
  const safeVariantIdx = selectedVariantIdx < activeVariants.length ? selectedVariantIdx : 0;
  const activeVariant = activeVariants[safeVariantIdx] || null;
  const { price: basePrice, unit: priceUnit, currency } = formatProductPrice(product);
  const effectivePrice = activeVariant?.sellingPrice > 0 ? activeVariant.sellingPrice : basePrice;
  const displayPriceInfo = formatSqmDisplayPrice({
    price: effectivePrice,
    mrp: product.mrp,
    unit: priceUnit,
    currency,
  });
  const installRate = Number(product.installationPrice ?? 25);
  const installUnit = product.installationPriceUnit || priceUnit;

  const sqmEffectivePrice =
    priceUnit === "sqm" ? effectivePrice : Number((effectivePrice * SQFT_PER_SQM).toFixed(2));
  const sqmInstallRate =
    installUnit === "sqm" ? installRate : Number((installRate * SQFT_PER_SQM).toFixed(2));

  const isDiscontinued =
    Boolean(product.isDiscontinued) ||
    product.status === "Discontinued" ||
    product.availabilityStatus === "Discontinued";
  const isOutOfStock =
    product.inStock === false || product.availabilityStatus === "Out of Stock";
  const canPurchase = !isDiscontinued && !isOutOfStock;

  const flooringCost = roundMoney(sqmEffectivePrice * area);
  const installationCost = includeInstallation ? roundMoney(sqmInstallRate * area) : 0;
  const underlayPrice = includeUnderlay ? area * UNDERLAY_RATE_SQM : 0;
  const skirtingPrice = includeSkirting
    ? Math.ceil(Math.sqrt(area * SQFT_PER_SQM) * 4) * 15
    : 0;
  const totalCost = flooringCost + installationCost + underlayPrice + skirtingPrice;
  const cartAreaUnits = priceUnit === "sqm" ? area : Math.round(area * SQFT_PER_SQM);

  const galleryUrls = (() => {
    const imgs = (product.images || []).map((i) => i.url).filter(Boolean);
    if (imgs.length > 0) return imgs;
    if (product.gallery?.length > 0) return product.gallery;
    return [resolveProductImage(product, "detail")];
  })();
  const safeImageIdx = activeImageIdx < galleryUrls.length ? activeImageIdx : 0;

  const handlePrevImage = () => {
    setActiveImageIdx((prev) => (prev - 1 + galleryUrls.length) % galleryUrls.length);
  };

  const handleNextImage = () => {
    setActiveImageIdx((prev) => (prev + 1) % galleryUrls.length);
  };

  const handleTouchStart = (e) => {
    setTouchStartX(e.touches?.[0]?.clientX ?? null);
  };

  const handleTouchEnd = (e) => {
    if (touchStartX === null || galleryUrls.length <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== "number") return;
    const diff = touchStartX - endX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) handleNextImage();
      else handlePrevImage();
    }
    setTouchStartX(null);
  };

  const handlePointerDown = (e) => {
    if (galleryUrls.length <= 1 || e.pointerType === "touch") return;
    setPointerStartX(e.clientX);
  };

  const handlePointerUp = (e) => {
    if (pointerStartX === null || galleryUrls.length <= 1 || e.pointerType === "touch") return;
    const diff = pointerStartX - e.clientX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) handleNextImage();
      else handlePrevImage();
    }
    setPointerStartX(null);
  };

  const specRows = buildProductSpecRows(product, activeVariant);
  const displayName =
    product.websiteDisplayName ||
    product.name ||
    (previewMode ? "Untitled Product" : "");

  const renderInfoCard = () => (
    <div className="bg-card rounded-2xl border border-border p-3.5 sm:p-5 shadow-luxury">
      {(product.category || activeVariant?.sku || product.sku) && (
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-[10px] text-accent font-bold uppercase tracking-[0.2em]">
            {product.category || ""}
          </p>
          {(activeVariant?.sku || product.sku) && (
            <span className="text-[10px] font-mono text-muted-foreground">
              SKU: {activeVariant?.sku || product.sku}
            </span>
          )}
        </div>
      )}
      <h1
        className={`${compactPreview ? "text-lg sm:text-xl" : "text-xl md:text-2xl"
          } font-bold text-foreground leading-snug`}
      >
        {displayName}
      </h1>
      {product.shortDescription && (
        <p className="text-sm text-muted-foreground leading-relaxed mt-2.5">
          {product.shortDescription}
        </p>
      )}

      {/* Price */}
      <div className="flex items-baseline gap-2.5 mt-4 pt-4 border-t border-border/50 flex-wrap">
        <span className="text-[11px] text-muted-foreground uppercase tracking-wider">Price</span>
        <span
          className={`${compactPreview ? "text-2xl" : "text-2xl sm:text-3xl"
            } font-bold text-foreground tracking-tight`}
        >
          {displayPriceInfo.currency} {displayPriceInfo.price.toLocaleString()}
        </span>
        <span className="text-sm text-muted-foreground">/{displayPriceInfo.unit}</span>
        {displayPriceInfo.mrp > displayPriceInfo.price && (
          <>
            <span className="text-sm text-muted-foreground line-through">
              {displayPriceInfo.currency} {displayPriceInfo.mrp.toLocaleString()}
            </span>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-500/10 px-2 py-0.5 rounded-full">
              Save {product.discountPercent}%
            </span>
          </>
        )}
      </div>

      {/* Variants selector if defined */}
      {activeVariants.length > 0 && (
        <div className="mt-4 pt-4 border-t border-border/50 space-y-2">
          <p className="text-xs font-semibold text-foreground">Select Variant</p>
          <div className="flex flex-wrap gap-2">
            {activeVariants.map((v, idx) => (
              <button
                key={v._id || v.sku || idx}
                type="button"
                onClick={() => setSelectedVariantIdx(idx)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${safeVariantIdx === idx
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background border-border hover:border-accent/40"
                  }`}
              >
                {v.name || v.shadeName || v.size || v.sku}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Primary CTAs: Add to Sample Cart, Buy & Calculate Cost */}
      <div className="mt-5 pt-4 border-t border-border/50 space-y-2.5">
        <button
          type="button"
          disabled={previewMode}
          onClick={() =>
            !previewMode &&
            onAddSample?.(
              product,
              activeVariant?.name || activeVariant?.shadeName || product.shadeName || ""
            )
          }
          className="w-full py-3 rounded-xl border border-border bg-secondary/60 text-foreground font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Package className="w-4 h-4 text-accent" />
          Add to Sample Cart
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!canPurchase || previewMode}
            onClick={() => !previewMode && onBuyNow?.(product, cartAreaUnits, includeInstallation)}
            className="gradient-accent text-accent-foreground py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity text-xs sm:text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ShoppingCart className="w-4 h-4" />
            {canPurchase ? "Buy" : product.availabilityStatus}
          </button>

          <button
            type="button"
            onClick={() => setCalculatorOpen(true)}
            className="bg-foreground text-background py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity text-xs sm:text-sm"
          >
            <Calculator className="w-4 h-4" />
            Calculate Cost
          </button>
        </div>
      </div>

      {product.useCases?.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-4">
          {product.useCases.map((uc) => (
            <span
              key={uc}
              className="text-[10px] bg-secondary text-muted-foreground px-2.5 py-1 rounded-full font-medium"
            >
              {uc}
            </span>
          ))}
        </div>
      )}
    </div>
  );

  const renderCalculatorCard = (inModal = false) => (
    <div className={inModal ? "bg-card overflow-hidden" : "bg-card rounded-2xl border border-border shadow-luxury overflow-hidden"}>
      <div className="p-3.5 sm:p-5 space-y-4 sm:space-y-5">
        <div className={`flex items-center justify-between ${inModal ? "pr-8" : ""}`}>
          {inModal ? (
            <DialogTitle className="text-sm font-bold text-foreground">
              Cost Calculator
            </DialogTitle>
          ) : (
            <h3 className="text-sm font-bold text-foreground">Cost Calculator</h3>
          )}
          <span className="text-[10px] text-muted-foreground bg-secondary px-2.5 py-1 rounded-full">
            {currency} {formatUnitRate(sqmEffectivePrice)}/sqm
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-muted-foreground">Coverage Area</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease coverage area"
                onClick={() => setArea(Math.max(MIN_AREA_SQM, area - 5))}
                className="w-7 h-7 rounded-lg bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors"
              >
                <Minus className="w-3 h-3 text-foreground" />
              </button>
              <span className="text-sm font-bold text-foreground min-w-[64px] text-center">
                {area} sqm
              </span>
              <button
                type="button"
                aria-label="Increase coverage area"
                onClick={() => setArea(Math.min(MAX_AREA_SQM, area + 5))}
                className="w-7 h-7 rounded-lg bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors"
              >
                <Plus className="w-3 h-3 text-foreground" />
              </button>
            </div>
          </div>
          <input
            type="range"
            min={MIN_AREA_SQM}
            max={MAX_AREA_SQM}
            value={area}
            onChange={(e) => setArea(Math.max(MIN_AREA_SQM, Math.min(MAX_AREA_SQM, Number(e.target.value))))}
            className="w-full h-1.5 bg-secondary rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:shadow-md"
          />
          <div className="flex justify-between text-[9px] text-muted-foreground mt-1">
            <span>{MIN_AREA_SQM} sqm</span>
            <span>{MAX_AREA_SQM} sqm</span>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground mb-2">Add-ons</p>
          {[
            {
              label: "Installation",
              detail: `+${currency} ${formatUnitRate(sqmInstallRate)}/sqm`,
              checked: includeInstallation,
              onChange: setIncludeInstallation,
            },
            {
              label: "Underlay",
              detail: `+${currency} ${UNDERLAY_RATE_SQM}/sqm`,
              checked: includeUnderlay,
              onChange: setIncludeUnderlay,
            },
            {
              label: "Skirting",
              detail: `+${currency} 15/lft`,
              checked: includeSkirting,
              onChange: setIncludeSkirting,
            },
          ].map((addon) => (
            <label
              key={addon.label}
              className="flex items-center justify-between py-2 px-3 rounded-xl bg-secondary/50 cursor-pointer group hover:bg-secondary transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-[18px] h-[18px] rounded-md border-2 flex items-center justify-center transition-all ${addon.checked
                      ? "bg-accent border-accent"
                      : "border-border/80 group-hover:border-accent/40"
                    }`}
                >
                  {addon.checked && <Check className="w-2.5 h-2.5 text-accent-foreground" />}
                </div>
                <input
                  type="checkbox"
                  checked={addon.checked}
                  onChange={(e) => addon.onChange(e.target.checked)}
                  className="sr-only"
                />
                <span className="text-xs text-foreground">{addon.label}</span>
              </div>
              <span className="text-[10px] text-muted-foreground font-medium">{addon.detail}</span>
            </label>
          ))}
        </div>

        <div className="space-y-1.5 pt-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Flooring ({area} sqm)</span>
            <span>
              {currency} {flooringCost.toLocaleString()}
            </span>
          </div>
          {includeInstallation && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Installation</span>
              <span>
                {currency} {installationCost.toLocaleString()}
              </span>
            </div>
          )}
          {includeUnderlay && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Underlay</span>
              <span>
                {currency} {underlayPrice.toLocaleString()}
              </span>
            </div>
          )}
          {includeSkirting && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Skirting</span>
              <span>
                {currency} {skirtingPrice.toLocaleString()}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Total + Actions */}
      <div className="bg-foreground p-3.5 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex justify-between items-baseline">
          <span className="text-xs sm:text-sm text-background/70">Estimated Total</span>
          <span className="text-xl sm:text-2xl font-bold text-background">
            {currency} {totalCost.toLocaleString()}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!canPurchase || previewMode}
            onClick={() => {
              if (!previewMode) {
                onAddToCart?.(product, cartAreaUnits, includeInstallation);
                setCalculatorOpen(false);
              }
            }}
            className="gradient-accent text-accent-foreground py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity text-xs disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ShoppingCart className="w-3.5 h-3.5" />{" "}
            {canPurchase ? "Add to Cart" : product.availabilityStatus}
          </button>
          <button
            type="button"
            disabled={!canPurchase || previewMode}
            onClick={() => {
              if (!previewMode) {
                setCalculatorOpen(false);
                onBuyNow?.(product, cartAreaUnits, includeInstallation);
              }
            }}
            className="bg-background text-foreground py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-background/90 transition-colors text-xs disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Buy Now
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <ActionLinkOrSpan
            previewMode={previewMode}
            to="/get-quote"
            className="text-center border border-background/20 text-background/80 py-2 rounded-xl font-medium text-[11px] flex items-center justify-center gap-1.5 hover:bg-background/5 transition-colors"
          >
            <FileText className="w-3 h-3" /> Get Quote
          </ActionLinkOrSpan>
          <ActionLinkOrSpan
            previewMode={previewMode}
            to="/get-quote"
            className="text-center border border-background/20 text-background/80 py-2 rounded-xl font-medium text-[11px] flex items-center justify-center gap-1.5 hover:bg-background/5 transition-colors"
          >
            <Calendar className="w-3 h-3" /> Book Consult
          </ActionLinkOrSpan>
        </div>
      </div>
    </div>
  );

  const renderSpecsCard = () => {
    if (specRows.length === 0) return null;
    return (
      <div className="bg-card rounded-2xl border border-border shadow-luxury overflow-hidden">
        <button
          type="button"
          aria-expanded={specsOpen}
          onClick={() => setSpecsOpen((prev) => !prev)}
          className="w-full flex items-center justify-between p-4 sm:p-5 text-left hover:bg-secondary/30 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <span className="text-sm font-bold text-foreground">Specifications</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${specsOpen ? "rotate-180" : ""}`}
          />
        </button>
        {specsOpen && (
          <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-1 border-t border-border/50">
            <div className={compactPreview ? "space-y-1" : "grid grid-cols-1 sm:grid-cols-2 gap-x-8"}>
              <div>
                {(compactPreview ? specRows : specRows.slice(0, Math.ceil(specRows.length / 2))).map(
                  (item) => (
                    <SpecItem key={item.label} label={item.label} value={item.value} />
                  )
                )}
              </div>
              {!compactPreview && (
                <div>
                  {specRows.slice(Math.ceil(specRows.length / 2)).map((item) => (
                    <SpecItem key={item.label} label={item.label} value={item.value} />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderDescriptionCard = () => {
    const hasDescription = Boolean(
      product.description?.trim() ||
        product.features?.length > 0 ||
        product.benefits?.length > 0
    );
    if (!hasDescription) return null;
    return (
      <div className="bg-card rounded-2xl border border-border shadow-luxury overflow-hidden">
        <button
          type="button"
          aria-expanded={descOpen}
          onClick={() => setDescOpen((prev) => !prev)}
          className="w-full flex items-center justify-between p-4 sm:p-5 text-left hover:bg-secondary/30 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <span className="text-sm font-bold text-foreground">Description</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${descOpen ? "rotate-180" : ""}`}
          />
        </button>
        {descOpen && (
          <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-3 border-t border-border/50 space-y-4">
            {product.description && (
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            )}
            {product.features?.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                  Key Features
                </h4>
                <ul className="space-y-1.5">
                  {product.features.map((feat, idx) => (
                    <li key={idx} className="text-xs text-muted-foreground flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {product.benefits?.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                  Benefits
                </h4>
                <ul className="space-y-1.5">
                  {product.benefits.map((benefit, idx) => (
                    <li key={idx} className="text-xs text-muted-foreground flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {!canPurchase && (
        <div className="mb-4">
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold text-red-800">
              {isDiscontinued
                ? "This product has been discontinued and is no longer available for new orders."
                : "This product is currently out of stock. Contact us or request a quote for restock lead time."}
            </p>
          </div>
        </div>
      )}

      <div
        className={
          compactPreview
            ? "grid grid-cols-1 gap-4"
            : "grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10"
        }
      >
        {/* Image + Slidable Gallery */}
        <div className={compactPreview ? "space-y-4 min-w-0" : "lg:col-span-7 space-y-5 min-w-0"}>
          <motion.div
            initial={previewMode ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            className={`relative w-full rounded-2xl overflow-hidden bg-card shadow-luxury-lg select-none ${
              galleryUrls.length > 1 ? "cursor-grab active:cursor-grabbing" : ""
            }`}
          >
            <div className="w-full overflow-hidden">
              <div
                className="flex w-full transition-transform duration-300 ease-out"
                style={{ transform: `translate3d(-${safeImageIdx * 100}%, 0, 0)` }}
              >
                {galleryUrls.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="w-full min-w-full flex-none overflow-hidden">
                    <img
                      src={url}
                      draggable={false}
                      alt={
                        idx === safeImageIdx
                          ? displayName || "Product"
                          : `${displayName || "Product"} - view ${idx + 1}`
                      }
                      className={`block w-full ${compactPreview ? "h-[220px] sm:h-[260px]" : "h-[240px] sm:h-[360px] lg:h-[500px]"
                        } object-cover object-center`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {galleryUrls.length > 1 && (
              <>
                {!compactPreview && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrevImage}
                      aria-label="Previous image"
                      className="hidden lg:flex absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-card/85 backdrop-blur-md items-center justify-center shadow-lg hover:bg-card transition-colors"
                    >
                      <ChevronLeft className="w-5 h-5 text-foreground" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextImage}
                      aria-label="Next image"
                      className="hidden lg:flex absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-card/85 backdrop-blur-md items-center justify-center shadow-lg hover:bg-card transition-colors"
                    >
                      <ChevronRight className="w-5 h-5 text-foreground" />
                    </button>
                  </>
                )}
                <div className="absolute bottom-12 sm:bottom-14 inset-x-0 z-10 flex items-center justify-center gap-1">
                  {galleryUrls.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      aria-label={`Go to image ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        safeImageIdx === idx
                          ? "w-3 bg-white shadow-sm"
                          : "w-1.5 bg-white/55 hover:bg-white/85"
                      }`}
                    />
                  ))}
                </div>
                <span className="absolute top-4 left-4 z-10 bg-black/55 backdrop-blur-md text-white text-[11px] font-semibold px-2.5 py-1 rounded-full">
                  {safeImageIdx + 1} / {galleryUrls.length}
                </span>
              </>
            )}
            {!previewMode && (
              <div className="absolute top-4 right-4 flex gap-2">
                <button
                  type="button"
                  onClick={onToggleWishlist}
                  className="w-10 h-10 rounded-full bg-card/80 backdrop-blur-md flex items-center justify-center shadow-lg hover:bg-card transition-colors"
                  aria-label="Toggle wishlist"
                >
                  <Heart
                    className={`w-[18px] h-[18px] transition-colors ${savedInWishlist ? "fill-red-500 text-red-500" : "text-foreground"
                      }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={onCopyLink}
                  className="w-10 h-10 rounded-full bg-card/80 backdrop-blur-md flex items-center justify-center shadow-lg hover:bg-card transition-colors"
                  aria-label="Copy link"
                >
                  <Share2 className="w-[18px] h-[18px] text-foreground" />
                </button>
              </div>
            )}

            {product.badge && (
              <div
                className={`absolute ${galleryUrls.length > 1 ? "top-12" : "top-4"} left-4 flex gap-2 z-10`}
              >
                <span className="gradient-accent text-accent-foreground text-[10px] font-bold px-3 py-1.5 rounded-full uppercase tracking-widest shadow-lg">
                  {product.badge}
                </span>
              </div>
            )}

            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/50 to-transparent h-20 sm:h-28 flex items-end">
              <div className="p-3 sm:p-5 flex items-center gap-2 sm:gap-3 flex-wrap">
                {[
                  { icon: Shield, label: "Genuine" },
                  { icon: Star, label: product.availabilityStatus || "In Stock" },
                  { icon: Wrench, label: "Expert Install" },
                ].map(({ icon: Icon, label }) => (
                  <div
                    key={label}
                    className="flex items-center gap-1 sm:gap-1.5 bg-white/15 backdrop-blur-md rounded-full px-2 sm:px-3 py-1 sm:py-1.5"
                  >
                    <Icon className="w-2.5 sm:w-3 h-2.5 sm:h-3 text-white" />
                    <span className="text-[9px] sm:text-[10px] text-white font-medium">{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        {/* Info Card */}
        <div className={compactPreview ? "space-y-4" : "lg:col-span-5"}>
          <div
            className={
              compactPreview
                ? "space-y-4"
                : "lg:sticky lg:top-6 space-y-5 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:pr-1 scrollbar-hide"
            }
          >
            {renderInfoCard()}
          </div>
        </div>
      </div>

      {/* Collapsible Specifications & Description */}
      {(specRows.length > 0 ||
        product.description?.trim() ||
        product.features?.length > 0 ||
        product.benefits?.length > 0) && (
        <div className={compactPreview ? "space-y-3 mt-4" : "space-y-4 mt-8"}>
          {renderSpecsCard()}
          {renderDescriptionCard()}
        </div>
      )}

      {/* Cost Calculator Modal Popup */}
      <Dialog open={calculatorOpen} onOpenChange={setCalculatorOpen}>
        <DialogContent className="p-0 overflow-hidden max-w-md border border-border rounded-2xl bg-card gap-0">
          <DialogDescription className="sr-only">
            Calculate flooring coverage area, installation, underlay, and skirting costs.
          </DialogDescription>
          {renderCalculatorCard(true)}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ProductDetailView;
