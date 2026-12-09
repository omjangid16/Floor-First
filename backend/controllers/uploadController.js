import { ALLOWED_IMAGE_MIMES, saveImageBufferToStorage } from "../utils/imageStorage.js";

export const uploadProductImage = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No image file provided" });
    }

    if (!ALLOWED_IMAGE_MIMES.includes(req.file.mimetype)) {
      return res
        .status(400)
        .json({ message: "Unsupported image format. Please upload JPG, PNG, WebP, or AVIF." });
    }

    const stored = await saveImageBufferToStorage({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
      prefix: "ff",
      maxBytes: 5 * 1024 * 1024,
      requireMagicBytes: false, // Preserve existing manual upload flexibility
    });

    if (stored.provider === "cloudinary") {
      return res.status(201).json({
        url: stored.url,
        provider: "cloudinary",
        publicId: stored.publicId,
      });
    }

    return res.status(201).json({
      url: stored.url,
      provider: "local",
      note: "Stored locally under /uploads. Configure CLOUDINARY_* environment variables for cloud CDN persistence in production.",
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    next(error);
  }
};
