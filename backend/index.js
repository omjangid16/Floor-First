import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import mongoose from "mongoose";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { connectDB } from "./config/db.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";
import { protect, requireAdmin } from "./middleware/auth.js";
import { uploadProductImage } from "./controllers/uploadController.js";

// Route imports
import authRoutes from "./routes/authRoutes.js";
import addressRoutes from "./routes/addressRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import quoteRoutes from "./routes/quoteRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import adminProductRoutes from "./routes/adminProductRoutes.js";
import adminCategoryRoutes from "./routes/adminCategoryRoutes.js";
import websiteSettingsRoutes from "./routes/websiteSettingsRoutes.js";
import adminWebsiteSettingsRoutes from "./routes/adminWebsiteSettingsRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, ".env");
dotenv.config({ path: envPath });

// Hot-reload backend/.env changes in local development without manual restart
if (process.env.NODE_ENV !== "production" && process.env.PORT !== "0" && fs.existsSync(envPath)) {
  fs.watchFile(envPath, { interval: 1000 }, () => {
    try {
      const parsed = dotenv.parse(fs.readFileSync(envPath));
      for (const [k, v] of Object.entries(parsed)) {
        process.env[k] = v;
      }
    } catch {
      // ignore transient read errors while file is being saved
    }
  });
}

const app = express();
const PORT = process.env.PORT || 5000;

// Trust reverse proxies (AWS ALB, CloudFront, App Runner)
app.set("trust proxy", 1);

// Connect to MongoDB
connectDB();

const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

function buildAllowedOrigins(rawOrigin, isDevelopment) {
  if (!rawOrigin) return "*";
  const entries = rawOrigin.split(",").map((s) => s.trim()).filter(Boolean);
  if (entries.length === 0) return "*";
  if (!isDevelopment) return entries;

  const expanded = new Set(entries);
  for (const entry of entries) {
    try {
      const parsed = new URL(entry);
      if (LOOPBACK_HOSTS.includes(parsed.hostname)) {
        for (const host of LOOPBACK_HOSTS) {
          expanded.add(`${parsed.protocol}//${host}${parsed.port ? `:${parsed.port}` : ""}`);
        }
      }
    } catch {
      // Preserve non-URL origin entries verbatim without failing startup
    }
  }
  return Array.from(expanded);
}

// CORS configuration (supports comma-separated origins from CLIENT_ORIGIN or allows all)
const allowedOrigins = buildAllowedOrigins(
  process.env.CLIENT_ORIGIN,
  process.env.NODE_ENV !== "production"
);

app.use(
  cors({
    origin: allowedOrigins === "*" ? "*" : allowedOrigins,
    credentials: allowedOrigins !== "*",
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

// Serve uploaded product media assets if local storage fallback is used
const uploadsDir = path.resolve(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use("/uploads", express.static(uploadsDir));

// Health check endpoint (reports status, DB connection state, and active port)
app.get("/api/health", (req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStatusMap = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };
  res.json({
    status: "ok",
    service: "Floor First API",
    database: dbStatusMap[dbState] || "unknown",
    port: Number(PORT),
    timestamp: new Date().toISOString(),
  });
});

// Public & Customer API Routes
app.use("/api/auth", authRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/quotes", quoteRoutes);
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/website-settings", websiteSettingsRoutes);

// Admin API Routes (protected + role=admin enforced)
app.use("/api/admin/products", adminProductRoutes);
app.use("/api/admin/categories", adminCategoryRoutes);
app.use("/api/admin/website-settings", adminWebsiteSettingsRoutes);
app.use("/api/ai", aiRoutes);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

app.post(
  "/api/admin/upload",
  protect,
  requireAdmin,
  (req, res, next) => {
    imageUpload.single("image")(req, res, (err) => {
      if (err) {
        return res.status(400).json({ message: err.message || "Invalid image upload" });
      }
      next();
    });
  },
  uploadProductImage
);

// In production or full-stack deployment, serve frontend static build if it exists
const frontendDistPath = path.resolve(__dirname, "../frontend/dist");
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.originalUrl.startsWith("/api")) {
      return next();
    }
    res.sendFile(path.join(frontendDistPath, "index.html"));
  });
}

// Error Handling Middleware
app.use(notFound);
app.use(errorHandler);

// Start Server - bind dual-stack (or explicit HOST if configured) so both IPv4 and IPv6 localhost work
const HOST = process.env.HOST;
const onListen = () => {
  console.log(`[Server] Express server running on port ${PORT} in ${process.env.NODE_ENV || "development"} mode`);
  console.log(`[Server] Health check available at: http://localhost:${PORT}/api/health`);
};
const server = HOST ? app.listen(PORT, HOST, onListen) : app.listen(PORT, onListen);

// Graceful shutdown handler for AWS ECS / App Runner / Docker container lifecycle
const handleShutdown = (signal) => {
  console.log(`[Server] Received ${signal}. Starting graceful shutdown...`);
  server.close(async () => {
    console.log("[Server] HTTP server closed.");
    try {
      await mongoose.connection.close(false);
      console.log("[MongoDB] Database connection closed cleanly.");
      process.exit(0);
    } catch (err) {
      console.error("[MongoDB] Error during connection close:", err);
      process.exit(1);
    }
  });

  setTimeout(() => {
    console.error("[Server] Forcefully terminating process after 10s timeout");
    process.exit(1);
  }, 10000).unref();
};

process.on("SIGTERM", () => handleShutdown("SIGTERM"));
process.on("SIGINT", () => handleShutdown("SIGINT"));

export { server };
export default app;
