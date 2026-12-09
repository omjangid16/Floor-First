import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Package,
  CheckCircle2,
  EyeOff,
  Flame,
  Sparkles,
  AlertTriangle,
  XCircle,
  FolderTree,
  Plus,
  FileSpreadsheet,
  Download,
  Boxes,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { adminApi } from "@/lib/adminApi";
import { resolveProductImage } from "@/hooks/useCatalog";

const availabilityBadgeClass = (status) => {
  switch (status) {
    case "In Stock":
      return "bg-emerald-500/10 text-emerald-700 border-emerald-500/20";
    case "Low Stock":
      return "bg-amber-500/10 text-amber-700 border-amber-500/20";
    case "Out of Stock":
      return "bg-red-500/10 text-red-700 border-red-500/20";
    case "Discontinued":
      return "bg-slate-500/10 text-slate-700 border-slate-500/20";
    default:
      return "bg-blue-500/10 text-blue-700 border-blue-500/20";
  }
};

const AdminDashboard = () => {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: adminApi.getStats,
    staleTime: 15000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-card border border-border animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 rounded-2xl bg-card border border-border animate-pulse" />
          <div className="h-80 rounded-2xl bg-card border border-border animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="bg-card border border-destructive/30 rounded-2xl p-8 text-center">
        <AlertTriangle className="w-8 h-8 text-destructive mx-auto mb-3" />
        <h2 className="text-lg font-bold text-foreground mb-1">Could not load dashboard overview</h2>
        <p className="text-sm text-muted-foreground mb-4">{error?.message || "Unexpected server error"}</p>
        <button
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      </div>
    );
  }

  const overview = data?.overview || {};
  const categoryBreakdown = data?.categoryBreakdown || [];
  const stockBreakdown = data?.stockBreakdown || [];
  const recentlyUpdated = data?.recentlyUpdated || [];

  const statCards = [
    {
      label: "Total Products",
      value: overview.totalProducts ?? 0,
      sub: `${overview.totalCategories ?? 0} categories`,
      icon: Package,
      tone: "text-foreground bg-muted",
      link: "/admin/products",
    },
    {
      label: "Active & Live",
      value: overview.activeProducts ?? 0,
      sub: "Visible on storefront",
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-500/10",
      link: "/admin/products?status=Active",
    },
    {
      label: "Hidden / Draft",
      value: overview.hiddenProducts ?? 0,
      sub: `${overview.draftProducts ?? 0} drafts · ${overview.archivedProducts ?? 0} archived`,
      icon: EyeOff,
      tone: "text-slate-700 bg-slate-500/10",
      link: "/admin/products?visibility=hidden",
    },
    {
      label: "Popular Products",
      value: overview.popularProducts ?? 0,
      sub: "Best sellers & trending",
      icon: Flame,
      tone: "text-accent bg-accent/10",
      link: "/admin/products?popular=true",
    },
    {
      label: "Featured Products",
      value: overview.featuredProducts ?? 0,
      sub: `${overview.onSaleProducts ?? 0} on sale`,
      icon: Sparkles,
      tone: "text-amber-700 bg-amber-500/10",
      link: "/admin/products?featured=true",
    },
    {
      label: "Low Stock Alerts",
      value: overview.lowStockProducts ?? 0,
      sub: "Below reorder threshold",
      icon: AlertTriangle,
      tone: "text-amber-700 bg-amber-500/15",
      link: "/admin/inventory?status=Low+Stock",
    },
    {
      label: "Out of Stock",
      value: overview.outOfStockProducts ?? 0,
      sub: `${overview.discontinuedProducts ?? 0} discontinued`,
      icon: XCircle,
      tone: "text-red-700 bg-red-500/10",
      link: "/admin/inventory?status=Out+of+Stock",
    },
    {
      label: "Categories & Types",
      value: overview.totalCategories ?? 0,
      sub: `${overview.madeToOrderProducts ?? 0} made-to-order SKUs`,
      icon: FolderTree,
      tone: "text-blue-700 bg-blue-500/10",
      link: "/admin/categories",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-2xl p-5 shadow-luxury">
        <div>
          <h2 className="text-lg font-bold text-foreground">Catalog Control Center</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time statistics synchronized directly with MongoDB.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            to="/admin/import"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-accent" />
            Excel Import
          </Link>
          <Link
            to="/admin/export"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </Link>
          <Link
            to="/admin/products/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl gradient-accent text-accent-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            <Plus className="w-3.5 h-3.5" />
            New Product
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <Link
            key={card.label}
            to={card.link}
            className="group bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-luxury hover:border-accent/40 transition-all"
          >
            <div className="flex items-start justify-between gap-2">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.tone}`}>
                <card.icon className="w-5 h-5" />
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-accent group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-foreground mt-3">{card.value}</p>
            <p className="text-xs font-semibold text-foreground/80 mt-0.5">{card.label}</p>
            <p className="text-[11px] text-muted-foreground mt-1 truncate">{card.sub}</p>
          </Link>
        ))}
      </div>

      {/* Charts + Stock Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-5 shadow-luxury">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-foreground">Products by Flooring Type</h3>
              <p className="text-xs text-muted-foreground">Catalog distribution across flooring types</p>
            </div>
            <Link to="/admin/categories" className="text-xs font-semibold text-accent hover:underline">
              Manage Categories
            </Link>
          </div>
          {categoryBreakdown.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">
              No product data available yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="type" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Products" fill="hsl(24, 85%, 50%)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-card border border-border rounded-2xl p-5 shadow-luxury flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-foreground">Supply & Stock Health</h3>
              <p className="text-xs text-muted-foreground">Availability across active SKUs</p>
            </div>
            <Boxes className="w-4 h-4 text-accent" />
          </div>
          <div className="space-y-3 flex-1">
            {stockBreakdown.length === 0 ? (
              <p className="text-xs text-muted-foreground">No inventory records yet.</p>
            ) : (
              stockBreakdown.map((item) => {
                const pct = overview.totalProducts
                  ? Math.round((item.count / overview.totalProducts) * 100)
                  : 0;
                return (
                  <div key={item.status} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{item.status}</span>
                      <span className="text-muted-foreground">
                        <strong className="text-foreground">{item.count}</strong> ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <Link
            to="/admin/inventory"
            className="mt-5 w-full py-2.5 rounded-xl border border-border text-center text-xs font-semibold hover:bg-muted transition-colors"
          >
            Open Inventory Manager
          </Link>
        </div>
      </div>

      {/* Recently Updated Products */}
      <div className="bg-card border border-border rounded-2xl shadow-luxury overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Recently Updated Products</h3>
            <p className="text-xs text-muted-foreground">Latest catalog edits and imports</p>
          </div>
          <Link to="/admin/products" className="text-xs font-semibold text-accent hover:underline">
            View All Products
          </Link>
        </div>
        {recentlyUpdated.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No products found in database. Add a product or import an Excel sheet to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="py-3 px-4 font-semibold">Product</th>
                  <th className="py-3 px-4 font-semibold">SKU</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Selling Price</th>
                  <th className="py-3 px-4 font-semibold">Stock</th>
                  <th className="py-3 px-4 font-semibold">Availability</th>
                  <th className="py-3 px-4 font-semibold">Updated</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentlyUpdated.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveProductImage(p)}
                          alt={p.name}
                          className="w-9 h-9 rounded-lg object-cover border border-border shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground truncate max-w-[200px]">{p.name}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {p.status} {!p.isVisible && "· Hidden"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">{p.sku}</td>
                    <td className="py-3 px-4">{p.category}</td>
                    <td className="py-3 px-4 font-semibold">
                      {p.currency || "AED"} {p.sellingPrice}/{p.pricingUnit || "sqft"}
                    </td>
                    <td className="py-3 px-4">
                      {p.stockQuantity} {p.stockUnit || "sqft"}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold border ${availabilityBadgeClass(
                          p.availabilityStatus
                        )}`}
                      >
                        {p.availabilityStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">
                      {p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/admin/products/${encodeURIComponent(p.id)}/edit`}
                        className="text-accent font-semibold hover:underline"
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
