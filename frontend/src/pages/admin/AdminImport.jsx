import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileSpreadsheet,
  Download,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { invalidateCatalogQueries } from "@/hooks/useCatalog";
import { useToast } from "@/hooks/use-toast";

const AdminImport = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [activeTab, setActiveTab] = useState("diffs");

  const previewMutation = useMutation({
    mutationFn: (file) => adminApi.previewImport(file),
    onSuccess: (res) => {
      setPreviewData(res);
      setImportResult(null);
      setActiveTab(res.fieldDiffs?.length ? "diffs" : res.errors?.length ? "errors" : "rows");
      toast({
        title: "Spreadsheet parsed",
        description: `Found ${res.summary?.newCount || 0} new, ${res.summary?.updatedCount || 0} updated, and ${res.summary?.invalidCount || 0} invalid row(s).`,
      });
    },
    onError: (err) => {
      toast({ title: "Preview failed", description: err.message, variant: "destructive" });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => adminApi.confirmImport(previewData.previewId, true),
    onSuccess: async (res) => {
      setImportResult(res);
      setPreviewData(null);
      setSelectedFile(null);
      await invalidateCatalogQueries(queryClient);
      toast({ title: "Import Applied", description: res?.message });
    },
    onError: (err) => {
      toast({ title: "Import failed", description: err.message, variant: "destructive" });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => adminApi.cancelImport(previewData.previewId),
    onSuccess: () => {
      setPreviewData(null);
      setSelectedFile(null);
      toast({ title: "Import cancelled", description: "No database changes were made." });
    },
  });

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setImportResult(null);
    previewMutation.mutate(file);
    e.target.value = "";
  };

  const summary = previewData?.summary || {};
  const hasApplicableChanges = (summary.newCount || 0) + (summary.updatedCount || 0) > 0;

  return (
    <div className="space-y-6">
      {/* Step 1: Download Template & Upload */}
      <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-luxury space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Bulk Excel / CSV Product Import
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              SKU Code is the primary matching key. Existing products not present in the file are never deleted.
            </p>
          </div>
          <button
            onClick={() => adminApi.downloadTemplate()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors"
          >
            <Download className="w-4 h-4 text-accent" />
            Download Master Excel Template (.xlsx)
          </button>
        </div>

        <label className="flex flex-col items-center justify-center border-2 border-dashed border-border hover:border-accent/60 rounded-2xl p-8 cursor-pointer bg-muted/20 transition-colors text-center">
          <UploadCloud className="w-10 h-10 text-accent mb-3" />
          <p className="text-sm font-bold text-foreground">
            {previewMutation.isPending
              ? "Parsing and validating spreadsheet..."
              : selectedFile
              ? selectedFile.name
              : "Click to upload .xlsx or .csv file"}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Supports Floor-First Master Template (.xlsx) and standard .csv files up to 10 MB.
          </p>
          <input
            type="file"
            accept=".xlsx,.csv"
            onChange={handleFileChange}
            disabled={previewMutation.isPending}
            className="hidden"
          />
        </label>
      </div>

      {/* Import Result Banner */}
      {importResult && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-700" />
            <div>
              <h3 className="text-base font-bold text-foreground">Import Completed Successfully</h3>
              <p className="text-xs text-muted-foreground">{importResult.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/admin/products"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold"
            >
              View Products <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/admin/import-history"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-card text-xs font-semibold"
            >
              View Import History
            </Link>
          </div>
        </div>
      )}

      {/* Step 2: Preview & Confirmation */}
      {previewData && (
        <div className="space-y-5">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Data Rows", value: summary.totalRows ?? 0, tone: "text-foreground" },
              { label: "New Products", value: summary.newCount ?? 0, tone: "text-emerald-700" },
              { label: "Updates", value: summary.updatedCount ?? 0, tone: "text-blue-700" },
              { label: "Unchanged", value: summary.unchangedCount ?? 0, tone: "text-muted-foreground" },
              { label: "Invalid Rows", value: summary.invalidCount ?? 0, tone: "text-red-700" },
              {
                label: "Template Placeholders",
                value: summary.ignoredPlaceholderRows ?? 0,
                tone: "text-muted-foreground",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-card border border-border rounded-2xl p-4 shadow-luxury"
              >
                <p className={`text-2xl font-bold ${card.tone}`}>{card.value}</p>
                <p className="text-[11px] font-medium text-muted-foreground mt-0.5">{card.label}</p>
              </div>
            ))}
          </div>

          {/* Confirm / Cancel Toolbar */}
          <div className="bg-card border border-border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-luxury">
            <div className="text-xs">
              <p className="font-bold text-foreground">Previewing: {previewData.fileName}</p>
              <p className="text-muted-foreground">
                {summary.invalidCount > 0
                  ? `${summary.invalidCount} invalid row(s) will be skipped if you confirm.`
                  : "All parsed product rows passed validation."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {previewData.errors?.length > 0 && (
                <button
                  onClick={() => adminApi.downloadImportErrors(previewData.previewId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-destructive/40 text-destructive text-xs font-semibold hover:bg-destructive/5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Error Report
                </button>
              )}
              <button
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending || confirmMutation.isPending}
                className="px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted"
              >
                Cancel Import
              </button>
              <button
                onClick={() => confirmMutation.mutate()}
                disabled={!hasApplicableChanges || confirmMutation.isPending}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl gradient-accent text-accent-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40"
              >
                {confirmMutation.isPending ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Applying...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Confirm & Apply ({(summary.newCount || 0) + (summary.updatedCount || 0)} changes)
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Preview Tabs */}
          <div className="bg-card border border-border rounded-2xl shadow-luxury overflow-hidden">
            <div className="border-b border-border px-4 pt-3 flex gap-2">
              {[
                { id: "diffs", label: `Field-Level Changes (${previewData.fieldDiffs?.length || 0})` },
                { id: "rows", label: `All Rows (${previewData.previewRows?.length || 0})` },
                { id: "errors", label: `Errors (${previewData.errors?.length || 0})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                    activeTab === t.id
                      ? "border-accent text-accent"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto max-h-[460px]">
              {activeTab === "diffs" && (
                previewData.fieldDiffs?.length === 0 ? (
                  <p className="p-8 text-center text-xs text-muted-foreground">
                    No field updates detected on existing SKUs.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 text-muted-foreground border-b border-border sticky top-0">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">SKU</th>
                        <th className="py-2.5 px-3 font-semibold">Field</th>
                        <th className="py-2.5 px-3 font-semibold">Existing Value</th>
                        <th className="py-2.5 px-3 font-semibold">New Value</th>
                        <th className="py-2.5 px-4 font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {previewData.fieldDiffs.map((d, i) => (
                        <tr key={i} className="hover:bg-muted/30">
                          <td className="py-2.5 px-4 font-mono font-semibold">{d.sku}</td>
                          <td className="py-2.5 px-3 font-medium">{d.field}</td>
                          <td className="py-2.5 px-3 text-muted-foreground">{String(d.existingValue ?? "—")}</td>
                          <td className="py-2.5 px-3 font-semibold text-accent">{String(d.newValue ?? "—")}</td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 text-[10px] font-semibold">
                              {d.action}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}

              {activeTab === "rows" && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground border-b border-border sticky top-0">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Row</th>
                      <th className="py-2.5 px-3 font-semibold">SKU</th>
                      <th className="py-2.5 px-3 font-semibold">Product Name</th>
                      <th className="py-2.5 px-3 font-semibold">Category</th>
                      <th className="py-2.5 px-3 font-semibold">Price</th>
                      <th className="py-2.5 px-3 font-semibold">Stock</th>
                      <th className="py-2.5 px-4 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {previewData.previewRows.map((row) => (
                      <tr key={row.row} className="hover:bg-muted/30">
                        <td className="py-2.5 px-4 text-muted-foreground">{row.row}</td>
                        <td className="py-2.5 px-3 font-mono">{row.sku}</td>
                        <td className="py-2.5 px-3 font-medium">{row.name || "—"}</td>
                        <td className="py-2.5 px-3">{row.category || "—"}</td>
                        <td className="py-2.5 px-3">{row.sellingPrice ?? "—"}</td>
                        <td className="py-2.5 px-3">{row.stockQuantity ?? "—"}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              row.action === "Create"
                                ? "bg-emerald-500/10 text-emerald-700"
                                : row.action === "Update"
                                ? "bg-blue-500/10 text-blue-700"
                                : row.action === "Invalid"
                                ? "bg-red-500/10 text-red-700"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {row.action}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === "errors" && (
                previewData.errors?.length === 0 ? (
                  <p className="p-8 text-center text-xs text-muted-foreground">No validation errors found.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 text-muted-foreground border-b border-border sticky top-0">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Row</th>
                        <th className="py-2.5 px-3 font-semibold">SKU</th>
                        <th className="py-2.5 px-3 font-semibold">Field</th>
                        <th className="py-2.5 px-4 font-semibold">Validation Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {previewData.errors.map((err, i) => (
                        <tr key={i} className="bg-destructive/5">
                          <td className="py-2.5 px-4 font-mono">{err.row}</td>
                          <td className="py-2.5 px-3 font-mono">{err.sku || "—"}</td>
                          <td className="py-2.5 px-3 font-semibold">{err.field}</td>
                          <td className="py-2.5 px-4 text-destructive">{err.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminImport;
