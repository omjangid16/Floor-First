import express from "express";
import { protect, requireAdmin } from "../middleware/auth.js";
import {
  getAdminCategories,
  createCategory,
  updateCategory,
  toggleCategoryVisibility,
  deleteCategory,
} from "../controllers/categoryController.js";

const router = express.Router();

router.use(protect, requireAdmin);

router.route("/").get(getAdminCategories).post(createCategory);
router.patch("/:id/visibility", toggleCategoryVisibility);
router
  .route("/:id")
  .put(updateCategory)
  .patch(updateCategory)
  .delete(deleteCategory);

export default router;
