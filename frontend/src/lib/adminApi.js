import api, { getAuthToken } from "@/lib/api";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

const buildQuery = (params = {}) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      qs.set(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : "";
};

const downloadBlob = async (endpoint, filenameFallback) => {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Download failed (${res.status})`);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : filenameFallback;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const adminApi = {
  // Dashboard Stats
  getStats: () => api.get("/admin/products/stats"),

  // Products CRUD & Queries
  getProducts: (params) => api.get(`/admin/products${buildQuery(params)}`),
  getProduct: (id) => api.get(`/admin/products/${encodeURIComponent(id)}`),
  getSortableProducts: () => api.get("/admin/products/sort-order"),
  reorderWebsiteProducts: (orderedIds) =>
    api.patch("/admin/products/sort-order", { orderedIds }),
  checkWebsiteSortOrder: (params) =>
    api.get(`/admin/products/sort-order/check${buildQuery(params)}`),
  createProduct: (data) => api.post("/admin/products", data),
  updateProduct: (id, data) => api.put(`/admin/products/${encodeURIComponent(id)}`, data),
  deleteProduct: (id, permanent = false) =>
    api.delete(`/admin/products/${encodeURIComponent(id)}${permanent ? "?permanent=true" : ""}`),
  restoreProduct: (id) => api.patch(`/admin/products/${encodeURIComponent(id)}/restore`, {}),

  // Quick Toggles & Stock
  togglePopular: (id, isPopular) =>
    api.patch(`/admin/products/${encodeURIComponent(id)}/popular`, { isPopular }),
  toggleFeatured: (id, isFeatured) =>
    api.patch(`/admin/products/${encodeURIComponent(id)}/featured`, { isFeatured }),
  toggleAvailability: (id, payload) =>
    api.patch(`/admin/products/${encodeURIComponent(id)}/availability`, payload),
  toggleVisibility: (id, isVisible) =>
    api.patch(`/admin/products/${encodeURIComponent(id)}/visibility`, { isVisible }),
  updateStock: (id, payload) =>
    api.patch(`/admin/products/${encodeURIComponent(id)}/stock`, payload),

  // Bulk Actions
  bulkAction: (productIds, action, value) =>
    api.post("/admin/products/bulk", { productIds, action, value }),

  // Categories
  getCategories: (includeArchived = false) =>
    api.get(`/admin/categories${includeArchived ? "?includeArchived=true" : ""}`),
  createCategory: (data) => api.post("/admin/categories", data),
  updateCategory: (id, data) => api.put(`/admin/categories/${encodeURIComponent(id)}`, data),
  toggleCategoryVisibility: (id, isVisible) =>
    api.patch(`/admin/categories/${encodeURIComponent(id)}/visibility`, { isVisible }),
  deleteCategory: (id, hard = false) =>
    api.delete(`/admin/categories/${encodeURIComponent(id)}${hard ? "?hard=true" : ""}`),

  // Excel Import & Export
  downloadTemplate: () =>
    downloadBlob("/admin/products/import/template", "FloorFirst_Product_Master_Template.xlsx"),

  previewImport: async (file) => {
    const token = getAuthToken();
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${API_BASE_URL}/admin/products/import/preview`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || "Failed to parse uploaded spreadsheet");
      err.data = data;
      throw err;
    }
    return data;
  },

  confirmImport: (previewId, skipInvalid = true) =>
    api.post("/admin/products/import", { previewId, skipInvalid }),

  cancelImport: (previewId) =>
    api.post(`/admin/products/import/${encodeURIComponent(previewId)}/cancel`, {}),

  getImportHistory: (params) => api.get(`/admin/products/import/history${buildQuery(params)}`),

  downloadImportErrors: (historyId) =>
    downloadBlob(`/admin/products/import/errors/${encodeURIComponent(historyId)}`, `import-errors-${historyId}.xlsx`),

  exportProducts: (params = {}) => {
    const fmt = params.format || "xlsx";
    return downloadBlob(`/admin/products/export${buildQuery(params)}`, `floor-first-products.${fmt}`);
  },

  // Audit Logs
  getAuditLogs: (params) => api.get(`/admin/products/audit-logs${buildQuery(params)}`),

  // Website Settings
  getWebsiteSettings: () => api.get("/admin/website-settings"),
  updateContactSettings: (payload) =>
    api.put("/admin/website-settings/contact", payload),

  // Image Upload
  uploadImage: async (file) => {
    const token = getAuthToken();
    const formData = new FormData();
    formData.append("image", file);
    const res = await fetch(`${API_BASE_URL}/admin/upload`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Failed to upload image");
    }
    return data;
  },

  // AI Content & Image Generation
  aiGenerateDescription: (product) => api.post("/ai/generate-description", { product }),
  aiGenerateImages: (product, count = 5) => api.post("/ai/generate-images", { product, count }),
  aiRegenerateImage: (product, variationKey, referenceImageUrl = "") =>
    api.post("/ai/regenerate-image", { product, variationKey, referenceImageUrl }),
  aiCleanupUnusedImages: (urls = []) => api.post("/ai/cleanup-unused", { urls }),
};
