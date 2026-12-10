import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Pencil,
  Archive,
  Eye,
  EyeOff,
  FolderTree,
  Search,
  Trash2,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { invalidateCatalogQueries } from "@/hooks/useCatalog";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

const emptyForm = {
  name: "",
  slug: "",
  legacyId: "",
  parentCategory: "",
  categoryGroup: "",
  description: "",
  benefitText: "",
  badge: "",
  image: "",
  startingPrice: "",
  sortOrder: 0,
  isVisible: true,
};

const AdminCategories = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [viewFilter, setViewFilter] = useState("types");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-categories", includeArchived],
    queryFn: () => adminApi.getCategories(includeArchived),
  });

  const categories = data?.categories || [];
  const parents = categories.filter((c) => c.level === 0 || !c.parentCategory);
  const flooringTypesOnly = categories.filter((c) => c.level === 1 || Boolean(c.parentCategory));
  const filtered = categories.filter((c) => {
    if (viewFilter === "types" && c.level === 0 && !c.parentCategory) return false;
    if (viewFilter === "groups" && (c.level === 1 || Boolean(c.parentCategory))) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name?.toLowerCase().includes(q) ||
      c.slug?.toLowerCase().includes(q) ||
      c.categoryGroup?.toLowerCase().includes(q)
    );
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        parentCategory: form.parentCategory || null,
        startingPrice: form.startingPrice === "" ? 0 : Number(form.startingPrice),
        sortOrder: Number(form.sortOrder) || 0,
      };
      if (editingCategory) {
        return adminApi.updateCategory(editingCategory.id, payload);
      }
      return adminApi.createCategory(payload);
    },
    onSuccess: async (res) => {
      await invalidateCatalogQueries(queryClient);
      toast({ title: "Saved", description: res?.message || "Category saved." });
      setModalOpen(false);
      setEditingCategory(null);
      setForm(emptyForm);
    },
    onError: (err) => {
      toast({ title: "Could not save category", description: err.message, variant: "destructive" });
    },
  });

  const visMutation = useMutation({
    mutationFn: ({ id, isVisible }) => adminApi.toggleCategoryVisibility(id, isVisible),
    onSuccess: async () => {
      await invalidateCatalogQueries(queryClient);
      toast({ title: "Visibility updated" });
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, hard }) => adminApi.deleteCategory(id, hard),
    onSuccess: async (res) => {
      await invalidateCatalogQueries(queryClient);
      toast({ title: "Category updated", description: res?.message });
      setConfirmDelete(null);
    },
    onError: (err) => {
      toast({ title: "Action blocked", description: err.message, variant: "destructive" });
      setConfirmDelete(null);
    },
  });

  const openCreate = () => {
    setEditingCategory(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditingCategory(cat);
    setForm({
      name: cat.name || "",
      slug: cat.slug || "",
      legacyId: cat.legacyId || "",
      parentCategory:
        typeof cat.parentCategory === "object" ? cat.parentCategory?.id || "" : cat.parentCategory || "",
      categoryGroup: cat.categoryGroup || "",
      description: cat.description || "",
      benefitText: cat.benefitText || "",
      badge: cat.badge || "",
      image: cat.image || "",
      startingPrice: cat.startingPrice || "",
      sortOrder: cat.sortOrder || 0,
      isVisible: cat.isVisible ?? true,
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-luxury flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">
            Flooring Types ({flooringTypesOnly.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Dynamically powers customer flooring type pages, filters, and product classification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 text-xs">
            {[
              { id: "types", label: `Flooring Types (${flooringTypesOnly.length})` },
              { id: "groups", label: `Groups (${parents.length})` },
              { id: "all", label: `All (${categories.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                  viewFilter === tab.id
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search flooring types..."
              className="pl-8 pr-3 py-2 rounded-xl border border-border bg-background text-xs outline-none"
            />
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl border border-border bg-background cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="accent-burnt-orange"
            />
            Show Archived
          </label>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl gradient-accent text-accent-foreground text-xs font-semibold hover:opacity-90"
          >
            <Plus className="w-3.5 h-3.5" /> Add Flooring Type
          </button>
        </div>
      </div>

      {/* Flooring Type Table */}
      <div className="bg-card border border-border rounded-2xl shadow-luxury overflow-hidden">
        {isLoading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl bg-muted/60 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FolderTree className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm font-bold text-foreground">No flooring types found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="py-3 px-4 font-semibold">Flooring Type Name</th>
                  <th className="py-3 px-3 font-semibold">Slug</th>
                  <th className="py-3 px-3 font-semibold">Parent / Group</th>
                  <th className="py-3 px-3 font-semibold">Starting Price</th>
                  <th className="py-3 px-3 font-semibold">Products</th>
                  <th className="py-3 px-3 font-semibold text-center">Visible</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((cat) => (
                  <tr
                    key={cat.id}
                    className={`hover:bg-muted/30 transition-colors ${cat.isArchived ? "opacity-55" : ""}`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {cat.image ? (
                          <img
                            src={cat.image}
                            alt={cat.name}
                            className="w-8 h-8 rounded-lg object-cover border border-border"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center">
                            <FolderTree className="w-4 h-4 text-muted-foreground" />
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-foreground">
                            {cat.level === 1 && <span className="text-muted-foreground mr-1">↳</span>}
                            {cat.name}
                          </p>
                          {cat.benefitText && (
                            <p className="text-[10px] text-muted-foreground">{cat.benefitText}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px]">{cat.slug}</td>
                    <td className="py-3 px-3">
                      {cat.parentCategory?.name || (
                        <span className="px-2 py-0.5 rounded-md bg-muted font-medium">Top-Level</span>
                      )}
                      {cat.categoryGroup && (
                        <p className="text-[10px] text-muted-foreground mt-0.5">{cat.categoryGroup}</p>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {cat.startingPrice > 0 ? `AED ${cat.startingPrice}` : "—"}
                    </td>
                    <td className="py-3 px-3 font-semibold">{cat.productCount ?? 0}</td>
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() =>
                          visMutation.mutate({ id: cat.id, isVisible: !cat.isVisible })
                        }
                        className={`p-1.5 rounded-lg ${
                          cat.isVisible
                            ? "text-emerald-600 bg-emerald-500/10"
                            : "text-muted-foreground bg-muted"
                        }`}
                      >
                        {cat.isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEdit(cat)}
                          className="p-1.5 rounded-lg hover:bg-muted text-foreground"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {!cat.isArchived && (
                          <button
                            onClick={() =>
                              setConfirmDelete({
                                id: cat.id,
                                name: cat.name,
                                hard: false,
                              })
                            }
                            className="p-1.5 rounded-lg hover:bg-amber-500/10 text-amber-700"
                            title="Archive Category"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() =>
                            setConfirmDelete({
                              id: cat.id,
                              name: cat.name,
                              hard: true,
                            })
                          }
                          className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive"
                          title="Delete Permanently"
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
        )}
      </div>

      {/* Create/Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingCategory ? "Edit Flooring Type" : "Create Flooring Type"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Flooring Type Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Slug (auto if blank)</label>
                <input
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="e.g. porcelain-tiles"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Parent Category</label>
                <select
                  value={form.parentCategory}
                  onChange={(e) => setForm({ ...form, parentCategory: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                >
                  <option value="">None (Top-level Category)</option>
                  {parents
                    .filter((p) => p.id !== editingCategory?.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Category Group (Excel Master)</label>
                <input
                  value={form.categoryGroup}
                  onChange={(e) => setForm({ ...form, categoryGroup: e.target.value })}
                  placeholder="e.g. Tiles & Ceramic"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Starting Price (AED)</label>
                <input
                  type="number"
                  min="0"
                  value={form.startingPrice}
                  onChange={(e) => setForm({ ...form, startingPrice: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Sort Order</label>
                <input
                  type="number"
                  value={form.sortOrder}
                  onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold block mb-1">Category Image URL</label>
              <input
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
                placeholder="https://... or /uploads/..."
                className="w-full px-3 py-2 rounded-xl border border-border bg-background"
              />
            </div>

            <div>
              <label className="font-semibold block mb-1">Benefit Tagline</label>
              <input
                value={form.benefitText}
                onChange={(e) => setForm({ ...form, benefitText: e.target.value })}
                placeholder="e.g. Ultra-durable & low maintenance"
                className="w-full px-3 py-2 rounded-xl border border-border bg-background"
              />
            </div>

            <div>
              <label className="font-semibold block mb-1">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-border bg-background"
              />
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isVisible}
                onChange={(e) => setForm({ ...form, isVisible: e.target.checked })}
                className="accent-burnt-orange"
              />
              <span className="font-medium">Visible on Storefront</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-border font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="px-5 py-2 rounded-xl gradient-accent text-accent-foreground font-semibold"
              >
                {saveMutation.isPending ? "Saving..." : "Save Category"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Archive/Delete */}
      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmDelete?.hard
                ? `Permanently delete "${confirmDelete?.name}"?`
                : `Archive "${confirmDelete?.name}"?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete?.hard
                ? "Permanent deletion is only allowed if no subcategories or products reference this category. Linked products are never deleted."
                : "Archiving hides this category from navigation while keeping all existing products intact."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                confirmDelete &&
                deleteMutation.mutate({ id: confirmDelete.id, hard: confirmDelete.hard })
              }
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminCategories;
