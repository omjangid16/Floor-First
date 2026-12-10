import express from "express";
import multer from "multer";
import { protect, requireAdmin } from "../middleware/auth.js";
import {
  getAdminProductStats,
  getAdminProducts,
  getAdminProductById,
  createAdminProduct,
  updateAdminProduct,
  deleteAdminProduct,
  restoreAdminProduct,
  toggleProductPopular,
  toggleProductFeatured,
  toggleProductAvailability,
  toggleProductVisibility,
  updateProductStock,
  bulkUpdateProducts,
  getAuditLogs,
  getSortableProducts,
  reorderWebsiteProducts,
  checkWebsiteSortOrder,
} from "../controllers/adminProductController.js";
import {
  downloadImportTemplate,
  previewExcelImport,
  confirmExcelImport,
  cancelExcelImport,
  getImportHistory,
  downloadImportErrorReport,
  exportProducts,
} from "../controllers/excelController.js";

const router = express.Router();

const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB limit for Excel/CSV uploads
  },
  fileFilter: (req, file, cb) => {
    const ext = (file.originalname || "").split(".").pop()?.toLowerCase();
    if (["xlsx", "csv"].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only .xlsx and .csv files are supported"));
    }
  },
});

const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "File exceeds maximum allowed size of 10 MB" });
    }
    return res.status(400).json({ message: err.message });
  }
  if (err) {
    return res.status(400).json({ message: err.message });
  }
  next();
};

// All admin product endpoints require authenticated admin user
router.use(protect, requireAdmin);

// Static / specialized routes first
router.get("/stats", getAdminProductStats);
router.get("/sort-order", getSortableProducts);
router.patch("/sort-order", reorderWebsiteProducts);
router.get("/sort-order/check", checkWebsiteSortOrder);
router.post("/bulk", bulkUpdateProducts);
router.get("/audit-logs", getAuditLogs);

// Excel Import & Export routes
router.get("/import/template", downloadImportTemplate);
router.post(
  "/import/preview",
  (req, res, next) => {
    excelUpload.single("file")(req, res, (err) => handleMulterError(err, req, res, next));
  },
  previewExcelImport
);
router.post("/import", confirmExcelImport);
router.post("/import/:id/cancel", cancelExcelImport);
router.get("/import/history", getImportHistory);
router.get("/import/errors/:id", downloadImportErrorReport);
router.get("/export", exportProducts);

// CRUD routes
router.route("/").get(getAdminProducts).post(createAdminProduct);

// Single product routes
router.get("/:id/audit-logs", getAuditLogs);
router.patch("/:id/restore", restoreAdminProduct);
router.patch("/:id/popular", toggleProductPopular);
router.patch("/:id/featured", toggleProductFeatured);
router.patch("/:id/availability", toggleProductAvailability);
router.patch("/:id/visibility", toggleProductVisibility);
router.patch("/:id/stock", updateProductStock);

router
  .route("/:id")
  .get(getAdminProductById)
  .put(updateAdminProduct)
  .patch(updateAdminProduct)
  .delete(deleteAdminProduct);

export default router;
