import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Save, AlertTriangle, Boxes, ChevronLeft, ChevronRight } from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { invalidateCatalogQueries, resolveProductImage } from "@/hooks/useCatalog";
import { useToast } from "@/hooks/use-toast";

const STATUS_TABS = [
  { label: "All", value: "" },
  { label: "In Stock", value: "In Stock" },
  { label: "Low Stock", value: "Low Stock" },
  { label: "Out of Stock", value: "Out of Stock" },
  { label: "Made to Order", value: "Made to Order" },
  { label: "Discontinued", value: "Discontinued" },
];

const AVAILABILITY_CHOICES = [
  "In Stock",
  "Low Stock",
  "Out of Stock",
  "Made to Order",
  "Pre-Order",
  "On Request",
  "Discontinued",
];

const InventoryRow = ({ product, onSaved }) => {
  const { toast } = useToast();
  const [stockQuantity, setStockQuantity] = useState(String(product.stockQuantity ?? 0));
  const [lowStockThreshold, setLowStockThreshold] = useState(String(product.lowStockThreshold ?? 25));
  const [stockUnit, setStockUnit] = useState(product.stockUnit || "sqft");
  const [availabilityStatus, setAvailabilityStatus] = useState(product.availabilityStatus || "In Stock");

  const dirty =
    Number(stockQuantity) !== product.stockQuantity ||
    Number(lowStockThreshold) !== product.lowStockThreshold ||
    stockUnit !== (product.stockUnit || "sqft") ||
    availabilityStatus !== product.availabilityStatus;

  const mutation = useMutation({
    mutationFn: () =>
      adminApi.updateStock(product.id, {
        stockQuantity: Number(stockQuantity),
        lowStockThreshold: Number(lowStockThreshold),
        stockUnit,
        availabilityStatus,
      }),
    onSuccess: (res) => {
      if (res?.product) {
        setStockQuantity(String(res.product.stockQuantity));
        setLowStockThreshold(String(res.product.lowStockThreshold));
        setAvailabilityStatus(res.product.availabilityStatus);
      }
      onSaved();
      toast({ title: "Stock updated", description: `${product.sku} inventory saved.` });
    },
    onError: (err) => {
      toast({ title: "Could not save stock", description: err.message, variant: "destructive" });
    },
  });

  return (
    <tr className="hover:bg-muted/30 transition-colors">
      <td className="py-3 px-4">
        <div className="flex items-center gap-3">
          <img
            src={resolveProductImage(product)}
            alt={product.name}
            className="w-9 h-9 rounded-lg object-cover border border-border shrink-0"
          />
          <div>
            <Link
              to={`/admin/products/${encodeURIComponent(product.id)}/edit`}
              className="font-semibold text-foreground hover:text-accent line-clamp-1 max-w-[200px]"
            >
              {product.name}
            </Link>
            <p className="text-[10px] text-muted-foreground">{product.category}</p>
          </div>
        </div>
      </td>
      <td className="py-3 px-3 font-mono text-[11px]">{product.sku}</td>
      <td className="py-3 px-3">
        <input
          type="number"
          min="0"
          value={stockQuantity}
          onChange={(e) => setStockQuantity(e.target.value)}
          className="w-24 px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-semibold outline-none focus:ring-2 focus:ring-accent/30"
        />
      </td>
      <td className="py-3 px-3">
        <input
          type="text"
          value={stockUnit}
          onChange={(e) => setStockUnit(e.target.value)}
          className="w-20 px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs outline-none"
        />
      </td>
      <td className="py-3 px-3">
        <input
          type="number"
          min="0"
          value={lowStockThreshold}
          onChange={(e) => setLowStockThreshold(e.target.value)}
          className="w-20 px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs outline-none"
        />
      </td>
      <td className="py-3 px-3">
        <select
          value={availabilityStatus}
          onChange={(e) => setAvailabilityStatus(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs outline-none"
        >
          {AVAILABILITY_CHOICES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </td>
      <td className="py-3 px-4 text-right">
        <button
          disabled={!dirty || mutation.isPending}
          onClick={() => mutation.mutate()}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            dirty
              ? "gradient-accent text-accent-foreground hover:opacity-90"
              : "bg-muted text-muted-foreground opacity-50 cursor-not-allowed"
          }`}
        >
          <Save className="w-3.5 h-3.5" />
          {mutation.isPending ? "Saving…" : "Save"}
        </button>
      </td>
    </tr>
  );
};

const AdminInventory = () => {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-products", { inventory: true, availability: statusFilter, search, page }],
    queryFn: () =>
      adminApi.getProducts({
        page,
        limit: 20,
        availability: statusFilter,
        search,
        sortBy: "stockQuantity",
        sortOrder: "asc",
      }),
  });

  const products = data?.products || [];
  const pagination = data?.pagination || { total: 0, page: 1, totalPages: 1 };

  return (
    <div className="space-y-5">
      <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p className="text-xs text-foreground/80 leading-relaxed">
          <strong>Stock Synchronization Notice:</strong> Customer checkouts atomically validate and decrement{" "}
          <code>stockQuantity</code> for <em>In Stock</em> and <em>Low Stock</em> items and automatically transition
          items to <em>Low Stock</em> or <em>Out of Stock</em> when thresholds are crossed.{" "}
          <em>Made to Order</em>, <em>Pre-Order</em>, and <em>On Request</em> items remain orderable without stock
          depletion.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-luxury space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.label}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  statusFilter === tab.value
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search SKU or product..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-xs outline-none"
            />
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-card border border-border rounded-2xl shadow-luxury overflow-hidden">
        {isLoading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl bg-muted/60 animate-pulse" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center">
            <Boxes className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm font-bold text-foreground">No inventory items match this status</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Product</th>
                    <th className="py-3 px-3 font-semibold">SKU</th>
                    <th className="py-3 px-3 font-semibold">Stock Qty</th>
                    <th className="py-3 px-3 font-semibold">Unit</th>
                    <th className="py-3 px-3 font-semibold">Low Stock Threshold</th>
                    <th className="py-3 px-3 font-semibold">Availability Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {products.map((p) => (
                    <InventoryRow
                      key={p.id}
                      product={p}
                      onSaved={() => invalidateCatalogQueries(queryClient)}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-border flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-border flex items-center gap-1 disabled:opacity-40"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminInventory;
