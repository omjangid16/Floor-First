import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, "../uploads");

// Isolated test DB and dynamic port
process.env.MONGO_URI = process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:27017/floor_first_test_ai";
process.env.PORT = "0";
process.env.ADMIN_EMAIL = "aiadmin@floorfirst.ae";
process.env.ADMIN_PASSWORD = "AdminSecret123!";
process.env.DEMO_USER_EMAIL = "aiuser@floorfirst.ae";
process.env.DEMO_USER_PASSWORD = "UserSecret123!";

const realFetch = globalThis.fetch;

const { default: app, server } = await import("../index.js");
const { seedAllData } = await import("../utils/seedService.js");

const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const waitForServerPort = async () => {
  for (let i = 0; i < 40; i++) {
    const addr = server.address();
    if (addr && typeof addr === "object" && addr.port) return addr.port;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("HTTP server did not bind in time");
};

const port = await waitForServerPort();
const BASE_URL = `http://127.0.0.1:${port}/api`;

const waitForDb = async () => {
  for (let i = 0; i < 40; i++) {
    if (mongoose.connection.readyState === 1) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("MongoDB did not connect in time");
};

const apiJson = async (endpoint, { method = "GET", token = "", body = undefined } = {}) => {
  const res = await realFetch(`${BASE_URL}${endpoint}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const clearAiProviderEnv = () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.CLOUDFLARE_API_KEY;
  delete process.env.CLOUDFLARE_API_TOKEN;
  delete process.env.CLOUDFLARE_ACCOUNT_ID;
  delete process.env.CLOUDFLARE_IMAGE_MODEL;
  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;
  delete process.env.CLOUDINARY_FOLDER;
  delete process.env.CLOUDINARY_URL;
  delete process.env.AI_PROVIDER;
  delete process.env.AI_TEXT_PROVIDER;
  delete process.env.AI_IMAGE_PROVIDER;
  delete process.env.AI_TEXT_MODEL;
  delete process.env.AI_IMAGE_MODEL;
};

describe("AI-Powered Product Description & Image Generation API", () => {
  let adminToken = "";
  let userToken = "";
  const createdUploadFiles = [];

  before(async () => {
    clearAiProviderEnv();
    await waitForDb();
    await mongoose.connection.dropDatabase();
    await seedAllData();

    const adminLogin = await apiJson("/auth/login", {
      method: "POST",
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.data.token;

    const reg = await apiJson("/auth/register", {
      method: "POST",
      body: {
        email: "customer_ai_check@floorfirst.ae",
        password: "password123",
        fullName: "Customer User",
      },
    });
    assert.equal(reg.status, 201);
    userToken = reg.data.token;
  });

  after(async () => {
    globalThis.fetch = realFetch;
    clearAiProviderEnv();
    for (const url of createdUploadFiles) {
      if (url && url.startsWith("/uploads/ai-")) {
        const filePath = path.join(UPLOADS_DIR, path.basename(url));
        if (fs.existsSync(filePath)) {
          await fs.promises.unlink(filePath).catch(() => { });
        }
      }
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it("enforces admin authorization and validates missing keys / input payloads", async () => {
    // 1. Unauthenticated requests blocked
    const unauthDesc = await apiJson("/ai/generate-description", {
      method: "POST",
      body: { name: "Oak Plank", category: "SPC Flooring" },
    });
    assert.equal(unauthDesc.status, 401);

    const unauthImg = await apiJson("/ai/generate-images", {
      method: "POST",
      body: { name: "Oak Plank", category: "SPC Flooring" },
    });
    assert.equal(unauthImg.status, 401);

    // 2. Customer role blocked cleanly
    const userDesc = await apiJson("/ai/generate-description", {
      method: "POST",
      token: userToken,
      body: { name: "Oak Plank", category: "SPC Flooring" },
    });
    assert.equal(userDesc.status, 403);

    const userRegen = await apiJson("/ai/regenerate-image", {
      method: "POST",
      token: userToken,
      body: { name: "Oak Plank", category: "SPC Flooring", variationKey: "main" },
    });
    assert.equal(userRegen.status, 403);

    // 3. Missing active key returns safe 503 message without crashing
    process.env.AI_PROVIDER = "openai";
    delete process.env.AI_TEXT_PROVIDER;
    delete process.env.AI_IMAGE_PROVIDER;
    delete process.env.OPENAI_API_KEY;
    const missingKey = await apiJson("/ai/generate-description", {
      method: "POST",
      token: adminToken,
      body: { name: "Oak Plank", category: "SPC Flooring" },
    });
    assert.equal(missingKey.status, 503);

    // 4. Validation error when required Product Name / Category missing
    process.env.OPENAI_API_KEY = "sk-test-fake-key-for-unit-test";
    const missingName = await apiJson("/ai/generate-description", {
      method: "POST",
      token: adminToken,
      body: { category: "SPC Flooring" },
    });
    assert.equal(missingName.status, 400);
  });

  it("generates structured descriptions & persists selected AI content cleanly via product API", async () => {
    process.env.AI_PROVIDER = "openai";
    delete process.env.AI_TEXT_PROVIDER;
    delete process.env.AI_IMAGE_PROVIDER;
    process.env.OPENAI_API_KEY = "sk-test-fake-key-for-unit-test";
    process.env.AI_TEXT_MODEL = "gpt-4o-mini";

    let capturedOpenAiPayload = null;
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith("https://api.openai.com/")) {
        capturedOpenAiPayload = JSON.parse(init.body);
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    shortDescription:
                      "Waterproof Nordic White Oak SPC plank (1220 × 180 × 5 mm) with a natural matt finish.",
                    description:
                      "Nordic White Oak Rigid SPC offers a stone-plastic composite core designed for modern living and light commercial interiors.\n\nSized at 1220 × 180 mm with a 5 mm thickness and 0.5 mm wear layer, its click-lock system supports fast floating installation.",
                    keyFeatures: [
                      "1220 × 180 × 5 mm rigid plank profile",
                      "0.5 mm wear layer in matt oak finish",
                      "Click-lock floating installation",
                    ],
                    benefits: [
                      "Consistent wood-look grain across full rooms",
                      "Quick adhesive-free click installation",
                    ],
                    recommendedApplications: ["Living Rooms", "Bedrooms", "Offices"],
                    seoTitle: "Nordic White Oak SPC Flooring 5mm | Floor First",
                    seoDescription:
                      "Explore Nordic White Oak 5mm waterproof SPC planks with a 0.5 mm wear layer and matt finish.",
                    seoKeywords: ["white oak spc flooring", "waterproof rigid plank", "5mm spc flooring"],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return realFetch(url, init);
    };

    const res = await apiJson("/ai/generate-description", {
      method: "POST",
      token: adminToken,
      body: {
        product: {
          name: "Nordic White Oak SPC",
          category: "SPC Flooring",
          material: "Stone Plastic Composite",
          colourFamily: "Light Oak",
          finish: "Matt",
          installationOption: "Click-lock / Floating",
          dimensions: { length: "1220", width: "180", thickness: "5", dimensionUnit: "mm" },
          technicalSpecs: { wearLayerThickness: "0.5" },
          space: ["residential", "commercial"],
        },
      },
    });

    assert.equal(res.status, 200);
    assert.equal(capturedOpenAiPayload.model, "gpt-4o-mini");
    assert.ok(capturedOpenAiPayload.messages[1].content.includes("1220"));
    assert.equal(res.data.generated.keyFeatures.length, 3);
    assert.equal(res.data.generated.benefits.length, 2);

    // Save generated fields through existing Admin Product Create API
    const saveRes = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        sku: "FF-AI-TEST-01",
        name: "Nordic White Oak SPC",
        category: "SPC Flooring",
        sellingPrice: 89,
        mrp: 110,
        pricingUnit: "sqm",
        stockQuantity: 200,
        status: "Active",
        isVisible: true,
        shortDescription: res.data.generated.shortDescription,
        description: res.data.generated.description,
        features: res.data.generated.keyFeatures,
        benefits: res.data.generated.benefits,
        useCases: res.data.generated.recommendedApplications,
        seoTitle: res.data.generated.seoTitle,
        seoDescription: res.data.generated.seoDescription,
        seoKeywords: res.data.generated.seoKeywords,
      },
    });
    assert.equal(saveRes.status, 201);
    assert.equal(saveRes.data.product.benefits.length, 2);
    assert.equal(saveRes.data.product.seoKeywords.length, 3);

    // Public API still returns saved product and existing catalog remains intact
    const pubRes = await apiJson("/products/ff-ai-test-01");
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.data.description, res.data.generated.description);
    assert.deepEqual(pubRes.data.features, res.data.generated.keyFeatures);
  });

  it("generates 5 consistent AI images anchored on image #1, regenerates slots, and cleans up unused files", async () => {
    process.env.AI_PROVIDER = "openai";
    delete process.env.AI_TEXT_PROVIDER;
    delete process.env.AI_IMAGE_PROVIDER;
    process.env.OPENAI_API_KEY = "sk-test-fake-key-for-unit-test";
    process.env.AI_IMAGE_MODEL = "gpt-image-1";

    let generationsCount = 0;
    let editsCount = 0;

    globalThis.fetch = async (url, init) => {
      const target = String(url);
      if (target.endsWith("/images/generations")) {
        generationsCount++;
        return new Response(
          JSON.stringify({ output_format: "png", data: [{ b64_json: SAMPLE_PNG_BASE64 }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target.endsWith("/images/edits")) {
        editsCount++;
        assert.ok(init.body instanceof FormData, "Image edits call must send multipart reference image");
        return new Response(
          JSON.stringify({ output_format: "png", data: [{ b64_json: SAMPLE_PNG_BASE64 }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return realFetch(url, init);
    };

    const imgRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 5,
        product: {
          name: "Nordic White Oak SPC",
          category: "SPC Flooring",
          material: "Stone Plastic Composite",
          finish: "Matt",
        },
      },
    });

    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.data.images.length, 5);
    // 1 generation call for Main Product Image + 4 edit calls using Main Product Image as reference
    assert.equal(generationsCount, 1);
    assert.equal(editsCount, 4);

    for (const item of imgRes.data.images) {
      assert.equal(item.status, "ready");
      assert.ok(item.url.startsWith("/uploads/ai-"));
      createdUploadFiles.push(item.url);
    }

    // Regenerate individual slot #3 (texture) using main image reference
    const mainImg = imgRes.data.images[0];
    const oldTextureImg = imgRes.data.images[2];

    const regenRes = await apiJson("/ai/regenerate-image", {
      method: "POST",
      token: adminToken,
      body: {
        variationKey: "texture",
        referenceImageUrl: mainImg.url,
        product: {
          name: "Nordic White Oak SPC",
          category: "SPC Flooring",
          finish: "Matt",
        },
      },
    });
    assert.equal(regenRes.status, 200);
    assert.equal(regenRes.data.image.variationKey, "texture");
    assert.equal(regenRes.data.image.usedReference, true);
    assert.notEqual(regenRes.data.image.url, oldTextureImg.url);
    createdUploadFiles.push(regenRes.data.image.url);

    // Attach 2 selected images (main + regenerated texture) to product, leave oldTextureImg unused
    const attachRes = await apiJson("/admin/products/ff-ai-test-01", {
      method: "PUT",
      token: adminToken,
      body: {
        images: [
          { url: mainImg.url, isPrimary: true, sortOrder: 0, kind: "gallery" },
          { url: regenRes.data.image.url, isPrimary: false, sortOrder: 1, kind: "swatch" },
        ],
      },
    });
    assert.equal(attachRes.status, 200);
    assert.equal(attachRes.data.product.images.length, 2);

    // Cleanup endpoint removes unattached oldTextureImg AND protects attached mainImg
    const cleanupRes = await apiJson("/ai/cleanup-unused", {
      method: "POST",
      token: adminToken,
      body: { urls: [oldTextureImg.url, mainImg.url] },
    });
    assert.equal(cleanupRes.status, 200);
    assert.equal(cleanupRes.data.removedCount, 1);

    assert.equal(
      fs.existsSync(path.join(UPLOADS_DIR, path.basename(mainImg.url))),
      true,
      "Saved product image must never be deleted by cleanup"
    );
    assert.equal(
      fs.existsSync(path.join(UPLOADS_DIR, path.basename(oldTextureImg.url))),
      false,
      "Unused AI image draft must be cleaned up"
    );
  });

  it("supports Gemini text & multimodal reference image generation when AI_PROVIDER=gemini", async () => {
    process.env.AI_PROVIDER = "gemini";
    delete process.env.AI_TEXT_PROVIDER;
    delete process.env.AI_IMAGE_PROVIDER;
    process.env.GEMINI_API_KEY = "AIzaTestFakeGeminiKey";
    process.env.AI_TEXT_MODEL = "gemini-3.5-flash-lite";
    process.env.AI_IMAGE_MODEL = "gemini-2.5-flash-image";

    let textCalls = 0;
    let imageCalls = 0;
    let referenceInlineSeen = 0;

    globalThis.fetch = async (url, init) => {
      const target = String(url);
      if (target.includes("generativelanguage.googleapis.com")) {
        const body = JSON.parse(init.body);
        assert.equal(init.headers["x-goog-api-key"], "AIzaTestFakeGeminiKey");

        if (target.includes("gemini-3.5-flash-lite")) {
          textCalls++;
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          shortDescription: "Classic Calacatta Marble Tile (600 × 600 × 10 mm) in honed finish.",
                          description: "Honest porcelain/marble description grounded in supplied attributes.",
                          keyFeatures: ["600 × 600 × 10 mm dimension", "Honed finish"],
                          benefits: ["Durable indoor surface", "Consistent stone veining"],
                          recommendedApplications: ["Living Rooms", "Bathrooms"],
                          seoTitle: "Calacatta Honed Tile | Floor First",
                          seoDescription: "Explore Calacatta Honed Tile 600 × 600 mm for residential and commercial spaces.",
                          seoKeywords: ["calacatta tile", "honed floor tile"],
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }

        imageCalls++;
        const parts = body?.contents?.[0]?.parts || [];
        if (parts.some((p) => p?.inlineData?.data)) {
          referenceInlineSeen++;
        }
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ inlineData: { mimeType: "image/png", data: SAMPLE_PNG_BASE64 } }],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return realFetch(url, init);
    };

    const gDesc = await apiJson("/ai/generate-description", {
      method: "POST",
      token: adminToken,
      body: {
        product: {
          name: "Calacatta Honed Tile",
          category: "Marble Tiles",
          finish: "Honed",
          dimensions: { length: "600", width: "600", thickness: "10", dimensionUnit: "mm" },
        },
      },
    });
    assert.equal(gDesc.status, 200);
    assert.equal(gDesc.data.provider, "gemini");
    assert.equal(textCalls, 1);

    const gImgs = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 4,
        product: {
          name: "Calacatta Honed Tile",
          category: "Marble Tiles",
          finish: "Honed",
        },
      },
    });
    assert.equal(gImgs.status, 200);
    assert.equal(gImgs.data.provider, "gemini");
    assert.equal(gImgs.data.images.length, 4);
    assert.equal(imageCalls, 4);
    // Variations 2..4 must pass image #1 as inlineData reference
    assert.equal(referenceInlineSeen, 3);
    for (const item of gImgs.data.images) {
      createdUploadFiles.push(item.url);
    }
  });

  it("supports Cloudflare Workers AI image generation via CLOUDFLARE_API_KEY and CLOUDFLARE_ACCOUNT_ID", async () => {
    process.env.AI_TEXT_PROVIDER = "gemini";
    process.env.AI_IMAGE_PROVIDER = "cloudflare";
    delete process.env.CLOUDFLARE_API_KEY;
    delete process.env.CLOUDFLARE_API_TOKEN;
    delete process.env.CLOUDFLARE_ACCOUNT_ID;

    const missingKeyRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 4,
        product: { name: "Carrara Porcelain", category: "Porcelain Tiles" },
      },
    });
    assert.equal(missingKeyRes.status, 503);
    assert.ok(missingKeyRes.data.message.includes("CLOUDFLARE_API_KEY"));

    process.env.CLOUDFLARE_API_KEY = "cf-test-api-key";
    const missingAccountRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 4,
        product: { name: "Carrara Porcelain", category: "Porcelain Tiles" },
      },
    });
    assert.equal(missingAccountRes.status, 503);
    assert.ok(missingAccountRes.data.message.includes("CLOUDFLARE_ACCOUNT_ID"));

    process.env.CLOUDFLARE_ACCOUNT_ID = "cf-account-123";
    process.env.CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

    let cfCalls = 0;
    globalThis.fetch = async (url, init) => {
      const target = String(url);
      if (target.startsWith("https://api.cloudflare.com/client/v4/accounts/cf-account-123/ai/run/@cf/")) {
        cfCalls++;
        assert.equal(init.headers.Authorization, "Bearer cf-test-api-key");
        const parsed = JSON.parse(init.body);
        assert.ok(parsed.prompt.includes("Carrara Porcelain"));

        // Alternate between Flux JSON base64 response and SDXL binary image response
        if (cfCalls <= 4) {
          return new Response(
            JSON.stringify({
              success: true,
              result: { image: SAMPLE_PNG_BASE64 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(Buffer.from(SAMPLE_PNG_BASE64, "base64"), {
          status: 200,
          headers: { "Content-Type": "image/png" },
        });
      }
      return realFetch(url, init);
    };

    const batchRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 4,
        product: {
          name: "Carrara Porcelain",
          category: "Porcelain Tiles",
          finish: "Polished",
        },
      },
    });
    assert.equal(batchRes.status, 200);
    assert.equal(batchRes.data.provider, "cloudflare");
    assert.equal(batchRes.data.model, "@cf/black-forest-labs/flux-1-schnell");
    assert.equal(batchRes.data.images.length, 4);
    assert.equal(cfCalls, 4);
    for (const item of batchRes.data.images) {
      assert.equal(item.status, "ready");
      assert.ok(item.url.startsWith("/uploads/ai-"));
      createdUploadFiles.push(item.url);
    }

    const regenRes = await apiJson("/ai/regenerate-image", {
      method: "POST",
      token: adminToken,
      body: {
        variationKey: "texture",
        product: { name: "Carrara Porcelain", category: "Porcelain Tiles" },
      },
    });
    assert.equal(regenRes.status, 200);
    assert.equal(regenRes.data.provider, "cloudflare");
    assert.equal(cfCalls, 5);
    assert.ok(regenRes.data.image.url.startsWith("/uploads/ai-"));
    createdUploadFiles.push(regenRes.data.image.url);
  });

  it("uploads AI and manual images to Cloudinary CDN when CLOUDINARY_* variables are configured", async () => {
    process.env.AI_IMAGE_PROVIDER = "cloudflare";
    process.env.CLOUDFLARE_API_KEY = "cf-test-api-key";
    process.env.CLOUDFLARE_ACCOUNT_ID = "cf-account-123";
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "cld-key-123";
    process.env.CLOUDINARY_API_SECRET = "cld-secret-xyz";
    process.env.CLOUDINARY_FOLDER = "floor-first/products";

    let cloudinaryUploads = 0;
    let cloudinaryDeletes = 0;

    globalThis.fetch = async (url, init) => {
      const target = String(url);
      if (target.startsWith("https://api.cloudflare.com/client/v4/accounts/cf-account-123/ai/run/")) {
        return new Response(
          JSON.stringify({ success: true, result: { image: SAMPLE_PNG_BASE64 } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target === "https://api.cloudinary.com/v1_1/demo-cloud/image/upload") {
        cloudinaryUploads++;
        const form = init.body;
        assert.ok(form instanceof FormData);
        assert.equal(form.get("folder"), "floor-first/products");
        const publicId = String(form.get("public_id") || "");
        assert.ok(publicId.startsWith("ai-"));
        return new Response(
          JSON.stringify({
            secure_url: `https://res.cloudinary.com/demo-cloud/image/upload/v1700000000/floor-first/products/${publicId}.png`,
            public_id: `floor-first/products/${publicId}`,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target === "https://api.cloudinary.com/v1_1/demo-cloud/image/destroy") {
        cloudinaryDeletes++;
        return new Response(JSON.stringify({ result: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return realFetch(url, init);
    };

    const batchRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 4,
        product: { name: "Oak Engineered Plank", category: "Engineered Wood Flooring" },
      },
    });
    assert.equal(batchRes.status, 200);
    assert.equal(cloudinaryUploads, 4);
    assert.ok(
      batchRes.data.images.every(
        (img) =>
          img.provider === "cloudinary" &&
          img.url.startsWith("https://res.cloudinary.com/demo-cloud/image/upload/")
      )
    );

    const cleanupRes = await apiJson("/ai/cleanup-unused", {
      method: "POST",
      token: adminToken,
      body: { urls: [batchRes.data.images[0].url] },
    });
    assert.equal(cleanupRes.status, 200);
    assert.equal(cleanupRes.data.removedCount, 1);
    assert.equal(cloudinaryDeletes, 1);
  });

  it("respects smaller image batch counts (1, 2, 3) instead of forcing 4+", async () => {
    clearAiProviderEnv();
    process.env.AI_IMAGE_PROVIDER = "cloudflare";
    process.env.CLOUDFLARE_API_KEY = "cf-test-api-key";
    process.env.CLOUDFLARE_ACCOUNT_ID = "cf-account-123";

    let cfCalls = 0;
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith("https://api.cloudflare.com/")) {
        cfCalls++;
        return new Response(
          JSON.stringify({ success: true, result: { image: SAMPLE_PNG_BASE64 } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return realFetch(url, init);
    };

    const oneRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 1,
        product: { name: "Single Main Marble", category: "Marble" },
      },
    });
    assert.equal(oneRes.status, 200);
    assert.equal(oneRes.data.images.length, 1);
    assert.equal(oneRes.data.images[0].variationKey, "main");
    assert.equal(cfCalls, 1);
    createdUploadFiles.push(oneRes.data.images[0].url);

    const threeRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 3,
        product: { name: "Three Suite Oak", category: "SPC Flooring" },
      },
    });
    assert.equal(threeRes.status, 200);
    assert.equal(threeRes.data.images.length, 3);
    assert.deepEqual(
      threeRes.data.images.map((i) => i.variationKey),
      ["main", "interior", "texture"]
    );
    assert.equal(cfCalls, 4);
    threeRes.data.images.forEach((img) => createdUploadFiles.push(img.url));
  });

  it("tailors AI image generation prompts to specialized product usage such as Horse Stable Mat and Outdoor Decking", async () => {
    clearAiProviderEnv();
    process.env.AI_IMAGE_PROVIDER = "cloudflare";
    process.env.CLOUDFLARE_API_KEY = "cf-test-api-key";
    process.env.CLOUDFLARE_ACCOUNT_ID = "cf-account-123";

    const capturedPrompts = [];
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith("https://api.cloudflare.com/")) {
        const parsed = JSON.parse(init.body);
        capturedPrompts.push(parsed.prompt);
        return new Response(
          JSON.stringify({ success: true, result: { image: SAMPLE_PNG_BASE64 } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return realFetch(url, init);
    };

    const stableRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 3,
        product: {
          name: "Horse Stable Mat",
          category: "Rubber Tiles",
          material: "Synthetic polymer",
          useCases: ["Horse Stables", "Equestrian Barns"],
          space: ["industrial"],
        },
      },
    });
    assert.equal(stableRes.status, 200);
    stableRes.data.images.forEach((img) => createdUploadFiles.push(img.url));

    assert.equal(capturedPrompts.length, 3);
    assert.ok(capturedPrompts[1].toLowerCase().includes("equestrian"));
    assert.ok(!capturedPrompts[1].toLowerCase().includes("sofa"));
    assert.ok(capturedPrompts[2].toLowerCase().includes("traction/grip"));

    capturedPrompts.length = 0;
    const outdoorRes = await apiJson("/ai/generate-images", {
      method: "POST",
      token: adminToken,
      body: {
        count: 2,
        product: {
          name: "Teak WPC Decking",
          category: "WPC Decking",
          indoorOutdoorUse: "Outdoor",
          useCases: ["Terraces", "Poolside"],
        },
      },
    });
    assert.equal(outdoorRes.status, 200);
    outdoorRes.data.images.forEach((img) => createdUploadFiles.push(img.url));
    assert.ok(capturedPrompts[1].toLowerCase().includes("outdoor patio"));
    assert.ok(!capturedPrompts[1].toLowerCase().includes("sofa"));
  });
});
