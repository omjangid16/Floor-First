import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Plus,
  Flame,
  Sparkles,
  Eye,
  EyeOff,
  Pencil,
  Copy,
  Archive,
  RotateCcw,
  Trash2,
  Download,
  ChevronLeft,
  ChevronRight,
  Package,
  X,
  CheckSquare,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { resolveProductImage, invalidateCatalogQueries } from "@/hooks/useCatalog";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const AVAILABILITY_OPTIONS = [
  "In Stock",
  "Low Stock",
  "Out of Stock",
  "Made to Order",
  "Pre-Order",
  "Discontinued",
  "On Request",
];

const STATUS_OPTIONS = ["Active", "Draft", "Inactive", "Discontinued"];

const AdminProducts = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [searchInput, setSearchInput] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchInput);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [typeFilter, setTypeFilter] = useState(searchParams.get("type") || "");
  const [availabilityFilter, setAvailabilityFilter] = useState(searchParams.get("availability") || "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [popularFilter, setPopularFilter] = useState(searchParams.get("popular") || "");
  const [featuredFilter, setFeaturedFilter] = useState(searchParams.get("featured") || "");
  const [visibilityFilter, setVisibilityFilter] = useState(searchParams.get("visibility") || "");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sortBy, setSortBy] = useState("updatedAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmState, setConfirmState] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryParams = {
    page,
    limit,
    search: debouncedSearch,
    type: typeFilter,
    availability: availabilityFilter,
    status: statusFilter,
    popular: popularFilter,
    featured: featuredFilter,
    visibility: visibilityFilter,
    includeArchived: includeArchived ? "true" : "false",
    sortBy,
    sortOrder,
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin-products", queryParams],
    queryFn: () => adminApi.getProducts(queryParams),
    keepPreviousData: true,
  });

  const { data: catData } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => adminApi.getCategories(false),
    staleTime: 60000,
  });

  const parentTypes = (catData?.categories || []).filter((c) => c.level === 0);
  const products = data?.products || [];
  const pagination = data?.pagination || { total: 0, page: 1, limit: 20, totalPages: 1 };

  const refreshAll = async () => {
    await invalidateCatalogQueries(queryClient);
  };

  const toggleMutation = useMutation({
    mutationFn: async ({ fn }) => fn(),
    onSuccess: async (res) => {
      await refreshAll();
      toast({ title: "Updated", description: res?.message || "Product updated." });
    },
    onError: (err) => {
      toast({ title: "Update failed", description: err.message, variant: "destructive" });
    },
  });

  const bulkMutation = useMutation({
    mutationFn: ({ ids, action, value }) => adminApi.bulkAction(ids, action, value),
    onSuccess: async (res) => {
      setSelectedIds([]);
      await refreshAll();
      toast({ title: "Bulk action completed", description: res?.message });
    },
    onError: (err) => {
      toast({ title: "Bulk action failed", description: err.message, variant: "destructive" });
    },
  });

  const allOnPageSelected =
    products.length > 0 && products.every((p) => selectedIds.includes(p.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !products.some((p) => p.id === id)));
    } else {
      const next = new Set(selectedIds);
      products.forEach((p) => next.add(p.id));
      setSelectedIds([...next]);
    }
  };

  const toggleRowSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const clearAllFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setTypeFilter("");
    setAvailabilityFilter("");
    setStatusFilter("");
    setPopularFilter("");
    setFeaturedFilter("");
    setVisibilityFilter("");
    setIncludeArchived(false);
    setPage(1);
    setSearchParams({});
  };

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortOrder("asc");
    }
  };

  const handleExportSelected = async () => {
    try {
      await adminApi.exportProducts({
        ids: selectedIds.join(","),
        format: "xlsx",
      });
      toast({ title: "Export ready", description: `Exported ${selectedIds.length} product(s).` });
    } catch (err) {
      toast({ title: "Export failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-luxury space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground">All Products ({pagination.total})</h2>
            <p className="text-xs text-muted-foreground">
              Manage pricing, flags, visibility, stock, and variants.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() =>
                adminApi.exportProducts({
                  format: "xlsx",
                  search: debouncedSearch,
                  type: typeFilter,
                  availability: availabilityFilter,
                  status: statusFilter,
                  popular: popularFilter,
                  featured: featuredFilter,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export Filtered
            </button>
            <Link
              to="/admin/products/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl gradient-accent text-accent-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Product
            </Link>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by product name, SKU, category, brand..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-border bg-background text-xs focus:ring-2 focus:ring-accent/30 outline-none"
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs outline-none"
          >
            <option value="">All Flooring Groups</option>
            {parentTypes.map((t) => (
              <option key={t.id} value={t.legacyId || t.slug}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={availabilityFilter}
            onChange={(e) => {
              setAvailabilityFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs outline-none"
          >
            <option value="">All Availability</option>
            {AVAILABILITY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs outline-none"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [sb, so] = e.target.value.split(":");
              setSortBy(sb);
              setSortOrder(so);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs outline-none"
          >
            <option value="updatedAt:desc">Sort: Recently Updated</option>
            <option value="name:asc">Sort: Name A–Z</option>
            <option value="name:desc">Sort: Name Z–A</option>
            <option value="sellingPrice:asc">Sort: Price Low → High</option>
            <option value="sellingPrice:desc">Sort: Price High → Low</option>
            <option value="stockQuantity:asc">Sort: Stock Low → High</option>
            <option value="stockQuantity:desc">Sort: Stock High → Low</option>
          </select>
        </div>

        {/* Flag Filter Chips */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            onClick={() => {
              setPopularFilter(popularFilter === "true" ? "" : "true");
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors ${
              popularFilter === "true"
                ? "bg-accent text-accent-foreground border-accent"
                : "bg-background border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            <Flame className="w-3.5 h-3.5" /> Popular Only
          </button>

          <button
            onClick={() => {
              setFeaturedFilter(featuredFilter === "true" ? "" : "true");
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors ${
              featuredFilter === "true"
                ? "bg-foreground text-background border-foreground"
                : "bg-background border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Featured Only
          </button>

          <button
            onClick={() => {
              setVisibilityFilter(visibilityFilter === "hidden" ? "" : "hidden");
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors ${
              visibilityFilter === "hidden"
                ? "bg-foreground text-background border-foreground"
                : "bg-background border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" /> Hidden Only
          </button>

          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-background cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                setIncludeArchived(e.target.checked);
                setPage(1);
              }}
              className="accent-burnt-orange"
            />
            <span className="text-muted-foreground font-medium">Show Archived</span>
          </label>

          {(debouncedSearch ||
            typeFilter ||
            availabilityFilter ||
            statusFilter ||
            popularFilter ||
            featuredFilter ||
            visibilityFilter ||
            includeArchived) && (
            <button
              onClick={clearAllFilters}
              className="ml-auto text-xs font-semibold text-accent hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-foreground text-background rounded-2xl p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CheckSquare className="w-4 h-4 text-accent" />
            <span>{selectedIds.length} product(s) selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {[
              { label: "Mark Popular", action: "mark_popular" },
              { label: "Unmark Popular", action: "unmark_popular" },
              { label: "Mark Featured", action: "mark_featured" },
              { label: "Unmark Featured", action: "unmark_featured" },
              { label: "In Stock", action: "enable_availability" },
              { label: "Out of Stock", action: "disable_availability" },
              { label: "Show", action: "show_visible" },
              { label: "Hide", action: "hide_visible" },
              { label: "Archive", action: "archive", danger: true },
            ].map((btn) => (
              <button
                key={btn.action}
                onClick={() =>
                  setConfirmState({
                    title: `Apply "${btn.label}" to ${selectedIds.length} product(s)?`,
                    description:
                      btn.action === "archive"
                        ? "Archived products will be hidden from the storefront while preserving historical orders."
                        : "This will immediately update the selected products in MongoDB.",
                    onConfirm: () =>
                      bulkMutation.mutate({ ids: selectedIds, action: btn.action }),
                  })
                }
                className={`px-2.5 py-1.5 rounded-lg font-semibold transition-colors ${
                  btn.danger
                    ? "bg-red-500/20 text-red-200 hover:bg-red-500/30"
                    : "bg-background/10 hover:bg-background/20"
                }`}
              >
                {btn.label}
              </button>
            ))}
            <button
              onClick={handleExportSelected}
              className="px-2.5 py-1.5 rounded-lg bg-accent text-accent-foreground font-semibold hover:opacity-90"
            >
              Export Selected
            </button>
            <button
              onClick={() => setSelectedIds([])}
              className="px-2 py-1.5 text-background/70 hover:text-background"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Table Container */}
      <div className="bg-card border border-border rounded-2xl shadow-luxury overflow-hidden">
        {isLoading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-14 rounded-xl bg-muted/60 animate-pulse" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-destructive mb-2">
              {error?.message || "Failed to load products"}
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-base font-bold text-foreground mb-1">No products match your filters</p>
            <p className="text-xs text-muted-foreground mb-4">
              Try clearing filters or adding a new product.
            </p>
            <button
              onClick={clearAllFilters}
              className="px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all on page"
                        className="accent-burnt-orange cursor-pointer"
                      />
                    </th>
                    <th
                      onClick={() => handleSort("name")}
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground"
                    >
                      Product {sortBy === "name" && (sortOrder === "asc" ? "↑" : "↓")}
                    </th>
                    <th className="py-3 px-3 font-semibold">SKU</th>
                    <th className="py-3 px-3 font-semibold">Category</th>
                    <th
                      onClick={() => handleSort("sellingPrice")}
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground"
                    >
                      Price {sortBy === "sellingPrice" && (sortOrder === "asc" ? "↑" : "↓")}
                    </th>
                    <th
                      onClick={() => handleSort("stockQuantity")}
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground"
                    >
                      Stock {sortBy === "stockQuantity" && (sortOrder === "asc" ? "↑" : "↓")}
                    </th>
                    <th className="py-3 px-3 font-semibold text-center">Popular</th>
                    <th className="py-3 px-3 font-semibold text-center">Featured</th>
                    <th className="py-3 px-3 font-semibold">Availability</th>
                    <th className="py-3 px-3 font-semibold text-center">Visible</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th
                      onClick={() => handleSort("updatedAt")}
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground"
                    >
                      Updated {sortBy === "updatedAt" && (sortOrder === "asc" ? "↑" : "↓")}
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {products.map((p) => (
                    <tr
                      key={p.id}
                      className={`hover:bg-muted/30 transition-colors ${
                        p.isArchived ? "opacity-60 bg-muted/20" : ""
                      }`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleRowSelect(p.id)}
                          aria-label={`Select ${p.name}`}
                          className="accent-burnt-orange cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={resolveProductImage(p)}
                            alt={p.name}
                            className="w-10 h-10 rounded-lg object-cover border border-border shrink-0"
                          />
                          <div className="min-w-0">
                            <Link
                              to={`/admin/products/${encodeURIComponent(p.id)}/edit`}
                              className="font-semibold text-foreground hover:text-accent transition-colors line-clamp-1 max-w-[200px]"
                            >
                              {p.name}
                            </Link>
                            <p className="text-[10px] text-muted-foreground">
                              {p.brand || "Floor First"} · {p.type}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">{p.sku}</td>
                      <td className="py-3 px-3">{p.category}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-bold text-foreground">
                          {p.currency || "AED"} {p.sellingPrice}/{p.pricingUnit || "sqft"}
                        </p>
                        {p.mrp > p.sellingPrice && (
                          <p className="text-[10px] text-muted-foreground line-through">
                            {p.currency || "AED"} {p.mrp} (-{p.discountPercent}%)
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-semibold">{p.stockQuantity}</span>{" "}
                        <span className="text-muted-foreground">{p.stockUnit || "sqft"}</span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() =>
                            toggleMutation.mutate({
                              fn: () => adminApi.togglePopular(p.id, !p.isPopular),
                            })
                          }
                          title="Toggle Popular"
                          className={`p-1.5 rounded-lg transition-colors ${
                            p.isPopular
                              ? "bg-accent/15 text-accent"
                              : "text-muted-foreground/40 hover:text-foreground hover:bg-muted"
                          }`}
                        >
                          <Flame className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() =>
                            toggleMutation.mutate({
                              fn: () => adminApi.toggleFeatured(p.id, !p.isFeatured),
                            })
                          }
                          title="Toggle Featured"
                          className={`p-1.5 rounded-lg transition-colors ${
                            p.isFeatured
                              ? "bg-amber-500/15 text-amber-600"
                              : "text-muted-foreground/40 hover:text-foreground hover:bg-muted"
                          }`}
                        >
                          <Sparkles className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          onClick={() =>
                            toggleMutation.mutate({
                              fn: () =>
                                adminApi.toggleAvailability(p.id, {
                                  inStock: !p.inStock,
                                }),
                            })
                          }
                          title="Click to toggle In Stock / Out of Stock"
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
                            p.availabilityStatus === "In Stock"
                              ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
                              : p.availabilityStatus === "Low Stock"
                              ? "bg-amber-500/10 text-amber-700 border-amber-500/20"
                              : p.availabilityStatus === "Out of Stock"
                              ? "bg-red-500/10 text-red-700 border-red-500/20"
                              : "bg-slate-500/10 text-slate-700 border-slate-500/20"
                          }`}
                        >
                          {p.availabilityStatus}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() =>
                            toggleMutation.mutate({
                              fn: () => adminApi.toggleVisibility(p.id, !p.isVisible),
                            })
                          }
                          title="Toggle Website Visibility"
                          className={`p-1.5 rounded-lg transition-colors ${
                            p.isVisible
                              ? "text-emerald-600 bg-emerald-500/10"
                              : "text-muted-foreground bg-muted"
                          }`}
                        >
                          {p.isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-md bg-muted text-foreground text-[10px] font-medium">
                          {p.isArchived ? "Archived" : p.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                        {p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/admin/products/${encodeURIComponent(p.id)}/edit`}
                            title="Edit Product"
                            className="p-1.5 rounded-lg hover:bg-muted text-foreground"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            to={`/admin/products/new?clone=${encodeURIComponent(p.id)}`}
                            title="Clone Product"
                            aria-label={`Clone ${p.name}`}
                            className="p-1.5 rounded-lg hover:bg-muted text-foreground"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </Link>
                          {p.isArchived ? (
                            <button
                              onClick={() =>
                                toggleMutation.mutate({
                                  fn: () => adminApi.restoreProduct(p.id),
                                })
                              }
                              title="Restore Product"
                              className="p-1.5 rounded-lg hover:bg-emerald-500/10 text-emerald-700"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              onClick={() =>
                                setConfirmState({
                                  title: `Archive "${p.name}"?`,
                                  description:
                                    "Archiving hides this product from the customer website while keeping order history safe.",
                                  onConfirm: () =>
                                    toggleMutation.mutate({
                                      fn: () => adminApi.deleteProduct(p.id, false),
                                    }),
                                })
                              }
                              title="Archive Product"
                              className="p-1.5 rounded-lg hover:bg-amber-500/10 text-amber-700"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() =>
                              setConfirmState({
                                title: `Permanently delete "${p.name}"?`,
                                description:
                                  "Permanent deletion cannot be undone. Products linked to historical orders are blocked from deletion and must be archived.",
                                onConfirm: () =>
                                  toggleMutation.mutate({
                                    fn: () => adminApi.deleteProduct(p.id, true),
                                  }),
                              })
                            }
                            title="Delete Permanently"
                            className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-border">
              {products.map((p) => (
                <div key={p.id} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={() => toggleRowSelect(p.id)}
                      className="mt-1 accent-burnt-orange"
                    />
                    <img
                      src={resolveProductImage(p)}
                      alt={p.name}
                      className="w-12 h-12 rounded-xl object-cover border border-border shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <Link
                        to={`/admin/products/${encodeURIComponent(p.id)}/edit`}
                        className="text-sm font-bold text-foreground line-clamp-1"
                      >
                        {p.name}
                      </Link>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        {p.sku} · {p.category}
                      </p>
                      <p className="text-xs font-bold text-accent mt-1">
                        {p.currency || "AED"} {p.sellingPrice}/{p.pricingUnit || "sqft"} · Stock:{" "}
                        {p.stockQuantity} {p.stockUnit || "sqft"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          toggleMutation.mutate({
                            fn: () => adminApi.togglePopular(p.id, !p.isPopular),
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border ${
                          p.isPopular ? "bg-accent/10 text-accent border-accent/30" : "border-border"
                        }`}
                      >
                        Popular
                      </button>
                      <button
                        onClick={() =>
                          toggleMutation.mutate({
                            fn: () => adminApi.toggleFeatured(p.id, !p.isFeatured),
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border ${
                          p.isFeatured
                            ? "bg-amber-500/10 text-amber-700 border-amber-500/30"
                            : "border-border"
                        }`}
                      >
                        Featured
                      </button>
                      <button
                        onClick={() =>
                          toggleMutation.mutate({
                            fn: () => adminApi.toggleVisibility(p.id, !p.isVisible),
                          })
                        }
                        className="px-2 py-1 rounded-lg text-[10px] font-semibold border border-border"
                      >
                        {p.isVisible ? "Visible" : "Hidden"}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Link
                        to={`/admin/products/new?clone=${encodeURIComponent(p.id)}`}
                        className="px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-muted"
                      >
                        <Copy className="w-3 h-3" /> Clone
                      </Link>
                      <Link
                        to={`/admin/products/${encodeURIComponent(p.id)}/edit`}
                        className="px-3 py-1 rounded-lg bg-foreground text-background text-[11px] font-semibold"
                      >
                        Edit
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3.5 border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-muted-foreground">
                <span>
                  Page <strong className="text-foreground">{pagination.page}</strong> of{" "}
                  <strong className="text-foreground">{pagination.totalPages}</strong> ({pagination.total} total)
                </span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2 py-1 rounded-lg border border-border bg-background text-xs"
                >
                  {[10, 20, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n} / page
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-border flex items-center gap-1 disabled:opacity-40 hover:bg-muted"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-border flex items-center gap-1 disabled:opacity-40 hover:bg-muted"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Confirmation Dialog */}
      <AlertDialog open={Boolean(confirmState)} onOpenChange={(open) => !open && setConfirmState(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmState?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmState?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirmState?.onConfirm?.();
                setConfirmState(null);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminProducts;
