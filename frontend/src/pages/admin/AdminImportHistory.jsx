import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, Download, ChevronLeft, ChevronRight } from "lucide-react";
import { adminApi } from "@/lib/adminApi";

const AdminImportHistory = () => {
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-import-history", page],
    queryFn: () => adminApi.getImportHistory({ page, limit: 15 }),
  });

  const history = data?.history || [];
  const pagination = data?.pagination || { total: 0, page: 1, totalPages: 1 };

  return (
    <div className="bg-card border border-border rounded-2xl shadow-luxury overflow-hidden">
      <div className="p-5 border-b border-border flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-foreground">Excel Import History</h2>
          <p className="text-xs text-muted-foreground">
            Track spreadsheet uploads, validation errors, and applied SKU counts.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="p-8 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 rounded-xl bg-muted/60 animate-pulse" />
          ))}
        </div>
      ) : history.length === 0 ? (
        <div className="p-12 text-center">
          <History className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm font-bold text-foreground">No Excel imports recorded yet</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-3 font-semibold">File</th>
                  <th className="py-3 px-3 font-semibold">Admin</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-3 font-semibold">Created</th>
                  <th className="py-3 px-3 font-semibold">Updated</th>
                  <th className="py-3 px-3 font-semibold">Errors</th>
                  <th className="py-3 px-4 font-semibold text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/30">
                    <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 font-semibold">{item.fileName}</td>
                    <td className="py-3 px-3">{item.adminEmail}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          item.status === "completed"
                            ? "bg-emerald-500/10 text-emerald-700"
                            : item.status === "cancelled"
                            ? "bg-muted text-muted-foreground"
                            : item.status === "failed"
                            ? "bg-red-500/10 text-red-700"
                            : "bg-blue-500/10 text-blue-700"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-emerald-700">
                      {item.summary?.appliedCreated ?? 0}
                    </td>
                    <td className="py-3 px-3 font-semibold text-blue-700">
                      {item.summary?.appliedUpdated ?? 0}
                    </td>
                    <td className="py-3 px-3 font-semibold text-red-700">
                      {item.errors?.length ?? 0}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {item.errors?.length > 0 ? (
                        <button
                          onClick={() => adminApi.downloadImportErrors(item.id)}
                          className="inline-flex items-center gap-1 text-accent font-semibold hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" /> Errors
                        </button>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Page {pagination.page} of {pagination.totalPages}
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
  );
};

export default AdminImportHistory;
