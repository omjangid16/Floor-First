import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet } from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { useToast } from "@/hooks/use-toast";

const AdminExport = () => {
  const { toast } = useToast();
  const [format, setFormat] = useState("xlsx");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [availability, setAvailability] = useState("");
  const [popular, setPopular] = useState("");
  const [featured, setFeatured] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data: catData } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => adminApi.getCategories(false),
  });
  const parentTypes = (catData?.categories || []).filter((c) => c.level === 0);

  const handleExport = async () => {
    setBusy(true);
    try {
      await adminApi.exportProducts({
        format,
        type,
        status,
        availability,
        popular,
        featured,
        includeArchived: includeArchived ? "true" : "false",
      });
      toast({
        title: "Catalog Exported",
        description: `Downloaded Floor-First product catalog (${format.toUpperCase()}).`,
      });
    } catch (err) {
      toast({ title: "Export failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-card border border-border rounded-2xl p-6 shadow-luxury space-y-5 text-xs">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">Export Product Catalog</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Exports match the official <strong>Flooring Product Master</strong> column structure so you can edit prices,
              stock, or specifications in Excel and re-import seamlessly. Customer data is never included.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="font-semibold block mb-1">Export Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
            >
              <option value="xlsx">Excel Workbook (.xlsx)</option>
              <option value="csv">Comma Separated Values (.csv)</option>
            </select>
          </div>
          <div>
            <label className="font-semibold block mb-1">Flooring Group Filter</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
            >
              <option value="">All Categories</option>
              {parentTypes.map((t) => (
                <option key={t.id} value={t.legacyId || t.slug}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold block mb-1">Product Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
            >
              <option value="">All Statuses</option>
              {["Active", "Draft", "Inactive", "Discontinued"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold block mb-1">Availability</label>
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background"
            >
              <option value="">All Availability</option>
              {["In Stock", "Low Stock", "Out of Stock", "Made to Order", "Pre-Order", "Discontinued", "On Request"].map(
                (a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={popular === "true"}
              onChange={(e) => setPopular(e.target.checked ? "true" : "")}
              className="accent-burnt-orange"
            />
            <span>Popular Only</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={featured === "true"}
              onChange={(e) => setFeatured(e.target.checked ? "true" : "")}
              className="accent-burnt-orange"
            />
            <span>Featured Only</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="accent-burnt-orange"
            />
            <span>Include Archived Products</span>
          </label>
        </div>

        <div className="pt-3 border-t border-border flex justify-end">
          <button
            onClick={handleExport}
            disabled={busy}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl gradient-accent text-accent-foreground font-semibold hover:opacity-90 disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {busy ? "Generating Export..." : `Download ${format.toUpperCase()} Export`}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminExport;
