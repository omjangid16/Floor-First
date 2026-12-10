import express from "express";
import { protect, requireAdmin } from "../middleware/auth.js";
import {
  getAdminWebsiteSettings,
  updateContactInformationSettings,
} from "../controllers/websiteSettingsController.js";

const router = express.Router();

router.use(protect, requireAdmin);

router.get("/", getAdminWebsiteSettings);
router.put("/", updateContactInformationSettings);
router.put("/contact", updateContactInformationSettings);

export default router;
