import express from "express";
import {
  getProducts,
  getPopularProducts,
  getFeaturedProducts,
  getProductsByCategory,
  getProductBySlug,
  getProductById,
  lookupProducts,
} from "../controllers/productController.js";

const router = express.Router();

router.get("/", getProducts);
router.get("/popular", getPopularProducts);
router.get("/featured", getFeaturedProducts);
router.post("/lookup", lookupProducts);
router.get("/category/:slug", getProductsByCategory);
router.get("/slug/:slug", getProductBySlug);
router.get("/:id", getProductById);

export default router;
