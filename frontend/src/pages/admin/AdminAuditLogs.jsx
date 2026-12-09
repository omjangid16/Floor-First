import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { adminApi } from "@/lib/adminApi";

const AdminAuditLogs = () => {
  const [page, setPage] = useState(1);
  const [sku, setSku] = useState("");
  const [action, setAction] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-audit-logs", page, sku, action],
    queryFn: () => adminApi.getAuditLogs({ page, limit: 25, sku, action }),
  });

  const logs = data?.logs || [];
  const pagination = data?.pagination || { total: 0, page: 1, totalPages: 1 };

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border rounded-2xl p-4 shadow-luxury flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">Product Change Audit Logs</h2>
          <p className="text-xs text-muted-foreground">
            Tracks field-level changes, responsible administrator, source, and timestamp.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={sku}
              onChange={(e) => {
                setSku(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by SKU..."
              className="pl-8 pr-3 py-2 rounded-xl border border-border bg-background text-xs outline-none"
            />
          </div>
          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs outline-none"
          >
            <option value="">All Actions</option>
            {["create", "update", "quick_toggle", "bulk_update", "stock_update", "excel_import", "archive", "restore", "delete"].map(
              (a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              )
            )}
          </select>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-luxury overflow-hidden">
        {isLoading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl bg-muted/60 animate-pulse" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <ClipboardList className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm font-bold text-foreground">No audit entries found</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-3 font-semibold">SKU / Product</th>
                    <th className="py-3 px-3 font-semibold">Action</th>
                    <th className="py-3 px-3 font-semibold">Admin</th>
                    <th className="py-3 px-3 font-semibold">Changes</th>
                    <th className="py-3 px-4 font-semibold">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-muted/30 align-top">
                      <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-mono font-semibold">{log.sku || log.productId}</p>
                        <p className="text-[11px] text-muted-foreground">{log.productName}</p>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-md bg-muted font-semibold text-[10px]">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-3">{log.adminEmail || "system"}</td>
                      <td className="py-3 px-3 space-y-1 max-w-md">
                        {(log.changes || []).slice(0, 4).map((c, idx) => (
                          <div key={idx} className="text-[11px]">
                            <strong className="text-foreground">{c.field}:</strong>{" "}
                            <span className="text-muted-foreground line-through">
                              {JSON.stringify(c.oldValue)}
                            </span>{" "}
                            → <span className="text-accent font-medium">{JSON.stringify(c.newValue)}</span>
                          </div>
                        ))}
                        {(log.changes?.length || 0) > 4 && (
                          <p className="text-[10px] text-muted-foreground">
                            +{log.changes.length - 4} more field(s)
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">{log.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} logs)
              </span>
              <div className="flex gap-1.5">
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

export default AdminAuditLogs;
