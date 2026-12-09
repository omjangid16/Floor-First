import express from "express";
import { protect, requireAdmin } from "../middleware/auth.js";
import {
  generateDescriptionController,
  generateImagesController,
  regenerateImageController,
  cleanupUnusedAiImagesController,
} from "../controllers/aiController.js";

const router = express.Router();

// Strictly restricted to authenticated administrators
router.use(protect, requireAdmin);

router.post("/generate-description", generateDescriptionController);
router.post("/generate-images", generateImagesController);
router.post("/regenerate-image", regenerateImageController);
router.post("/cleanup-unused", cleanupUnusedAiImagesController);

export default router;
