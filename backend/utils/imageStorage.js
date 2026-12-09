import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, "../uploads");

export const ALLOWED_IMAGE_MIMES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
];

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

/**
 * Validates actual image magic bytes so HTML error pages or corrupt payloads are rejected.
 */
export const detectImageFormat = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // AVIF: ....ftypavif / avis
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii");
    if (brand === "avif" || brand === "avis" || brand === "mif1") {
      return "image/avif";
    }
  }

  return null;
};

/**
 * Persists an image buffer to Cloudinary (when configured) or local backend/uploads.
 * Returns { url, provider, publicId?, mimeType, sizeBytes }.
 */
export const saveImageBufferToStorage = async ({
  buffer,
  mimeType = "image/png",
  originalName = "image.png",
  prefix = "ff",
  maxBytes = 10 * 1024 * 1024,
  requireMagicBytes = true,
}) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const err = new Error("Generated or uploaded image buffer is empty");
    err.statusCode = 400;
    throw err;
  }
  if (buffer.length > maxBytes) {
    const err = new Error(`Image exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB)`);
    err.statusCode = 400;
    throw err;
  }

  const normalizedMime = String(mimeType || "").toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.includes(normalizedMime)) {
    const err = new Error("Unsupported image format. Please use JPG, PNG, WebP, or AVIF.");
    err.statusCode = 400;
    throw err;
  }

  const detectedMime = detectImageFormat(buffer);
  if (requireMagicBytes && !detectedMime) {
    const err = new Error("Invalid image binary data");
    err.statusCode = 422;
    throw err;
  }

  const effectiveMime = detectedMime || normalizedMime;
  const safeExt =
    MIME_TO_EXT[effectiveMime] ||
    MIME_TO_EXT[normalizedMime] ||
    (path.extname(originalName || "").toLowerCase() || ".png");
  const safeFileName = originalName || `${prefix}${safeExt}`;

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  // Option 1: Upload to Cloudinary when credentials are configured
  if (cloudName && apiKey && apiSecret) {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = process.env.CLOUDINARY_FOLDER || "floor-first/products";
    const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash("sha1").update(signaturePayload).digest("hex");

    const form = new FormData();
    const blob = new Blob([buffer], { type: effectiveMime });
    form.append("file", blob, safeFileName);
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("folder", folder);
    form.append("signature", signature);

    const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    const uploadData = await uploadRes.json().catch(() => ({}));
    if (!uploadRes.ok || !uploadData.secure_url) {
      throw new Error(uploadData?.error?.message || "Cloudinary upload failed");
    }

    return {
      url: uploadData.secure_url,
      provider: "cloudinary",
      publicId: uploadData.public_id,
      mimeType: effectiveMime,
      sizeBytes: buffer.length,
    };
  }

  // Option 2: Local disk persistence under backend/uploads
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  const safePrefix = String(prefix || "ff").replace(/[^a-z0-9_-]/gi, "").slice(0, 12) || "ff";
  const filename = `${safePrefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${safeExt}`;
  const targetPath = path.join(UPLOADS_DIR, filename);

  await fs.promises.writeFile(targetPath, buffer);

  return {
    url: `/uploads/${filename}`,
    provider: "local",
    mimeType: effectiveMime,
    sizeBytes: buffer.length,
  };
};

/**
 * Safely deletes a temporary local AI-generated file when discarded by an admin
 * before being saved to any product. Never touches non-AI uploads or files outside /uploads.
 */
export const deleteLocalAiUpload = async (assetUrl = "") => {
  if (typeof assetUrl !== "string" || !assetUrl.startsWith("/uploads/ai-")) {
    return false;
  }
  const filename = path.basename(assetUrl);
  if (!/^ai-[a-zA-Z0-9._-]+$/.test(filename)) {
    return false;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return false;
  }
  try {
    await fs.promises.unlink(resolved);
    return true;
  } catch (err) {
    if (err.code === "ENOENT") return false;
    throw err;
  }
};
