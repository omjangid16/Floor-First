import express from "express";
import { getPublicWebsiteSettings } from "../controllers/websiteSettingsController.js";

const router = express.Router();

router.get("/", getPublicWebsiteSettings);

export default router;
