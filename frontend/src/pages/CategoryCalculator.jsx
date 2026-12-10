import { useState, useRef, useCallback } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Minus, Plus, CheckCircle2, Shield, Truck, Award, MessageCircle, ChevronDown, ChevronUp, HelpCircle, Calendar, Clock, User, Mail, MapPin, Home, Smartphone, Palette, Layers, Ruler, Calculator, ShoppingCart } from "lucide-react";
import { categories } from "@/data/categories";
import { packageTiers } from "@/data/packageTiers";
import { getCalculatorConfig } from "@/data/calculatorOptions";
import { getCategoryShades } from "@/data/categoryShades";
import { getPatternsByShadeId } from "@/data/segmentData";
import { getPatternShades } from "@/data/patternShades";
import { useProductsQuery, resolveProductImage, formatProductPrice } from "@/hooks/useCatalog";
import { usePublicWebsiteSettingsQuery } from "@/hooks/useWebsiteSettings";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { formatSqmDisplayPrice } from "@/lib/pricing";
import { useCart } from "@/contexts/CartContext";
import { useToast } from "@/hooks/use-toast";
const SQM_PRESETS = [20, 50, 100, 250, 500];
const SQM_MIN = 20;
const SQM_MAX = 500;
const SQM_STEP = 5;
const CONVERSION = 10.764;
const SQFT_MIN = Math.round(SQM_MIN * CONVERSION);
const SQFT_MAX = Math.round(SQM_MAX * CONVERSION);
const SQFT_STEP = 50;
const sqftToSqm = sqft => Math.round(sqft / CONVERSION);
const sqmToSqft = sqm => Math.round(sqm * CONVERSION);
const TOTAL_STEPS = 6;
const stepsMeta = [{
  id: 1,
  label: "Type",
  icon: <Palette className="w-4 h-4" />
}, {
  id: 2,
  label: "Pattern",
  icon: <Layers className="w-4 h-4" />
}, {
  id: 3,
  label: "Product",
  icon: <Palette className="w-4 h-4" />
}, {
  id: 4,
  label: "Area",
  icon: <Ruler className="w-4 h-4" />
}, {
  id: 5,
  label: "Estimate",
  icon: <Calculator className="w-4 h-4" />
}, {
  id: 6,
  label: "Schedule",
  icon: <Calendar className="w-4 h-4" />
}];

/* ─── Custom touch-optimized Area Slider ─── */
const TOUCH_SLOP = 10;
const AreaSlider = ({
  min,
  max,
  step,
  value,
  onChange,
  minLabel,
  maxLabel
}) => {
  const trackRef = useRef(null);
  const dragging = useRef(false);
  const directionLocked = useRef(null);
  const startPos = useRef({
    x: 0,
    y: 0
  });
  const clampedValue = Math.max(min, Math.min(max, value));
  const pct = (clampedValue - min) / (max - min) * 100;
  const valueFromX = useCallback(clientX => {
    const track = trackRef.current;
    if (!track) return clampedValue;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const raw = min + ratio * (max - min);
    return Math.round(raw / step) * step;
  }, [min, max, step, clampedValue]);
  const onTouchStart = useCallback(e => {
    const t = e.touches[0];
    startPos.current = {
      x: t.clientX,
      y: t.clientY
    };
    directionLocked.current = null;
    dragging.current = false;
  }, []);
  const onTouchMove = useCallback(e => {
    const t = e.touches[0];
    const dx = Math.abs(t.clientX - startPos.current.x);
    const dy = Math.abs(t.clientY - startPos.current.y);
    if (!directionLocked.current) {
      if (dx < TOUCH_SLOP && dy < TOUCH_SLOP) return;
      directionLocked.current = dx > dy ? "h" : "v";
    }
    if (directionLocked.current === "v") return;
    e.preventDefault();
    dragging.current = true;
    onChange(valueFromX(t.clientX));
  }, [onChange, valueFromX]);
  const onTouchEnd = useCallback(() => {
    dragging.current = false;
    directionLocked.current = null;
  }, []);
  const onMouseDown = useCallback(e => {
    e.preventDefault();
    onChange(valueFromX(e.clientX));
    dragging.current = true;
    const onMove = ev => {
      if (dragging.current) onChange(valueFromX(ev.clientX));
    };
    const onUp = () => {
      dragging.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [onChange, valueFromX]);
  return <div className="mt-8 px-1" style={{
    touchAction: "pan-y"
  }}>
    <div ref={trackRef} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onMouseDown={onMouseDown} className="relative w-full h-11 flex items-center cursor-pointer" role="slider" aria-valuemin={min} aria-valuemax={max} aria-valuenow={clampedValue}>
      <div className="absolute left-0 right-0 h-2 rounded-full bg-muted" />
      <div className="absolute left-0 h-2 rounded-full bg-accent transition-[width] duration-75" style={{
        width: `${pct}%`
      }} />
      <div className="absolute w-6 h-6 rounded-full bg-accent shadow-lg border-2 border-accent-foreground -translate-x-1/2 transition-[left] duration-75" style={{
        left: `${pct}%`
      }} />
    </div>
    <div className="flex justify-between mt-1 text-[11px] text-muted-foreground">
      <span>{minLabel}</span><span>{maxLabel}</span>
    </div>
  </div>;
};
const getLocalTodayIso = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};
const MIN_VISIT_TIME = "09:00";
const MAX_VISIT_TIME = "18:00";
const clampSqm = val => Math.max(SQM_MIN, Math.min(SQM_MAX, Math.round(val)));
const CategoryCalculator = () => {
  const { data: websiteSettings } = usePublicWebsiteSettingsQuery();
  const whatsappUrl = buildWhatsAppUrl(websiteSettings?.contactInformation);
  const {
    categoryId
  } = useParams();
  const navigate = useNavigate();
  const category = categories.find(c => c.id === categoryId);
  const config = categoryId ? getCalculatorConfig(categoryId) : null;
  const shades = categoryId ? getCategoryShades(categoryId) : [];
  const [step, setStep] = useState(1);
  const [selectedShade, setSelectedShade] = useState("");
  const [selectedPattern, setSelectedPattern] = useState(null);
  const [selectedShadeOption, setSelectedShadeOption] = useState("");
  const [packageTier, setPackageTier] = useState(categoryId === "vinyl" ? "premium" : "standard");
  const [areaSqm, setAreaSqm] = useState(50);
  const [unit, setUnit] = useState("sqm");
  const [selectedOptions, setSelectedOptions] = useState([]);
  const [scheduleData, setScheduleData] = useState({
    date: "",
    time: "",
    name: "",
    email: "",
    phone: "",
    address: "",
    unit: ""
  });
  const [touchedFields, setTouchedFields] = useState({});
  const [areaHelpOpen, setAreaHelpOpen] = useState(false);
  const [scheduleType, setScheduleType] = useState("samples");
  const [installMode, setInstallMode] = useState("without");
  const [submitted, setSubmitted] = useState(false);
  const { addToCart } = useCart();
  const { toast } = useToast();

  const { data: productsData } = useProductsQuery(
    categoryId ? { type: categoryId, limit: 200 } : {},
    { enabled: Boolean(categoryId) }
  );
  const categoryProducts = Array.isArray(productsData)
    ? productsData
    : Array.isArray(productsData?.products)
      ? productsData.products
      : [];
  if (!category || !config) {
    return <main className="min-h-screen bg-background flex items-center justify-center">
      <div className="text-center">
        <p className="text-muted-foreground mb-4">Category not found</p>
        <Link to="/" className="text-accent font-semibold">Go Home</Link>
      </div>
    </main>;
  }
  const displayArea = unit === "sqm" ? areaSqm : sqmToSqft(areaSqm);
  const shade = shades.find(s => s.id === selectedShade);
  const toggleOption = id => {
    setSelectedOptions(prev => prev.includes(id) ? prev.filter(o => o !== id) : [...prev, id]);
  };
  const availablePatterns = selectedShade ? getPatternsByShadeId(selectedShade) : [];
  const availableShadeOptions = selectedPattern ? getPatternShades(selectedPattern.id) : [];
  const todayIso = getLocalTodayIso();
  const isDateInPast = Boolean(scheduleData.date && scheduleData.date < todayIso);
  const isTimeOutOfRange = Boolean(
    scheduleData.time &&
    (scheduleData.time < MIN_VISIT_TIME || scheduleData.time > MAX_VISIT_TIME)
  );
  const canNext = () => {
    switch (step) {
      case 1:
        return !!selectedShade;
      case 2:
        return !!selectedPattern;
      case 3:
        return !!selectedShadeOption;
      case 4:
        return areaSqm >= SQM_MIN;
      case 5:
        return true;
      case 6:
        return (
          scheduleData.name.trim() !== "" &&
          scheduleData.email.trim() !== "" &&
          scheduleData.date !== "" &&
          !isDateInPast &&
          !isTimeOutOfRange &&
          scheduleData.phone.trim().length >= 7
        );
      default:
        return false;
    }
  };
  const handleNext = () => {
    if (!canNext()) return;
    if (step === TOTAL_STEPS) {
      setSubmitted(true);
      return;
    }
    if (step === 1) {
      setSelectedPattern(null);
      setSelectedShadeOption("");
    }
    if (step === 2) {
      setSelectedShadeOption("");
    }
    setStep(s => s + 1);
  };
  const handleBack = () => {
    if (submitted) {
      setSubmitted(false);
      return;
    }
    if (step === 1) navigate(-1); else setStep(s => s - 1);
  };
  const setAreaFromDisplay = displayVal => {
    const nextSqm = unit === "sqm" ? displayVal : displayVal / CONVERSION;
    setAreaSqm(clampSqm(nextSqm));
  };
  const adjustArea = delta => {
    if (unit === "sqm") {
      setAreaSqm(prev => clampSqm(prev + delta));
    } else {
      setAreaFromDisplay(displayArea + delta);
    }
  };
  const handleUnitSwitch = newUnit => {
    setUnit(newUnit);
  };
  const handleScheduleChange = (field, value) => {
    setScheduleData(prev => ({
      ...prev,
      [field]: value
    }));
    setTouchedFields(prev => ({
      ...prev,
      [field]: true
    }));
  };
  const isFieldInvalid = (field, value) => {
    if (!touchedFields[field]) return false;
    return value.trim() === "";
  };
  const fieldBorderClass = (field, value) => {
    if (isFieldInvalid(field, value)) return "border-destructive focus:border-destructive";
    if (touchedFields[field] && value.trim() !== "") return "border-accent/40 focus:border-accent";
    return "border-border focus:border-accent";
  };

  // Price calculation — sqm-based pricing
  const areaSqft = areaSqm * CONVERSION;
  const basePrices = {
    tile: 140,
    stone: 320,
    wood: 280,
    vinyl: 95,
    carpet: 110,
    outdoor: 130
  };
  const basePrice = basePrices[categoryId] || 150;
  const pkg = packageTiers.find(p => p.id === packageTier);
  const materialCost = areaSqft * basePrice * (pkg?.priceMultiplier || 1);

  // Match closest product from catalog for installation price & wastage % data
  const matchedProduct = (() => {
    if (categoryProducts.length === 0) return null;
    const shadeLabel = (shade?.name || "").toLowerCase();
    const shadeKey = (shade?.id || "").toLowerCase();
    const patternName = (selectedPattern?.name || "").toLowerCase();
    const shadeOptionName = (selectedShadeOption || "").toLowerCase();

    let bestProduct = categoryProducts[0];
    let bestScore = -1;
    for (const prod of categoryProducts) {
      let score = 0;
      const catText = `${prod.category || ""} ${prod.subCategory || ""} ${prod.material || ""}`.toLowerCase();
      const patText = `${prod.pattern || ""} ${prod.name || ""}`.toLowerCase();
      const colText = `${prod.shadeName || ""} ${prod.shade || ""} ${prod.colourFamily || ""}`.toLowerCase();

      if (shadeKey && catText.includes(shadeKey)) score += 4;
      else if (shadeLabel && catText.includes(shadeLabel.split("(")[0].trim())) score += 4;
      if (patternName && patText.includes(patternName.split(" ")[0])) score += 3;
      if (shadeOptionName && colText.includes(shadeOptionName)) score += 2;

      if (score > bestScore) {
        bestScore = score;
        bestProduct = prod;
      }
    }
    return bestProduct;
  })();

  const wastageDefaultPercent =
    matchedProduct?.wastageDefaultPercent !== undefined && matchedProduct?.wastageDefaultPercent !== null
      ? Number(matchedProduct.wastageDefaultPercent)
      : 7;
  const wastageSpecialPercent =
    matchedProduct?.wastageSpecialPercent !== undefined && matchedProduct?.wastageSpecialPercent !== null
      ? Number(matchedProduct.wastageSpecialPercent)
      : 12;

  const standardInstallOpt = config.additionalOptions?.find(o => o.id === "standard-install");
  const fallbackInstallRateSqm = standardInstallOpt?.pricePerSqft ?? 45;
  const rawProductInstallRate =
    matchedProduct?.installationPrice !== undefined && matchedProduct?.installationPrice !== null
      ? Number(matchedProduct.installationPrice)
      : null;
  const rawProductInstallUnit =
    matchedProduct?.installationPriceUnit || matchedProduct?.pricingUnit || "sqft";
  const installRatePerSqm =
    rawProductInstallRate !== null && !Number.isNaN(rawProductInstallRate)
      ? rawProductInstallUnit === "sqm"
        ? rawProductInstallRate
        : rawProductInstallRate * CONVERSION
      : fallbackInstallRateSqm;

  // Calculate options cost with proper units
  const optionsCost = selectedOptions.reduce((sum, id) => {
    const opt = config.additionalOptions.find(o => o.id === id);
    if (!opt) return sum;
    if (opt.priceUnit === "per_door") return sum + opt.pricePerSqft * 4; // assume 4 doors
    if (opt.priceUnit === "linear_meter") return sum + opt.pricePerSqft * Math.sqrt(areaSqm) * 4; // perimeter estimate
    return sum + opt.pricePerSqft * areaSqm; // sqm based
  }, 0);

  const isWithInstallation = installMode === "with";
  const installationCost = isWithInstallation ? Math.round(installRatePerSqm * areaSqm) : 0;
  const defaultWastageCost = isWithInstallation
    ? Math.round(materialCost * (wastageDefaultPercent / 100))
    : 0;
  const specialWastageCost = isWithInstallation
    ? Math.round(materialCost * (wastageSpecialPercent / 100))
    : 0;

  const subtotal =
    materialCost + optionsCost + installationCost + defaultWastageCost + specialWastageCost;
  const discount = Math.round(subtotal * 0.1); // 10% first order
  const discountedSubtotal = subtotal - discount;
  const vat = Math.round(discountedSubtotal * 0.05);
  const totalEstimate = Math.round(discountedSubtotal + vat);

  // Price unit label helper
  const getPriceUnitLabel = priceUnit => {
    if (priceUnit === "linear_meter") return "/linear m";
    if (priceUnit === "per_door") return "/door";
    return "/sqm";
  };

  const getStartingPriceForType = shadeItem => {
    const shadeKey = (shadeItem?.id || "").toLowerCase();
    const baseLabel = (shadeItem?.name || "").split("(")[0].trim().toLowerCase();
    const matchingPrices = categoryProducts
      .filter(prod => {
        const catText = `${prod.category || ""} ${prod.subCategory || ""} ${prod.material || ""} ${prod.name || ""}`.toLowerCase();
        return (shadeKey && catText.includes(shadeKey)) || (baseLabel && catText.includes(baseLabel));
      })
      .map(prod => formatSqmDisplayPrice(formatProductPrice(prod)).price)
      .filter(price => Number.isFinite(price) && price > 0);
    if (matchingPrices.length > 0) {
      return Math.round(Math.min(...matchingPrices));
    }
    return shadeItem?.startingPrice || basePrice;
  };

  const getStep3ProductCardData = (shadeName, idx) => {
    const shadeKey = (shade?.id || "").toLowerCase();
    const baseLabel = (shade?.name || "").split("(")[0].trim().toLowerCase();
    const patternKeyword = (selectedPattern?.name || "").split(" ")[0].trim().toLowerCase();
    const targetShade = shadeName.toLowerCase();

    const candidates = categoryProducts.filter(prod => {
      const catText = `${prod.category || ""} ${prod.subCategory || ""} ${prod.material || ""}`.toLowerCase();
      return (shadeKey && catText.includes(shadeKey)) || (baseLabel && catText.includes(baseLabel));
    });
    const pool = candidates.length > 0 ? candidates : categoryProducts;

    let matchedProd = null;
    let bestScore = -1;
    for (const prod of pool) {
      let score = 0;
      const shadeText = `${prod.shadeName || ""} ${prod.shade || ""} ${prod.colourFamily || ""} ${prod.name || ""}`.toLowerCase();
      const patText = `${prod.pattern || ""} ${prod.name || ""}`.toLowerCase();
      if (shadeText.includes(targetShade)) score += 5;
      else {
        const shadeWords = targetShade.split(/\s+/).filter(w => w.length > 2);
        if (shadeWords.some(w => shadeText.includes(w))) score += 2;
      }
      if (patternKeyword && patText.includes(patternKeyword)) score += 3;
      if (score > bestScore) {
        bestScore = score;
        matchedProd = prod;
      }
    }
    if (!matchedProd && pool.length > 0) {
      matchedProd = pool[idx % pool.length];
    }

    const fallbackPrice = Math.round(getStartingPriceForType(shade));
    const rawPriceInfo = matchedProd ? formatProductPrice(matchedProd) : {
      price: fallbackPrice,
      unit: "sqm",
      currency: "AED"
    };
    const rawUnit = rawPriceInfo.unit || "sqm";
    const priceInfo = formatSqmDisplayPrice(rawPriceInfo);

    const resolvedPrice = Number(priceInfo.price) > 0 ? Number(priceInfo.price) : fallbackPrice;
    const resolvedUnit = priceInfo.unit || "sqm";
    const resolvedCurrency = priceInfo.currency || "AED";

    const productPayload = matchedProd || {
      id: `${categoryId}-${selectedShade || "type"}-${selectedPattern?.id || "pattern"}-${idx}`,
      name: `${shadeName}${selectedPattern?.name ? ` (${selectedPattern.name})` : ""}`,
      category: shade?.name || config.categoryName,
      type: categoryId,
      shadeName,
      sellingPrice: resolvedPrice,
      pricePerSqft: resolvedPrice,
      pricingUnit: resolvedUnit,
      currency: resolvedCurrency,
      image: selectedPattern?.image || shade?.image || "",
      inStock: true,
      availabilityStatus: "In Stock"
    };

    const imageSrc = (matchedProd && resolveProductImage(matchedProd)) || selectedPattern?.image || shade?.image || "";

    return {
      product: productPayload,
      price: resolvedPrice,
      unit: resolvedUnit,
      rawUnit,
      currency: resolvedCurrency,
      image: imageSrc,
      unavailable: productPayload.inStock === false || productPayload.availabilityStatus === "Out of Stock" || productPayload.availabilityStatus === "Discontinued" || productPayload.status === "Discontinued" || Boolean(productPayload.isDiscontinued)
    };
  };

  const handleStep3AddToCart = (cardData, shadeName) => {
    if (cardData.unavailable) return;
    const cartArea = (cardData.rawUnit || cardData.unit) === "sqm" ? areaSqm : sqmToSqft(areaSqm);
    const added = addToCart(cardData.product, cartArea, installMode === "with");
    if (added === false) {
      toast({
        title: "Unavailable",
        description: `${shadeName} is currently out of stock.`,
        variant: "destructive"
      });
      return;
    }
    toast({
      title: "Added to Cart",
      description: `${cardData.product.name || shadeName} added to your cart.`
    });
  };
  const nextButtonLabel = step === 5 ? "Request Sample" : step === TOTAL_STEPS ? "Confirm" : "Continue";
  return <main className="min-h-screen bg-background">
    {/* Header */}
    <div className="px-5 pt-5 pb-3 flex items-center gap-4 lg:max-w-7xl lg:mx-auto lg:px-8 xl:px-12">
      <button onClick={handleBack} className="w-10 h-10 rounded-2xl bg-card border border-border flex items-center justify-center shadow-sm hover:shadow-md transition-shadow">
        <ArrowLeft className="w-4 h-4 text-foreground" />
      </button>
      <div className="flex-1 min-w-0">
        <h1 className="text-lg font-bold text-foreground tracking-tight">{config.categoryName}</h1>
        <p className="text-[11px] text-muted-foreground tracking-wide">
          {submitted ? "Summary & Thank You" : <>Step {step} of {TOTAL_STEPS} &mdash; {stepsMeta[step - 1]?.label}</>}
        </p>
      </div>
    </div>

    {/* ═══ LINEAR PROGRESS BAR ═══ */}
    <div className="px-5 lg:max-w-7xl lg:mx-auto lg:px-8 xl:px-12">
      <div className="pb-2 pt-1">
        <div className="h-1 rounded-full bg-border overflow-hidden">
          <motion.div className="h-full rounded-full bg-accent" initial={false} animate={{
            width: `${step / TOTAL_STEPS * 100}%`
          }} transition={{
            duration: 0.4,
            ease: "easeInOut"
          }} />
        </div>
      </div>
    </div>

    {/* Layout */}
    <div className="lg:max-w-7xl lg:mx-auto lg:px-8 xl:px-12 lg:grid lg:grid-cols-[1fr_340px] lg:gap-8 lg:items-start">
      <div className="px-5 lg:px-0 pb-28 lg:pb-8 mt-5">
        <div className="lg:bg-card lg:rounded-2xl lg:border lg:border-border lg:p-8 lg:shadow-luxury">
          <AnimatePresence mode="wait">
            <motion.div key={submitted ? "thank-you" : step} initial={{
              opacity: 0,
              x: 16
            }} animate={{
              opacity: 1,
              x: 0
            }} exit={{
              opacity: 0,
              x: -16
            }} transition={{
              duration: 0.25,
              ease: "easeOut"
            }}>

              {/* STEP 1: Shades / Designs */}
              {!submitted && step === 1 && <div>
                <h3 className="font-bold text-xl md:text-2xl text-foreground mb-1.5">
                  Select Flooring Type
                </h3>
                <p className="text-sm text-muted-foreground mb-8">Choose from our curated collection</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 md:gap-4">
                  {shades.map(s => {
                    const startingPrice = getStartingPriceForType(s);
                    const isSelected = selectedShade === s.id;
                    return <button key={s.id} type="button" onClick={() => {
                      setSelectedShade(s.id);
                      setSelectedPattern(null);
                      setSelectedShadeOption("");
                    }} className={`group rounded-2xl overflow-hidden border bg-card transition-all text-left shadow-sm hover:shadow-luxury flex flex-col ${isSelected ? "border-accent shadow-luxury ring-1 ring-accent/20" : "border-border hover:border-accent/30"}`}>
                      <div className="relative aspect-[4/5] overflow-hidden w-full">
                        <img src={s.image} alt={s.name} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                        {s.popular && <span className="absolute top-3 left-3 bg-accent text-accent-foreground text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-lg shadow-sm">Popular</span>}
                        <div className={`absolute top-3 right-3 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all backdrop-blur-sm ${isSelected ? "bg-accent border-accent shadow-md" : "bg-background/70 border-background/50"}`}>
                          {isSelected && <Check className="w-3 h-3 text-accent-foreground" />}
                        </div>
                        <div className="absolute bottom-3 left-3.5 right-3.5">
                          <p className={`text-[13px] font-semibold leading-tight tracking-tight drop-shadow-sm ${isSelected ? "text-amber-300" : "text-white"}`}>{s.name}</p>
                          {s.description && <p className="text-[10px] text-white/75 mt-0.5 line-clamp-1">{s.description}</p>}
                        </div>
                      </div>
                      <div className="w-full px-3 py-2.5 bg-card border-t border-border/60 mt-auto">
                        <div className="min-w-0">
                          <span className="text-[10px] text-muted-foreground block leading-none mb-0.5">Starting at</span>
                          <span className="text-xs sm:text-sm font-bold text-foreground">
                            AED {startingPrice.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-muted-foreground">/sqm</span>
                        </div>
                      </div>
                    </button>;
                  })}
                </div>
              </div>}

              {/* STEP 2: Pattern Selection */}
              {!submitted && step === 2 && <div>
                <h3 className="font-bold text-xl md:text-2xl text-foreground mb-1.5">
                  Select Pattern
                </h3>
                <p className="text-sm text-muted-foreground mb-8">
                  Choose a pattern for {shades.find(s => s.id === selectedShade)?.name || config.categoryName}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 md:gap-4">
                  {availablePatterns.map(p => {
                    const isSelected = selectedPattern?.id === p.id;
                    const optionCount = getPatternShades(p.id).length;
                    return <button key={p.id} type="button" onClick={() => {
                      setSelectedPattern(p);
                      setSelectedShadeOption("");
                    }} className={`group rounded-2xl overflow-hidden border bg-card transition-all text-left shadow-sm hover:shadow-luxury flex flex-col ${isSelected ? "border-accent shadow-luxury ring-1 ring-accent/20" : "border-border hover:border-accent/30"}`}>
                      <div className="relative aspect-[4/5] overflow-hidden w-full">
                        <img src={p.image} alt={p.name} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                        <div className={`absolute top-3 right-3 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all backdrop-blur-sm ${isSelected ? "bg-accent border-accent shadow-md" : "bg-background/70 border-background/50"}`}>
                          {isSelected && <Check className="w-3 h-3 text-accent-foreground" />}
                        </div>
                        <div className="absolute bottom-3 left-3.5 right-3.5">
                          <p className={`text-[13px] font-semibold leading-tight tracking-tight drop-shadow-sm ${isSelected ? "text-amber-300" : "text-white"}`}>{p.name}</p>
                          {p.description && <p className="text-[10px] text-white/75 mt-0.5 line-clamp-1">{p.description}</p>}
                        </div>
                      </div>
                      <div className="w-full px-3 py-2.5 bg-card border-t border-border/60 mt-auto">
                        <div className="min-w-0">
                          <span className="text-xs sm:text-sm font-bold text-foreground">
                            {optionCount} {optionCount === 1 ? "Product" : "Products"}
                          </span>
                        </div>
                      </div>
                    </button>;
                  })}
                </div>
              </div>}

              {/* STEP 3: Product Selection */}
              {!submitted && step === 3 && <div>
                <h3 className="font-bold text-xl md:text-2xl text-foreground mb-1.5">
                  Select Product
                </h3>
                <p className="text-sm text-muted-foreground mb-8">
                  Choose a product for {selectedPattern?.name || "your selection"}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 md:gap-4">
                  {availableShadeOptions.map((shadeName, idx) => {
                    const cardData = getStep3ProductCardData(shadeName, idx);
                    const isSelected = selectedShadeOption === shadeName;
                    return <div key={shadeName} className={`group rounded-2xl overflow-hidden border bg-card transition-all shadow-sm hover:shadow-luxury flex flex-col ${isSelected ? "border-accent shadow-luxury ring-1 ring-accent/20" : "border-border hover:border-accent/30"}`}>
                      <button type="button" onClick={() => setSelectedShadeOption(shadeName)} className="w-full text-left block flex-1">
                        <div className="relative aspect-[4/5] overflow-hidden">
                          <img src={cardData.image} alt={shadeName} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                          <div className={`absolute top-3 right-3 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all backdrop-blur-sm ${isSelected ? "bg-accent border-accent shadow-md" : "bg-background/70 border-background/50"}`}>
                            {isSelected && <Check className="w-3 h-3 text-accent-foreground" />}
                          </div>
                          <div className="absolute bottom-3 left-3.5 right-3.5">
                            <p className={`text-[13px] font-semibold leading-tight tracking-tight drop-shadow-sm ${isSelected ? "text-amber-300" : "text-white"}`}>{shadeName}</p>
                            {cardData.product?.name && cardData.product.name !== shadeName && <p className="text-[10px] text-white/75 mt-0.5 line-clamp-1">{cardData.product.name}</p>}
                          </div>
                        </div>
                      </button>
                      <div className="px-3 py-2.5 bg-card border-t border-border/60 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs sm:text-sm font-bold text-foreground">
                            {cardData.currency} {cardData.price.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-muted-foreground">/{cardData.unit}</span>
                        </div>
                        <button type="button" disabled={cardData.unavailable} onClick={() => handleStep3AddToCart(cardData, shadeName)} aria-label={`Add ${shadeName} to cart`} className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-opacity shadow-sm shrink-0 ${cardData.unavailable ? "bg-muted text-muted-foreground cursor-not-allowed" : "gradient-accent text-accent-foreground hover:opacity-90"}`}>
                          <ShoppingCart className="w-3 h-3" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>;
                  })}
                </div>
              </div>}

              {/* STEP 4: Area */}
              {!submitted && step === 4 && <div>
                <h3 className="font-bold text-xl md:text-2xl text-foreground mb-1.5">Enter Your Area</h3>
                <p className="text-sm text-muted-foreground mb-8">Specify the total area to be covered</p>

                {/* Unit toggle */}
                <div className="flex justify-center mb-8">
                  <div className="inline-flex bg-muted rounded-xl p-1">
                    {["sqft", "sqm"].map(u => <button key={u} onClick={() => handleUnitSwitch(u)} className={`px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors ${unit === u ? "bg-[hsl(var(--foreground))] text-background shadow-sm" : "text-muted-foreground"}`}>{u === "sqft" ? "Sq Ft" : "Sq Meter"}</button>)}
                  </div>
                </div>

                {/* Value display card */}
                <div className="bg-card border border-border rounded-2xl p-8 max-w-md mx-auto">
                  <div className="flex items-center justify-center gap-5">
                    <button onClick={() => adjustArea(unit === "sqm" ? -SQM_STEP : -SQFT_STEP)} className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center hover:bg-muted-foreground/20 transition-colors">
                      <Minus className="w-5 h-5 text-foreground" />
                    </button>
                    <div className="flex items-start justify-center gap-1 min-w-[140px]">
                      <input type="number" min={unit === "sqm" ? SQM_MIN : SQFT_MIN} max={unit === "sqm" ? SQM_MAX : SQFT_MAX} value={displayArea} onChange={e => {
                        const raw = Number(e.target.value);
                        if (!isNaN(raw)) setAreaFromDisplay(raw);
                      }} onBlur={() => setAreaFromDisplay(displayArea)} className="w-[120px] text-center text-5xl font-bold text-foreground bg-transparent border-none outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                      <span className="text-base font-medium text-muted-foreground mt-2 shrink-0">{unit === "sqft" ? "sq ft" : "sq m"}</span>
                    </div>
                    <button onClick={() => adjustArea(unit === "sqm" ? SQM_STEP : SQFT_STEP)} className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center hover:bg-muted-foreground/20 transition-colors">
                      <Plus className="w-5 h-5 text-foreground" />
                    </button>
                  </div>
                  <AreaSlider min={unit === "sqm" ? SQM_MIN : SQFT_MIN} max={unit === "sqm" ? SQM_MAX : SQFT_MAX} step={unit === "sqm" ? SQM_STEP : SQFT_STEP} value={displayArea} onChange={setAreaFromDisplay} minLabel={unit === "sqm" ? `${SQM_MIN} sq m` : `${SQFT_MIN} sq ft`} maxLabel={unit === "sqm" ? `${SQM_MAX} sq m` : `${SQFT_MAX.toLocaleString()} sq ft`} />
                </div>

                {/* Quick presets */}
                <div className="flex justify-center gap-2 flex-wrap mt-8">
                  {SQM_PRESETS.map(p => {
                    const displayVal = unit === "sqm" ? p : sqmToSqft(p);
                    const isSelected = areaSqm === p;
                    return <button key={p} onClick={() => setAreaSqm(p)} className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${isSelected ? "bg-accent text-accent-foreground" : "bg-card border border-border text-foreground hover:border-accent/40"}`}>{displayVal.toLocaleString()}</button>;
                  })}
                </div>

                {/* Area Help Section */}
                <div className="mt-8">
                  <button onClick={() => setAreaHelpOpen(!areaHelpOpen)} className="w-full flex items-center justify-between px-5 py-4 rounded-2xl bg-card border border-border text-left hover:border-accent/40 transition-colors">
                    <div className="flex items-center gap-3">
                      <HelpCircle className="w-5 h-5 text-accent" />
                      <span className="text-sm font-semibold text-foreground">How do I calculate area?</span>
                    </div>
                    {areaHelpOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                  </button>
                  <AnimatePresence>
                    {areaHelpOpen && <motion.div initial={{
                      height: 0,
                      opacity: 0
                    }} animate={{
                      height: "auto",
                      opacity: 1
                    }} exit={{
                      height: 0,
                      opacity: 0
                    }} className="overflow-hidden">
                      <div className="px-5 py-4 mt-2 rounded-2xl bg-card border border-border space-y-3">
                        <p className="text-sm text-foreground font-medium">Simple Formula</p>
                        <p className="text-xs text-muted-foreground">
                          {unit === "sqm"
                            ? "Measure the length and width of your room in meters, then multiply them together."
                            : "Measure the length and width of your room in feet, then multiply them together."}
                        </p>
                        <div className="bg-muted rounded-xl p-4 text-center">
                          <p className="text-sm font-bold text-foreground">
                            {unit === "sqm"
                              ? "Length (m) x Width (m) = Area (sq m)"
                              : "Length (ft) x Width (ft) = Area (sq ft)"}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {unit === "sqm"
                              ? "Example: 5 m x 10 m = 50 sq m"
                              : "Example: 15 ft x 20 ft = 300 sq ft"}
                          </p>
                        </div>
                        <p className="text-xs text-muted-foreground">For irregular rooms, divide the space into rectangles, calculate each, and add them together.</p>
                        <div className="bg-muted rounded-xl p-4 flex items-center justify-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                            <Ruler className="w-5 h-5 text-accent" />
                          </div>
                          <p className="text-xs text-muted-foreground">Video tutorial coming soon</p>
                        </div>
                      </div>
                    </motion.div>}
                  </AnimatePresence>
                </div>
              </div>}

              {/* STEP 5: Price Estimate */}
              {!submitted && step === 5 && <div>
                <h3 className="font-bold text-xl md:text-2xl text-foreground mb-1.5">Price Estimate</h3>
                <p className="text-sm text-muted-foreground mb-6">
                  Estimated cost based on your {displayArea.toLocaleString()} {unit === "sqm" ? "sq m" : "sq ft"} area selection
                </p>

                {/* Installation Mode Toggle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 max-w-lg mx-auto" role="radiogroup" aria-label="Installation Option">
                  {[{
                    id: "without",
                    label: "Without Installation",
                    desc: "Material supply only"
                  }, {
                    id: "with",
                    label: "With Installation",
                    desc: "Includes installation & wastage"
                  }].map(opt => {
                    const sel = installMode === opt.id;
                    return <button key={opt.id} type="button" role="radio" aria-checked={sel} onClick={() => setInstallMode(opt.id)} className={`flex items-start gap-3 text-left rounded-2xl p-4 border transition-all shadow-sm hover:shadow-luxury ${sel ? "border-accent bg-accent/5 shadow-luxury ring-1 ring-accent/20" : "border-border bg-card hover:border-accent/30"}`}>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${sel ? "border-accent" : "border-muted-foreground/40"}`}>
                        {sel && <div className="w-2.5 h-2.5 rounded-full bg-accent" />}
                      </div>
                      <div className="min-w-0">
                        <p className={`font-bold text-sm ${sel ? "text-accent" : "text-foreground"}`}>{opt.label}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</p>
                      </div>
                    </button>;
                  })}
                </div>

                {/* Price Estimation Card */}
                <div className="bg-[hsl(var(--foreground))] text-background rounded-2xl max-w-lg mx-auto p-6 md:p-8 shadow-luxury">
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-bold text-base">Cost Breakdown</span>
                    <span className="text-[10px] border border-background/30 rounded-full px-2.5 py-1 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block" /> Transparent Pricing
                    </span>
                  </div>
                  <div className="space-y-3 text-sm mb-5">
                    <div className="flex justify-between">
                      <span className="text-background/60">Material Cost</span>
                      <span className="font-semibold">AED {Math.round(materialCost).toLocaleString()}</span>
                    </div>
                    {isWithInstallation && <>
                      <div className="flex justify-between">
                        <span className="text-background/60">Installation Charge</span>
                        <span className="font-semibold">AED {installationCost.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-background/60">Default Wastage ({wastageDefaultPercent}%)</span>
                        <span className="font-semibold">AED {defaultWastageCost.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-background/60">Special Pattern Wastage ({wastageSpecialPercent}%)</span>
                        <span className="font-semibold">AED {specialWastageCost.toLocaleString()}</span>
                      </div>
                    </>}
                    <div className="flex justify-between">
                      <span className="text-background/60">Subtotal</span>
                      <span className="font-semibold">AED {Math.round(subtotal).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-accent">
                      <span>First Order Discount (10%)</span>
                      <span className="font-semibold">- AED {discount.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-background/60">VAT (5%)</span>
                      <span className="font-semibold">AED {vat.toLocaleString()}</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center bg-background/10 rounded-xl px-4 py-3.5 mb-5">
                    <span className="font-bold text-base">Total Estimate</span>
                    <span className="font-bold text-accent text-xl">AED {totalEstimate.toLocaleString()}</span>
                  </div>
                  {/* Warranty badges */}
                  <div className="flex justify-around pt-4 border-t border-background/20">
                    {[{
                      icon: <Shield className="w-4 h-4" />,
                      label: "10 Year Warranty"
                    }, {
                      icon: <Award className="w-4 h-4" />,
                      label: "Premium Quality"
                    }, {
                      icon: <Truck className="w-4 h-4" />,
                      label: "Expert Install"
                    }].map(b => (
                      <div key={b.label} className="flex flex-col items-center gap-1.5 text-[10px] text-background/60">
                        <span className="text-accent">{b.icon}</span>{b.label}
                      </div>
                    ))}
                  </div>
                  {isWithInstallation && matchedProduct && <p className="text-[10px] text-background/60 text-center mt-3">
                    Installation & wastage based on {matchedProduct.name}
                  </p>}
                  <p className="text-[10px] text-background/40 text-center mt-4">
                    Note: Final quote based on selection & site condition.
                  </p>
                </div>
              </div>}

              {/* STEP 6: Schedule */}
              {!submitted && step === 6 && <div>
                <h3 className="font-bold text-xl md:text-2xl text-foreground mb-1.5">Schedule a Visit</h3>
                <p className="text-sm text-muted-foreground mb-8">Book a time for our floor advisor to visit you</p>

                {/* Radio selection cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6 max-w-lg mx-auto">
                  {[{
                    id: "samples",
                    label: "Order Samples with Site Visit",
                    desc: "Get physical samples delivered to your location",
                    price: "AED 49"
                  }, {
                    id: "visit",
                    label: "Schedule Visit Only",
                    desc: "Expert consultation at your space",
                    price: "AED 19"
                  }].map(opt => {
                    const sel = scheduleType === opt.id;
                    return <button key={opt.id} onClick={() => setScheduleType(opt.id)} className={`flex items-start gap-3 text-left rounded-2xl p-5 border transition-all shadow-sm hover:shadow-luxury ${sel ? "border-accent bg-accent/5 shadow-luxury ring-1 ring-accent/20" : "border-border bg-card hover:border-accent/30"}`}>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${sel ? "border-accent" : "border-muted-foreground/40"}`}>
                        {sel && <div className="w-2.5 h-2.5 rounded-full bg-accent" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className={`font-bold text-sm ${sel ? "text-accent" : "text-foreground"}`}>{opt.label}</p>
                          <span className="text-xs font-bold text-accent whitespace-nowrap">{opt.price}</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</p>
                      </div>
                    </button>;
                  })}
                </div>

                <p className="text-[10px] text-muted-foreground/70 text-center mb-6 max-w-lg mx-auto">
                  Why Cost? For mutual commitment and respect for time, refundable upon order placement.
                </p>

                <div className="max-w-lg mx-auto space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="visit-date" className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 text-muted-foreground" /> Date <span className="text-destructive">*</span></label>
                      <input id="visit-date" type="date" min={todayIso} value={scheduleData.date} onChange={e => handleScheduleChange("date", e.target.value)} onBlur={() => setTouchedFields(p => ({
                        ...p,
                        date: true
                      }))} className={`w-full px-4 py-3 rounded-xl border-2 bg-card text-foreground text-sm outline-none transition-colors ${isDateInPast ? "border-destructive focus:border-destructive" : fieldBorderClass("date", scheduleData.date)}`} />
                      {isFieldInvalid("date", scheduleData.date) && <p className="text-destructive text-[11px] mt-1">Required</p>}
                      {isDateInPast && <p className="text-destructive text-[11px] mt-1">Cannot select a past date</p>}
                    </div>
                    <div>
                      <label htmlFor="visit-time" className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-muted-foreground" /> Time (9 AM – 6 PM)</label>
                      <input id="visit-time" type="time" min={MIN_VISIT_TIME} max={MAX_VISIT_TIME} value={scheduleData.time} onChange={e => handleScheduleChange("time", e.target.value)} onBlur={() => setTouchedFields(p => ({
                        ...p,
                        time: true
                      }))} className={`w-full px-4 py-3 rounded-xl border-2 bg-card text-foreground text-sm outline-none transition-colors ${isTimeOutOfRange ? "border-destructive focus:border-destructive" : "border-border focus:border-accent"}`} />
                      {isTimeOutOfRange && <p className="text-destructive text-[11px] mt-1">Select time between 09:00 and 18:00</p>}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5"><User className="w-3.5 h-3.5 text-muted-foreground" /> Full Name <span className="text-destructive">*</span></label>
                    <input type="text" placeholder="Your name" value={scheduleData.name} onChange={e => handleScheduleChange("name", e.target.value)} onBlur={() => setTouchedFields(p => ({
                      ...p,
                      name: true
                    }))} className={`w-full px-4 py-3 rounded-xl border-2 bg-card text-foreground text-sm outline-none placeholder:text-muted-foreground transition-colors ${fieldBorderClass("name", scheduleData.name)}`} />
                    {isFieldInvalid("name", scheduleData.name) && <p className="text-destructive text-[11px] mt-1">Required</p>}
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-muted-foreground" /> Email <span className="text-destructive">*</span></label>
                    <input type="email" placeholder="your@email.com" value={scheduleData.email} onChange={e => handleScheduleChange("email", e.target.value)} onBlur={() => setTouchedFields(p => ({
                      ...p,
                      email: true
                    }))} className={`w-full px-4 py-3 rounded-xl border-2 bg-card text-foreground text-sm outline-none placeholder:text-muted-foreground transition-colors ${fieldBorderClass("email", scheduleData.email)}`} />
                    {isFieldInvalid("email", scheduleData.email) && <p className="text-destructive text-[11px] mt-1">Required</p>}
                  </div>
                  {/* Mobile Number */}
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5 text-muted-foreground" /> Mobile Number <span className="text-destructive">*</span></label>
                    <div className="flex gap-2">
                      <div className="flex items-center px-3 py-3 rounded-xl border-2 border-border bg-muted text-foreground text-sm font-semibold shrink-0">
                        +971
                      </div>
                      <input type="tel" placeholder="Enter your mobile number" value={scheduleData.phone} onChange={e => handleScheduleChange("phone", e.target.value)} onBlur={() => setTouchedFields(p => ({
                        ...p,
                        phone: true
                      }))} className={`flex-1 px-4 py-3 rounded-xl border-2 bg-card text-foreground text-sm outline-none placeholder:text-muted-foreground transition-colors ${fieldBorderClass("phone", scheduleData.phone)}`} />
                    </div>
                    {isFieldInvalid("phone", scheduleData.phone) && <p className="text-destructive text-[11px] mt-1">Mobile number is required</p>}
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-muted-foreground" /> Address</label>
                    <input type="text" placeholder="Your address in Dubai" value={scheduleData.address} onChange={e => handleScheduleChange("address", e.target.value)} className="w-full px-4 py-3 rounded-xl border-2 border-border bg-card text-foreground text-sm focus:border-accent outline-none placeholder:text-muted-foreground transition-colors" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5"><Home className="w-3.5 h-3.5 text-muted-foreground" /> Unit / Villa / Apartment</label>
                    <input type="text" placeholder="e.g. Villa 12, Apt 304" value={scheduleData.unit} onChange={e => handleScheduleChange("unit", e.target.value)} className="w-full px-4 py-3 rounded-xl border-2 border-border bg-card text-foreground text-sm focus:border-accent outline-none placeholder:text-muted-foreground transition-colors" />
                  </div>
                </div>
              </div>}

              {/* Summary & Thank You (shown after Step 6 Confirm) */}
              {submitted && <div>
                <div className="text-center mb-8">
                  <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4 shadow-md">
                    <CheckCircle2 className="w-8 h-8 text-green-600" />
                  </div>
                  <h3 className="font-bold text-xl md:text-2xl text-foreground mb-1">Thank You!</h3>
                  <p className="text-sm text-muted-foreground">
                    Your request has been confirmed. Our flooring expert will reach out shortly.
                  </p>
                </div>

                {/* Summary */}
                <div className="bg-card border border-border rounded-2xl p-5 mb-4 max-w-lg mx-auto">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">Your Summary</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div><span className="text-muted-foreground">Category:</span> <span className="font-bold text-foreground">{config.categoryName}</span></div>
                    {shade && <div><span className="text-muted-foreground">Type:</span> <span className="font-bold text-foreground">{shade.name}</span></div>}
                    {selectedPattern && <div><span className="text-muted-foreground">Pattern:</span> <span className="font-bold text-foreground">{selectedPattern.name}</span></div>}
                    {selectedShadeOption && <div><span className="text-muted-foreground">Product:</span> <span className="font-bold text-foreground">{selectedShadeOption}</span></div>}
                    <div><span className="text-muted-foreground">Area:</span> <span className="font-bold text-foreground">{displayArea.toLocaleString()} {unit === "sqm" ? "sq m" : "sq ft"}</span></div>
                    <div><span className="text-muted-foreground">Installation:</span> <span className="font-bold text-foreground">{isWithInstallation ? "With Installation" : "Without Installation"}</span></div>
                    <div><span className="text-muted-foreground">Visit Type:</span> <span className="font-bold text-foreground">{scheduleType === "samples" ? "Order Samples with Site Visit" : "Schedule Visit Only"}</span></div>
                    {scheduleData.date && <div><span className="text-muted-foreground">Date:</span> <span className="font-bold text-foreground">{scheduleData.date}</span></div>}
                    {scheduleData.time && <div><span className="text-muted-foreground">Time:</span> <span className="font-bold text-foreground">{scheduleData.time}</span></div>}
                    {scheduleData.name && <div><span className="text-muted-foreground">Name:</span> <span className="font-bold text-foreground">{scheduleData.name}</span></div>}
                    {scheduleData.phone && <div><span className="text-muted-foreground">Mobile:</span> <span className="font-bold text-foreground">+971 {scheduleData.phone}</span></div>}
                    {scheduleData.email && <div className="sm:col-span-2"><span className="text-muted-foreground">Email:</span> <span className="font-bold text-foreground">{scheduleData.email}</span></div>}
                    {scheduleData.address && <div className="sm:col-span-2"><span className="text-muted-foreground">Address:</span> <span className="font-bold text-foreground">{scheduleData.address}{scheduleData.unit ? `, ${scheduleData.unit}` : ""}</span></div>}
                  </div>
                </div>

                {/* Price breakdown */}
                <div className="bg-card border border-border rounded-2xl p-5 mb-4 max-w-lg mx-auto">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between"><span className="text-muted-foreground">Material Cost</span><span className="font-semibold text-foreground">AED {Math.round(materialCost).toLocaleString()}</span></div>
                    {isWithInstallation && <>
                      <div className="flex justify-between"><span className="text-muted-foreground">Installation Charge</span><span className="font-semibold text-foreground">AED {installationCost.toLocaleString()}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Default Wastage ({wastageDefaultPercent}%)</span><span className="font-semibold text-foreground">AED {defaultWastageCost.toLocaleString()}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Special Pattern Wastage ({wastageSpecialPercent}%)</span><span className="font-semibold text-foreground">AED {specialWastageCost.toLocaleString()}</span></div>
                    </>}
                    <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="font-semibold text-foreground">AED {Math.round(subtotal).toLocaleString()}</span></div>
                    <div className="flex justify-between text-accent"><span>First Order Discount (10%)</span><span className="font-semibold">- AED {discount.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">VAT (5%)</span><span className="font-semibold text-foreground">AED {vat.toLocaleString()}</span></div>
                    <div className="border-t border-border pt-2 flex justify-between items-center">
                      <span className="font-bold text-foreground">Total Estimate</span>
                      <span className="font-bold text-accent text-lg">AED {totalEstimate.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Feature badges */}
                <div className="flex justify-center gap-6 mb-4 max-w-lg mx-auto">
                  {[{
                    icon: <Shield className="w-5 h-5" />,
                    label: "10 Year Warranty"
                  }, {
                    icon: <Award className="w-5 h-5" />,
                    label: "Premium Quality"
                  }, {
                    icon: <Truck className="w-5 h-5" />,
                    label: "Expert Installation"
                  }].map(b => <div key={b.label} className="flex flex-col items-center gap-1.5 text-[10px] text-muted-foreground font-medium">
                    <span className="text-accent">{b.icon}</span>{b.label}
                  </div>)}
                </div>

                <p className="text-[11px] text-muted-foreground text-center mb-6 max-w-lg mx-auto">Note: Final quote based on selection & site condition.</p>

                <div className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto">
                  <button onClick={() => navigate("/products")} className="flex-1 py-4 rounded-xl border-2 border-border text-foreground font-bold text-sm hover:bg-muted transition-colors flex items-center justify-center gap-2">
                    Browse Products
                  </button>
                  <button onClick={() => navigate("/")} className="flex-1 py-4 rounded-xl bg-accent text-accent-foreground font-bold text-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2">
                    Back to Home
                  </button>
                </div>
              </div>}
            </motion.div>
          </AnimatePresence>

          {/* ═══ CONSULT FLOORING ADVISER ═══ */}
          <div className="mt-8">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 p-4 rounded-2xl bg-card border border-border hover:border-accent/40 transition-colors">
              <div className="w-11 h-11 rounded-xl bg-[#25D366]/10 flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5 text-[#25D366]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">New to Flooring?</p>
                <p className="text-sm font-bold text-foreground">Consult a Flooring Adviser</p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </a>
          </div>
        </div>

        {/* Desktop Navigation */}
        {!submitted && <div className="hidden lg:flex items-center justify-between mt-8">
          <button onClick={handleBack} className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
            Back
          </button>
          <button onClick={handleNext} disabled={!canNext()} className={`flex items-center gap-2 px-8 py-3 rounded-2xl text-sm font-semibold transition-all ${canNext() ? "bg-accent text-accent-foreground hover:opacity-90 shadow-lg" : "bg-muted text-muted-foreground cursor-not-allowed"}`}>
            {nextButtonLabel} <ArrowRight className="w-4 h-4" />
          </button>
        </div>}
      </div>

      {/* Desktop Sticky Estimate Panel */}
      <div className="hidden lg:block sticky top-24 mt-4">
        <div className="bg-[hsl(var(--foreground))] text-background rounded-2xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-base">Price Estimate</h3>
            <span className="text-[10px] border border-background/30 rounded-full px-2.5 py-1 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block" /> Transparent Pricing
            </span>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-background/60">Material Cost</span><span className="font-semibold">AED {Math.round(materialCost).toLocaleString()}</span></div>
            {isWithInstallation && <>
              <div className="flex justify-between"><span className="text-background/60">Installation Charge</span><span className="font-semibold">AED {installationCost.toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-background/60">Default Wastage ({wastageDefaultPercent}%)</span><span className="font-semibold">AED {defaultWastageCost.toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-background/60">Special Pattern Wastage ({wastageSpecialPercent}%)</span><span className="font-semibold">AED {specialWastageCost.toLocaleString()}</span></div>
            </>}
            <div className="flex justify-between"><span className="text-background/60">Subtotal</span><span className="font-semibold">AED {Math.round(subtotal).toLocaleString()}</span></div>
            <div className="flex justify-between text-accent"><span>First Order (10% Off)</span><span className="font-semibold">- AED {discount.toLocaleString()}</span></div>
            <div className="flex justify-between"><span className="text-background/60">VAT (5%)</span><span className="font-semibold">AED {vat.toLocaleString()}</span></div>
            <div className="border-t border-background/20 pt-3">
              <div className="flex justify-between items-center bg-background/10 rounded-xl px-4 py-3">
                <span className="font-bold text-sm">Total Estimate</span>
                <span className="font-bold text-accent text-xl">AED {totalEstimate.toLocaleString()}</span>
              </div>
            </div>
          </div>
          {/* Badges */}
          <div className="mt-6 pt-5 border-t border-background/20 flex justify-around">
            {[{
              icon: <Shield className="w-5 h-5" />,
              label: "10 Year Warranty"
            }, {
              icon: <Award className="w-5 h-5" />,
              label: "Premium Quality"
            }, {
              icon: <Truck className="w-5 h-5" />,
              label: "Expert Install"
            }].map(badge => <div key={badge.label} className="flex flex-col items-center gap-1.5 text-[10px] text-background/60">
              <span className="text-accent">{badge.icon}</span>{badge.label}
            </div>)}
          </div>
          <p className="text-[10px] text-background/40 text-center mt-4">Note: Final quote based on selection & site condition.</p>
        </div>
      </div>
    </div>

    {/* Mobile Bottom Navigation */}
    {!submitted && <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-md border-t border-border px-5 py-3.5 flex items-center justify-between z-50 safe-area-bottom shadow-[0_-4px_20px_-4px_hsl(220_15%_15%/0.08)]">
      <button onClick={handleBack} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
        Back
      </button>
      <button onClick={handleNext} disabled={!canNext()} className={`flex items-center gap-2 px-7 py-3 rounded-2xl text-sm font-semibold transition-all ${canNext() ? "bg-accent text-accent-foreground hover:opacity-90 shadow-lg" : "bg-muted text-muted-foreground cursor-not-allowed"}`}>
        {nextButtonLabel} <ArrowRight className="w-4 h-4" />
      </button>
    </div>}
  </main>;
};
export default CategoryCalculator;