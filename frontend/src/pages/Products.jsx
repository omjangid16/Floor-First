import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  ShoppingCart,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  Shield,
  Award,
  Wrench,
  RefreshCw,
} from "lucide-react";
import { flooringTypes } from "@/data/products";
import { useCart } from "@/contexts/CartContext";
import { useToast } from "@/hooks/use-toast";
import SearchAutocomplete from "@/components/SearchAutocomplete";
import ProductCard from "@/components/ProductCard";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  useProductsQuery,
  useCategoriesQuery,
  TYPE_IMAGES,
  resolveProductImage,
} from "@/hooks/useCatalog";

const trafficLevels = ["Low", "Medium", "High", "Very High"];
const spaceOptions = ["residential", "commercial", "industrial", "hospitality", "retail", "sports"];
const sortOptions = [
  { value: "popular", label: "Popular" },
  { value: "featured", label: "Featured" },
  { value: "name", label: "Name A–Z" },
  { value: "price-low", label: "Price: Low → High" },
  { value: "price-high", label: "Price: High → Low" },
  { value: "new", label: "Newest" },
];

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const typeFilter = searchParams.get("type") || "";
  const subFilter = searchParams.get("sub") || "";
  const spaceFilter = searchParams.get("space") || "";
  const budgetFilter = searchParams.get("budget") || "";
  const searchFromUrl = searchParams.get("search") || "";

  const [search, setSearch] = useState(searchFromUrl);
  const [debouncedSearch, setDebouncedSearch] = useState(searchFromUrl);
  const [selectedType, setSelectedType] = useState(typeFilter);
  const [selectedSub, setSelectedSub] = useState(subFilter);
  const [sortBy, setSortBy] = useState("popular");
  const [selectedTraffic, setSelectedTraffic] = useState("");
  const [selectedSpace, setSelectedSpace] = useState(spaceFilter);
  const [selectedBudget, setSelectedBudget] = useState(budgetFilter);
  const [showFilters, setShowFilters] = useState(false);
  const [previewProduct, setPreviewProduct] = useState(null);
  const typeChipsRef = useRef(null);
  const [canScrollTypesLeft, setCanScrollTypesLeft] = useState(false);
  const [canScrollTypesRight, setCanScrollTypesRight] = useState(false);

  const { addToCart } = useCart();
  const { toast } = useToast();

  useEffect(() => {
    setSelectedType(searchParams.get("type") || "");
    setSelectedSub(searchParams.get("sub") || "");
    setSelectedSpace(searchParams.get("space") || "");
    setSelectedBudget(searchParams.get("budget") || "");
    setSearch(searchParams.get("search") || "");
  }, [searchParams]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const currentSearch = searchParams.get("search") || "";
    if (search !== currentSearch) {
      const newParams = new URLSearchParams(searchParams);
      if (search) newParams.set("search", search);
      else newParams.delete("search");
      setSearchParams(newParams, { replace: true });
    }
  }, [search]);

  const { data: categoriesData } = useCategoriesQuery();
  const dynamicTypes = useMemo(() => {
    const tree = categoriesData?.categories;
    if (Array.isArray(tree) && tree.length > 0) {
      return tree.map((c) => ({
        id: c.legacyId || c.slug,
        name: c.name,
        slug: c.slug,
        badge: c.badge || c.categoryGroup || "",
        description: c.description || "",
        subtypes: (c.subcategories || []).map((s) => s.name),
        bestFor: c.bestFor || [],
        image: c.image || TYPE_IMAGES[c.legacyId || c.slug] || TYPE_IMAGES.tile,
      }));
    }
    return flooringTypes.map((t) => ({ ...t, image: TYPE_IMAGES[t.id] || TYPE_IMAGES.tile }));
  }, [categoriesData]);

  const {
    data: productsData,
    isLoading,
    isError,
    refetch,
  } = useProductsQuery({
    type: selectedType,
    sub: selectedSub,
    space: selectedSpace,
    traffic: selectedTraffic,
    budget: selectedBudget,
    search: debouncedSearch,
    sort: sortBy,
    limit: 200,
  });

  const filtered = useMemo(() => {
    return Array.isArray(productsData) ? productsData : productsData?.products || [];
  }, [productsData]);

  const updateTypeScrollButtons = useCallback(() => {
    const el = typeChipsRef.current;
    if (!el) return;
    setCanScrollTypesLeft(el.scrollLeft > 4);
    setCanScrollTypesRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateTypeScrollButtons();
    const rafId = requestAnimationFrame(updateTypeScrollButtons);
    window.addEventListener("resize", updateTypeScrollButtons);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateTypeScrollButtons);
    };
  }, [dynamicTypes.length, updateTypeScrollButtons]);

  const scrollTypeChips = (direction) => {
    const el = typeChipsRef.current;
    if (!el) return;
    const offset = direction * 280;
    if (typeof el.scrollBy === "function") {
      el.scrollBy({ left: offset, behavior: "smooth" });
    } else {
      el.scrollLeft += offset;
    }
    updateTypeScrollButtons();
  };

  const activeType = dynamicTypes.find((t) => t.id === selectedType);

  const handleAddToCart = (product) => {
    if (!product.inStock || product.availabilityStatus === "Out of Stock" || product.isDiscontinued) {
      toast({
        title: "Unavailable",
        description: `${product.name} is currently ${product.availabilityStatus || "unavailable"}.`,
        variant: "destructive",
      });
      return;
    }
    addToCart(product, 10, false);
    toast({
      title: "Added to Cart",
      description: `${product.name} added (10 ${product.pricingUnit || "sqft"}).`,
    });
  };

  const activeFilterCount = [
    selectedTraffic,
    selectedSpace,
    selectedSub,
    selectedBudget,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSelectedTraffic("");
    setSelectedSpace("");
    setSelectedSub("");
    setSelectedBudget("");
    setSearch("");
    setSearchParams(selectedType ? { type: selectedType } : {});
  };

  return (
    <main className="min-h-screen bg-background pb-24 lg:pb-0">
      {/* Hero Header */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 gradient-walnut" />
        <div className="relative container-luxury py-8 sm:py-12 lg:py-16">
          <div className="flex items-center gap-1.5 text-[11px] text-primary-foreground/40 mb-4">
            <Link to="/" className="hover:text-primary-foreground/70 transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-primary-foreground/70 font-medium">
              {activeType ? activeType.name : "Products"}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-primary-foreground leading-tight">
            {activeType ? activeType.name : "Premium Flooring"}
          </h1>
          <p className="text-primary-foreground/50 text-sm sm:text-base mt-2 max-w-xl leading-relaxed">
            {activeType
              ? `${activeType.description}${activeType.bestFor?.length ? ` Best for: ${activeType.bestFor.join(", ")}.` : ""}`
              : "Curated collections for every space and style."}
          </p>

          {activeType?.subtypes?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-4">
              {activeType.subtypes.map((sub) => (
                <span
                  key={sub}
                  className="text-[10px] sm:text-xs bg-primary-foreground/10 text-primary-foreground/70 px-2.5 py-1 rounded-full font-medium"
                >
                  {sub}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Type Chips */}
      <div className="container-luxury pt-5 pb-4">
        <div className="flex items-center gap-2">
          {canScrollTypesLeft && (
            <button
              type="button"
              onClick={() => scrollTypeChips(-1)}
              aria-label="Scroll flooring types left"
              className="hidden sm:flex shrink-0 w-8 h-8 rounded-full bg-card border border-border shadow-sm items-center justify-center text-foreground hover:border-accent/50 hover:text-accent transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div
            ref={typeChipsRef}
            onScroll={updateTypeScrollButtons}
            className="flex-1 min-w-0 flex gap-2 overflow-x-auto scrollbar-hide py-0.5 scroll-smooth"
          >
            <button
              onClick={() => {
                setSelectedType("");
                setSelectedSub("");
              }}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                !selectedType
                  ? "bg-foreground text-background shadow-md"
                  : "bg-card text-foreground border border-border hover:border-accent/40"
              }`}
            >
              All
            </button>
            {dynamicTypes.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setSelectedType(selectedType === t.id ? "" : t.id);
                  setSelectedSub("");
                }}
                className={`shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  selectedType === t.id
                    ? "bg-foreground text-background shadow-md"
                    : "bg-card text-foreground border border-border hover:border-accent/40"
                }`}
              >
                <img
                  src={t.image || TYPE_IMAGES[t.id] || TYPE_IMAGES.tile}
                  alt={t.name}
                  className="w-6 h-6 rounded-lg object-cover"
                />
                {t.name}
              </button>
            ))}
          </div>
          {canScrollTypesRight && (
            <button
              type="button"
              onClick={() => scrollTypeChips(1)}
              aria-label="Scroll flooring types right"
              className="flex shrink-0 w-8 h-8 rounded-full bg-card border border-border shadow-sm items-center justify-center text-foreground hover:border-accent/50 hover:text-accent transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="container-luxury">
        {/* Search & Controls */}
        <div className="space-y-3 mb-4">
          <SearchAutocomplete
            value={search}
            onChange={setSearch}
            onSubmit={(q) => setSearch(q)}
            placeholder="Search products, SKU, material..."
          />

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="appearance-none px-3 pr-8 py-2 rounded-xl border border-border bg-card text-xs font-medium text-foreground focus:ring-2 focus:ring-accent/30 outline-none cursor-pointer"
              >
                {sortOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronRight className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground rotate-90 pointer-events-none" />
            </div>

            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                showFilters || activeFilterCount > 0
                  ? "bg-accent text-accent-foreground shadow-md"
                  : "bg-card text-foreground border border-border hover:border-accent/40"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Filters</span>
              {activeFilterCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-background text-foreground text-[10px] flex items-center justify-center font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {selectedSub && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent/10 text-accent text-xs font-semibold">
                {selectedSub.replace(/-/g, " ")}
                <button onClick={() => setSelectedSub("")}>
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
        </div>

        {/* Expanded Filters */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden mb-4"
            >
              <div className="bg-card rounded-2xl border border-border p-4 sm:p-5 shadow-luxury space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">Refine Results</h3>
                  {activeFilterCount > 0 && (
                    <button
                      onClick={clearFilters}
                      className="text-[11px] text-accent font-semibold hover:underline flex items-center gap-1"
                    >
                      <X className="w-3 h-3" /> Clear all
                    </button>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    Traffic Level
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {trafficLevels.map((t) => (
                      <button
                        key={t}
                        onClick={() => setSelectedTraffic(selectedTraffic === t ? "" : t)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                          selectedTraffic === t
                            ? "bg-foreground text-background"
                            : "bg-secondary text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    Space Type
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {spaceOptions.map((s) => (
                      <button
                        key={s}
                        onClick={() => setSelectedSpace(selectedSpace === s ? "" : s)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                          selectedSpace === s
                            ? "bg-foreground text-background"
                            : "bg-secondary text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Results Count */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">{filtered.length}</span> products
            {activeFilterCount > 0 && (
              <span className="text-accent ml-1">
                · {activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""}
              </span>
            )}
          </p>
        </div>

        {/* Loading State */}
        {isLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-72 rounded-2xl bg-card border border-border animate-pulse" />
            ))}
          </div>
        ) : isError ? (
          <div className="text-center py-16 bg-card border border-border rounded-2xl">
            <p className="text-base font-bold text-foreground mb-2">Could not load products</p>
            <button
              onClick={() => refetch()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Try Again
            </button>
          </div>
        ) : (
          <>
            {/* Product Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
              {filtered.map((product, i) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={i}
                  onQuickView={setPreviewProduct}
                  onAddToCart={handleAddToCart}
                />
              ))}
            </div>

            {filtered.length === 0 && (
              <div className="text-center py-16 sm:py-20">
                <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                  <Search className="w-6 h-6 text-muted-foreground" />
                </div>
                <p className="text-lg font-bold text-foreground mb-1">No products found</p>
                <p className="text-sm text-muted-foreground mb-5">
                  Try adjusting your filters or search query.
                </p>
                <button
                  onClick={clearFilters}
                  className="gradient-accent text-accent-foreground px-5 py-2.5 rounded-xl font-semibold text-xs hover:opacity-90 transition-opacity"
                >
                  Clear All Filters
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Quick Preview Modal */}
      <Dialog open={!!previewProduct} onOpenChange={(open) => !open && setPreviewProduct(null)}>
        <DialogContent className="max-w-lg sm:max-w-xl p-0 rounded-2xl overflow-hidden border-border">
          {previewProduct && (
            <>
              <div className="relative aspect-[16/10] overflow-hidden">
                <img
                  src={resolveProductImage(previewProduct)}
                  alt={previewProduct.name}
                  className="w-full h-full object-cover"
                />
                {previewProduct.badge && (
                  <span className="absolute top-3 left-3 gradient-accent text-accent-foreground text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-md">
                    {previewProduct.badge}
                  </span>
                )}
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <div>
                  <DialogDescription className="text-[10px] text-accent font-bold uppercase tracking-[0.15em] mb-1">
                    {previewProduct.category} · {previewProduct.sku}
                  </DialogDescription>
                  <DialogTitle className="text-lg sm:text-xl font-bold text-foreground leading-tight">
                    {previewProduct.websiteDisplayName || previewProduct.name}
                  </DialogTitle>
                  <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed line-clamp-2">
                    {previewProduct.description}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Material", value: previewProduct.material || "—" },
                    { label: "Finish", value: previewProduct.finish || "—" },
                    { label: "Warranty", value: previewProduct.warranty || "—" },
                  ].map((spec) => (
                    <div key={spec.label} className="bg-secondary rounded-xl p-2.5 text-center">
                      <p className="text-[9px] text-muted-foreground uppercase tracking-wider font-medium">
                        {spec.label}
                      </p>
                      <p className="text-[11px] font-bold text-foreground mt-0.5 truncate">
                        {spec.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  {[
                    { label: "Durability", score: previewProduct.durabilityScore || 8, icon: Shield },
                    { label: "Maintenance", score: previewProduct.maintenanceScore || 8, icon: Wrench },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2.5">
                      <item.icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="text-[11px] font-medium text-foreground w-20 shrink-0">
                        {item.label}
                      </span>
                      <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${item.score * 10}%` }}
                          transition={{ duration: 0.6, ease: "easeOut" }}
                          className="h-full rounded-full gradient-accent"
                        />
                      </div>
                      <span className="text-[10px] font-bold text-foreground w-8 text-right">
                        {item.score}/10
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { icon: Shield, text: "Genuine" },
                    { icon: Award, text: previewProduct.availabilityStatus || "In Stock" },
                    { icon: Wrench, text: "Expert Install" },
                  ].map((badge) => (
                    <div
                      key={badge.text}
                      className="flex items-center gap-1 bg-secondary rounded-lg px-2 py-1"
                    >
                      <badge.icon className="w-3 h-3 text-accent" />
                      <span className="text-[9px] font-semibold text-foreground">{badge.text}</span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <div className="flex-1">
                    <span className="text-xl font-bold text-foreground">
                      {previewProduct.currency || "AED"}{" "}
                      {previewProduct.sellingPrice ?? previewProduct.pricePerSqft}
                    </span>
                    <span className="text-xs text-muted-foreground ml-1">
                      /{previewProduct.pricingUnit || "sqft"}
                    </span>
                  </div>
                  <button
                    disabled={!previewProduct.inStock}
                    onClick={() => {
                      handleAddToCart(previewProduct);
                      setPreviewProduct(null);
                    }}
                    className="gradient-accent text-accent-foreground px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity shadow-sm disabled:opacity-40"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    Add to Cart
                  </button>
                  <button
                    onClick={() => {
                      setPreviewProduct(null);
                      navigate(`/products/${previewProduct.id}`);
                    }}
                    className="bg-foreground text-background px-4 py-2.5 rounded-xl text-xs font-bold hover:opacity-90 transition-opacity"
                  >
                    Full Details
                  </button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
};

export default Products;
