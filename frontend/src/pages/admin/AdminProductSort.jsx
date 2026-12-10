import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  ExternalLink,
  GripVertical,
  Loader2,
  Package,
  Search,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { formatProductPrice, invalidateCatalogQueries, resolveProductImage } from "@/hooks/useCatalog";
import { formatSqmDisplayPrice } from "@/lib/pricing";
import { useToast } from "@/hooks/use-toast";

const getProductKey = (product) => String(product?.id || product?._id || product?.sku || "");

const reorderAndReindex = (list, sourceKey, targetKey) => {
  const fromIdx = list.findIndex((item) => getProductKey(item) === sourceKey);
  const toIdx = list.findIndex((item) => getProductKey(item) === targetKey);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return list;

  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next.map((item, idx) => ({
    ...item,
    websiteSortOrder: idx + 1,
  }));
};

const withSequentialSortOrders = (list) =>
  list.map((item, idx) => ({
    ...item,
    websiteSortOrder: idx + 1,
  }));

const AdminProductSort = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [orderedProducts, setOrderedProducts] = useState([]);
  const [draggedKey, setDraggedKey] = useState(null);
  const [dragOverKey, setDragOverKey] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error

  const latestOrderRef = useRef([]);
  const preDragSnapshotRef = useRef(null);
  const lastCommittedOrderRef = useRef([]);
  const liveMovedDuringDragRef = useRef(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-products-sort-order"],
    queryFn: () => adminApi.getSortableProducts(),
  });

  useEffect(() => {
    const incoming = data?.products;
    if (!Array.isArray(incoming)) return;
    const normalized = withSequentialSortOrders(incoming);
    setOrderedProducts(normalized);
    const keys = normalized.map(getProductKey);
    latestOrderRef.current = keys;
    lastCommittedOrderRef.current = keys;
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: (orderedIds) => adminApi.reorderWebsiteProducts(orderedIds),
    onMutate: () => {
      setSaveState("saving");
    },
    onSuccess: (res, submittedIds) => {
      lastCommittedOrderRef.current = submittedIds;
      const isCurrent =
        latestOrderRef.current.length === submittedIds.length &&
        latestOrderRef.current.every((k, idx) => k === submittedIds[idx]);

      if (isCurrent && Array.isArray(res?.products)) {
        setOrderedProducts(res.products);
      }

      setSaveState("saved");
      invalidateCatalogQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      queryClient.invalidateQueries({ queryKey: ["admin-product"] });
    },
    onError: (err) => {
      setSaveState("error");
      if (preDragSnapshotRef.current) {
        setOrderedProducts(preDragSnapshotRef.current);
        latestOrderRef.current = preDragSnapshotRef.current.map(getProductKey);
      }
      toast({
        title: "Failed to save sort order",
        description: err?.message || "Please try dragging the product again.",
        variant: "destructive",
      });
    },
  });

  const commitOrder = (nextList, previousSnapshot = null) => {
    const nextKeys = nextList.map(getProductKey);
    const prevCommitted = lastCommittedOrderRef.current;
    const unchanged =
      nextKeys.length === prevCommitted.length &&
      nextKeys.every((key, idx) => key === prevCommitted[idx]);
    if (unchanged) {
      setSaveState("saved");
      return;
    }

    if (previousSnapshot) {
      preDragSnapshotRef.current = previousSnapshot;
    }
    latestOrderRef.current = nextKeys;
    saveMutation.mutate(nextKeys);
  };

  const applyLiveMove = (sourceKey, targetKey) => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return;
    setOrderedProducts((prev) => {
      const next = reorderAndReindex(prev, sourceKey, targetKey);
      latestOrderRef.current = next.map(getProductKey);
      return next;
    });
  };

  const handleStepMove = (productKey, delta) => {
    const idx = orderedProducts.findIndex((p) => getProductKey(p) === productKey);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= orderedProducts.length) return;

    const targetKey = getProductKey(orderedProducts[targetIdx]);
    const snapshot = orderedProducts;
    const next = reorderAndReindex(orderedProducts, productKey, targetKey);
    setOrderedProducts(next);
    commitOrder(next, snapshot);
  };

  const flooringTypes = useMemo(() => {
    const set = new Set();
    orderedProducts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [orderedProducts]);

  const visibleProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return orderedProducts.filter((p) => {
      if (typeFilter && p.category !== typeFilter) return false;
      if (!q) return true;
      const hay = `${p.websiteDisplayName || ""} ${p.name || ""} ${p.sku || ""} ${p.category || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [orderedProducts, searchTerm, typeFilter]);

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-card rounded-2xl border border-border p-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-foreground">
              Drag &amp; Drop Website Product Sorting
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent/10 text-accent">
              {orderedProducts.length} Products
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Drag any card to a new position. Website Sort Order numbers (#1, #2, ...) update and save to the live storefront automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {saveState === "saving" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-amber-500/10 text-amber-700">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Saving order...
            </span>
          )}
          {saveState === "saved" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-500/10 text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Saved · Live on website
            </span>
          )}
          {saveState === "idle" && orderedProducts.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-muted text-muted-foreground">
              <ArrowUpDown className="w-3.5 h-3.5" />
              Ready to reorder
            </span>
          )}

          <Link
            to="/products"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border text-xs font-medium text-foreground hover:bg-muted transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Storefront
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-2xl border border-border p-3 shadow-sm flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter cards by product name, SKU, or flooring type..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by Flooring Type"
          className="h-9 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/30"
        >
          <option value="">All Flooring Types ({orderedProducts.length})</option>
          {flooringTypes.map((typeName) => (
            <option key={typeName} value={typeName}>
              {typeName}
            </option>
          ))}
        </select>
      </div>

      {/* Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-52 rounded-2xl bg-card border border-border animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="bg-card rounded-2xl border border-destructive/30 p-8 text-center space-y-3">
          <p className="text-sm font-medium text-destructive">Failed to load products for sorting.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 rounded-xl bg-accent text-accent-foreground text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      ) : visibleProducts.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-10 text-center space-y-2">
          <Package className="w-8 h-8 text-muted-foreground mx-auto" />
          <p className="text-sm font-semibold text-foreground">No matching products found</p>
          <p className="text-xs text-muted-foreground">Try clearing your search or flooring type filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
          {visibleProducts.map((product) => {
            const key = getProductKey(product);
            const isDragging = draggedKey === key;
            const isDragTarget = dragOverKey === key && draggedKey !== key;
            const globalIdx = orderedProducts.findIndex((p) => getProductKey(p) === key);
            const imgSrc = resolveProductImage(product);
            const priceInfo = formatSqmDisplayPrice(formatProductPrice(product));
            const title = product.websiteDisplayName || product.name;

            return (
              <div
                key={key}
                data-testid={`sort-card-${key}`}
                data-sort-order={product.websiteSortOrder}
                draggable
                onDragStart={(e) => {
                  preDragSnapshotRef.current = orderedProducts;
                  liveMovedDuringDragRef.current = false;
                  setDraggedKey(key);
                  setDragOverKey(null);
                  if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", key);
                  }
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  const source = draggedKey || e.dataTransfer?.getData("text/plain");
                  if (source && source !== key) {
                    liveMovedDuringDragRef.current = true;
                    setDragOverKey(key);
                    applyLiveMove(source, key);
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                  if (draggedKey && draggedKey !== key) {
                    setDragOverKey(key);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const source = draggedKey || e.dataTransfer?.getData("text/plain");
                  if (!liveMovedDuringDragRef.current && source && source !== key) {
                    const next = reorderAndReindex(orderedProducts, source, key);
                    setOrderedProducts(next);
                    commitOrder(next, preDragSnapshotRef.current || orderedProducts);
                  } else if (draggedKey) {
                    commitOrder(orderedProducts, preDragSnapshotRef.current);
                  }
                  liveMovedDuringDragRef.current = false;
                  setDraggedKey(null);
                  setDragOverKey(null);
                }}
                onDragEnd={() => {
                  if (draggedKey) {
                    commitOrder(orderedProducts, preDragSnapshotRef.current);
                  }
                  liveMovedDuringDragRef.current = false;
                  setDraggedKey(null);
                  setDragOverKey(null);
                }}
                className={`group rounded-2xl border bg-card overflow-hidden transition-all select-none cursor-grab active:cursor-grabbing flex flex-col ${
                  isDragging
                    ? "opacity-60 scale-[0.98] border-accent ring-2 ring-accent/40 shadow-lg"
                    : isDragTarget
                    ? "border-accent ring-2 ring-accent/30 shadow-md"
                    : "border-border hover:border-accent/50 shadow-sm hover:shadow-md"
                }`}
              >
                {/* Sort Number + Drag Grip Header */}
                <div className="px-2.5 py-2 border-b border-border/60 bg-muted/30 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <GripVertical className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span
                      data-testid={`sort-badge-${key}`}
                      className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-bold bg-accent text-accent-foreground shadow-sm"
                    >
                      #{product.websiteSortOrder}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStepMove(key, -1);
                      }}
                      disabled={globalIdx <= 0}
                      aria-label={`Move ${title} earlier`}
                      title="Move earlier"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStepMove(key, 1);
                      }}
                      disabled={globalIdx < 0 || globalIdx >= orderedProducts.length - 1}
                      aria-label={`Move ${title} later`}
                      title="Move later"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Compact Thumbnail */}
                <div className="relative aspect-[4/3] bg-muted overflow-hidden">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={title}
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <Package className="w-6 h-6" />
                    </div>
                  )}
                  <span
                    className={`absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[9px] font-semibold backdrop-blur-sm ${
                      product.isVisible === false
                        ? "bg-black/70 text-white"
                        : "bg-emerald-600/90 text-white"
                    }`}
                  >
                    {product.isVisible === false ? "Hidden" : "Live"}
                  </span>
                </div>

                {/* Compact Product Summary */}
                <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                  <div>
                    <p className="text-xs font-semibold text-foreground line-clamp-2 leading-snug">
                      {title}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                      {product.category || product.type || "Flooring"}
                    </p>
                  </div>
                  <div className="pt-1 border-t border-border/50 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-foreground">
                      {priceInfo.currency} {priceInfo.price.toLocaleString()}
                      <span className="text-[9px] font-normal text-muted-foreground">
                        /{priceInfo.unit}
                      </span>
                    </span>
                    <span className="text-[9px] font-mono text-muted-foreground truncate max-w-[78px]">
                      {product.sku}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminProductSort;
