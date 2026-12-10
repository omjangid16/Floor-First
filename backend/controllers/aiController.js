import Product from "../models/Product.js";
import {
  generateProductDescriptions,
  generateProductImages,
  regenerateSingleProductImage,
} from "../services/aiService.js";
import { deleteLocalAiUpload } from "../utils/imageStorage.js";

const activeLocks = new Set();
const rateLimitBuckets = new Map();

const checkRateLimit = (adminId) => {
  const windowMs = Math.max(10000, Number(process.env.AI_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000);
  const maxRequests = Math.max(1, Number(process.env.AI_RATE_LIMIT_MAX) || 25);
  const now = Date.now();
  const key = String(adminId || "anon");
  const history = (rateLimitBuckets.get(key) || []).filter((ts) => now - ts < windowMs);

  if (history.length >= maxRequests) {
    return false;
  }
  history.push(now);
  rateLimitBuckets.set(key, history);
  return true;
};

const runGuardedAiAction = async (req, res, next, actionKey, handler) => {
  const adminId = req.user?._id?.toString() || req.user?.email || "admin";
  const lockKey = `${adminId}:${actionKey}`;

  if (activeLocks.has(lockKey)) {
    return res.status(429).json({
      message: "An AI generation request is already in progress. Please wait for it to finish.",
    });
  }

  if (!checkRateLimit(adminId)) {
    return res.status(429).json({
      message: "AI request limit reached for now. Please wait a few minutes before generating more content.",
    });
  }

  activeLocks.add(lockKey);
  try {
    const result = await handler();
    return res.json(result);
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    return next(error);
  } finally {
    activeLocks.delete(lockKey);
  }
};

// @desc    Generate SEO & customer-ready product descriptions via AI
// @route   POST /api/ai/generate-description
export const generateDescriptionController = async (req, res, next) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const productInput = body.product && typeof body.product === "object" ? body.product : body;

  return runGuardedAiAction(req, res, next, "description", () =>
    generateProductDescriptions(productInput)
  );
};

// @desc    Generate 4-5 consistent product images via AI and store permanently
// @route   POST /api/ai/generate-images
export const generateImagesController = async (req, res, next) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const productInput = body.product && typeof body.product === "object" ? body.product : body;
  const count = body.count ?? 5;

  return runGuardedAiAction(req, res, next, "images", () =>
    generateProductImages(productInput, { count })
  );
};

// @desc    Regenerate a single AI product image variation slot
// @route   POST /api/ai/regenerate-image
export const regenerateImageController = async (req, res, next) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const productInput = body.product && typeof body.product === "object" ? body.product : body;
  const variationKey = body.variationKey || body.imageType || "";
  const referenceImageUrl = body.referenceImageUrl || "";

  return runGuardedAiAction(req, res, next, `regen-${variationKey}`, () =>
    regenerateSingleProductImage(productInput, { variationKey, referenceImageUrl })
  );
};

// @desc    Safely remove unattached temporary local AI assets discarded by admin
// @route   POST /api/ai/cleanup-unused
export const cleanupUnusedAiImagesController = async (req, res, next) => {
  try {
    const urls = Array.isArray(req.body?.urls) ? req.body.urls.slice(0, 20) : [];
    let removedCount = 0;

    for (const rawUrl of urls) {
      if (typeof rawUrl !== "string" || (!rawUrl.startsWith("/uploads/ai-") && !rawUrl.startsWith("https://res.cloudinary.com/"))) continue;

      const inUse = await Product.exists({
        $or: [
          { thumbnail: rawUrl },
          { image: rawUrl },
          { gallery: rawUrl },
          { "images.url": rawUrl },
          { swatchImageUrl: rawUrl },
          { installationImageUrl: rawUrl },
        ],
      });

      if (!inUse) {
        const deleted = await deleteLocalAiUpload(rawUrl);
        if (deleted) removedCount++;
      }
    }

    res.json({ removedCount });
  } catch (error) {
    next(error);
  }
};
