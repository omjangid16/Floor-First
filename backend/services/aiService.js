import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectImageFormat, saveImageBufferToStorage } from "../utils/imageStorage.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, "../uploads");

export const AI_IMAGE_VARIATIONS = [
  {
    key: "main",
    order: 1,
    label: "Main Product Image",
    kind: "gallery",
    description: "Clean e-commerce hero photograph highlighting the flooring product.",
  },
  {
    key: "interior",
    order: 2,
    label: "In-Use Scene Visualization",
    kind: "installation",
    description: "Product installed in its target real-world usage environment.",
  },
  {
    key: "texture",
    order: 3,
    label: "Close-up Texture Image",
    kind: "swatch",
    description: "Macro texture view showcasing grain, pattern, finish, and surface detail.",
  },
  {
    key: "alt_interior",
    order: 4,
    label: "Alternate Environment View",
    kind: "installation",
    description: "Wide-angle view in a complementary target application setting.",
  },
  {
    key: "lifestyle",
    order: 5,
    label: "Premium Lifestyle Visualization",
    kind: "installation",
    description: "Architectural showcase in an upscale residential or commercial interior.",
  },
];

export const VALID_VARIATION_KEYS = new Set(AI_IMAGE_VARIATIONS.map((v) => v.key));

const capString = (val, maxLen = 300) => {
  if (val === null || val === undefined) return "";
  const cleaned = String(val)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
};

const capArray = (val, maxItems = 15, itemMaxLen = 120) => {
  if (Array.isArray(val)) {
    return val
      .map((item) => capString(item, itemMaxLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (typeof val === "string") {
    return val
      .split(/[;,]/)
      .map((item) => capString(item, itemMaxLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  return [];
};

export const getAiConfig = () => {
  const provider = (process.env.AI_PROVIDER || "openai").trim().toLowerCase();
  const textProvider = (process.env.AI_TEXT_PROVIDER || provider).trim().toLowerCase();
  const imageProvider = (process.env.AI_IMAGE_PROVIDER || provider).trim().toLowerCase();

  const openaiApiKey = (process.env.OPENAI_API_KEY || "").trim();
  const openaiBaseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

  const geminiApiKey = (process.env.GEMINI_API_KEY || "").trim();
  const geminiBaseUrl = (
    process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta"
  ).replace(/\/+$/, "");

  const cloudflareApiKey = (
    process.env.CLOUDFLARE_API_KEY ||
    process.env.CLOUDFLARE_API_TOKEN ||
    ""
  ).trim();
  const cloudflareAccountId = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const cloudflareBaseUrl = (
    process.env.CLOUDFLARE_BASE_URL || "https://api.cloudflare.com/client/v4"
  ).replace(/\/+$/, "");
  const cloudflareImageModel = (
    process.env.CLOUDFLARE_IMAGE_MODEL || "@cf/black-forest-labs/flux-1-schnell"
  ).trim();

  const rawTextModel = (process.env.AI_TEXT_MODEL || "").trim();
  const textModel =
    textProvider === "gemini"
      ? rawTextModel && !rawTextModel.startsWith("gpt-") && !rawTextModel.startsWith("@cf/")
        ? rawTextModel
        : (process.env.GEMINI_TEXT_MODEL || "gemini-3.1-flash-lite-preview").trim()
      : rawTextModel && !rawTextModel.startsWith("gemini-") && !rawTextModel.startsWith("@cf/")
        ? rawTextModel
        : "gpt-4o-mini";

  const rawImageModel = (process.env.AI_IMAGE_MODEL || "").trim();
  const imageModel =
    imageProvider === "cloudflare"
      ? rawImageModel && rawImageModel.startsWith("@cf/")
        ? rawImageModel
        : cloudflareImageModel
      : imageProvider === "gemini"
        ? rawImageModel &&
          !rawImageModel.startsWith("gpt-") &&
          !rawImageModel.startsWith("dall-e") &&
          !rawImageModel.startsWith("@cf/")
          ? rawImageModel
          : (process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image").trim()
        : rawImageModel && !rawImageModel.startsWith("gemini-") && !rawImageModel.startsWith("@cf/")
          ? rawImageModel
          : "gpt-image-1";

  const isGptImage = imageModel.startsWith("gpt-image");
  const defaultQuality = isGptImage ? "medium" : "standard";
  const imageQuality = (process.env.AI_IMAGE_QUALITY || defaultQuality).trim();
  const imageSize = (process.env.AI_IMAGE_SIZE || "1024x1024").trim();
  const timeoutMs = Math.min(180000, Math.max(10000, Number(process.env.AI_REQUEST_TIMEOUT_MS) || 60000));

  return {
    provider,
    textProvider,
    imageProvider,
    apiKey: openaiApiKey,
    baseUrl: openaiBaseUrl,
    geminiApiKey,
    geminiBaseUrl,
    cloudflareApiKey,
    cloudflareAccountId,
    cloudflareBaseUrl,
    textModel,
    imageModel,
    isGptImage,
    imageQuality,
    imageSize,
    timeoutMs,
  };
};

const createAiError = (message, statusCode = 502) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const ensureProviderConfigured = (config, capability = "text") => {
  const activeProvider = capability === "image" ? config.imageProvider : config.textProvider;
  if (activeProvider === "openai") {
    if (!config.apiKey) {
      throw createAiError(
        "AI service is not configured. Add OPENAI_API_KEY to backend/.env and try again.",
        503
      );
    }
    return;
  }
  if (activeProvider === "gemini") {
    if (!config.geminiApiKey) {
      throw createAiError(
        "Gemini AI service is not configured. Add GEMINI_API_KEY to backend/.env and try again.",
        503
      );
    }
    return;
  }
  if (activeProvider === "cloudflare") {
    if (capability !== "image") {
      throw createAiError(
        "Cloudflare Workers AI provider is configured for image generation only. Set AI_TEXT_PROVIDER=gemini or openai in backend/.env.",
        400
      );
    }
    if (!config.cloudflareApiKey) {
      throw createAiError(
        "Cloudflare AI service is not configured. Add CLOUDFLARE_API_KEY to backend/.env and try again.",
        503
      );
    }
    if (!config.cloudflareAccountId) {
      throw createAiError(
        "Cloudflare Account ID is missing. Add CLOUDFLARE_ACCOUNT_ID to backend/.env and try again.",
        503
      );
    }
    return;
  }
  throw createAiError(
    `Unsupported AI provider "${activeProvider}". Supported providers: openai, gemini, cloudflare.`,
    400
  );
};

/**
 * Sanitizes incoming admin product fields into a clean specification payload
 * so prompts stay concise, structured, and injection-resistant.
 */
export const sanitizeProductContext = (raw = {}) => {
  const dims = raw.dimensions && typeof raw.dimensions === "object" ? raw.dimensions : {};
  const tech = raw.technicalSpecs && typeof raw.technicalSpecs === "object" ? raw.technicalSpecs : {};

  const customSpecs = Array.isArray(raw.customSpecifications)
    ? raw.customSpecifications
      .filter((s) => s && capString(s.key, 60) && capString(s.value, 140))
      .slice(0, 12)
      .map((s) => ({ key: capString(s.key, 60), value: capString(s.value, 140) }))
    : [];

  return {
    name: capString(raw.name, 160),
    category: capString(raw.category, 100),
    type: capString(raw.type, 60),
    brand: capString(raw.brand, 80),
    collectionName: capString(raw.collectionName, 80),
    productForm: capString(dims.productForm || raw.productForm, 60),
    material: capString(raw.material || tech.baseMaterial, 120),
    coreType: capString(tech.coreType, 100),
    color: capString(raw.colourFamily || raw.shadeName || raw.color, 100),
    shadeName: capString(raw.shadeName, 80),
    colourDescription: capString(raw.colourDescription, 180),
    finish: capString(raw.finish, 80),
    pattern: capString(raw.pattern, 80),
    surfaceTexture: capString(tech.surfaceTexture || raw.surfaceType, 100),
    edgeProfile: capString(tech.edgeProfile, 80),
    length: capString(dims.length, 40),
    width: capString(dims.width, 40),
    thickness: capString(dims.thickness, 40),
    dimensionUnit: capString(dims.dimensionUnit || "mm", 16) || "mm",
    piecesPerBox: capString(dims.piecesPerBox, 24),
    coveragePerBox: capString(dims.coveragePerBox, 24),
    coverageUnit: capString(dims.coverageUnit || "sqm", 16) || "sqm",
    wearLayerThickness: capString(tech.wearLayerThickness, 40),
    installationType: capString(raw.installationOption || raw.installationType, 120),
    recommendedSubfloor: capString(tech.recommendedSubfloor, 100),
    underlayRequirement: capString(tech.underlayRequirement, 100),
    waterResistance: capString(raw.waterResistance, 80),
    slipResistance: capString(tech.slipResistance, 60),
    abrasionClass: capString(tech.abrasionClass, 60),
    fireRating: capString(tech.fireRating, 60),
    acousticRating: capString(tech.acousticRating, 60),
    thermalCompatibility: capString(tech.thermalCompatibility, 80),
    warranty: capString(raw.warranty, 80),
    countryOfOrigin: capString(raw.countryOfOrigin, 80),
    indoorOutdoorUse: capString(raw.indoorOutdoorUse, 60),
    trafficSuitability: capString(raw.trafficSuitability, 60),
    targetApplications: capArray(raw.space, 8, 50),
    useCases: capArray(raw.useCases, 10, 60),
    tags: capArray(raw.tags, 12, 50),
    additionalFeatures: capString(raw.additionalFeatures || tech.technicalNotes, 400),
    customSpecs,
  };
};

const buildSpecLines = (ctx) => {
  const dimText =
    ctx.length && ctx.width
      ? `${ctx.length} × ${ctx.width}${ctx.thickness ? ` × ${ctx.thickness}` : ""} ${ctx.dimensionUnit}`
      : ctx.thickness
        ? `${ctx.thickness} ${ctx.dimensionUnit} thickness`
        : "";

  const pairs = [
    ["Product Name", ctx.name],
    ["Category", ctx.category],
    ["Category Group / Type", ctx.type],
    ["Brand", ctx.brand],
    ["Collection / Series", ctx.collectionName],
    ["Product Form", ctx.productForm],
    ["Material", ctx.material],
    ["Core / Construction", ctx.coreType],
    ["Color / Shade", [ctx.color, ctx.shadeName !== ctx.color ? ctx.shadeName : ""].filter(Boolean).join(" / ")],
    ["Color Appearance Notes", ctx.colourDescription],
    ["Finish", ctx.finish],
    ["Pattern", ctx.pattern],
    ["Surface Texture", ctx.surfaceTexture],
    ["Edge Profile", ctx.edgeProfile],
    ["Dimensions (L × W × H)", dimText],
    ["Thickness", ctx.thickness ? `${ctx.thickness} ${ctx.dimensionUnit}` : ""],
    ["Wear Layer Thickness", ctx.wearLayerThickness ? `${ctx.wearLayerThickness} mm` : ""],
    [
      "Box Packaging",
      ctx.coveragePerBox
        ? `${ctx.coveragePerBox} ${ctx.coverageUnit}${ctx.piecesPerBox ? ` (${ctx.piecesPerBox} pcs/box)` : ""}`
        : "",
    ],
    ["Installation Method", ctx.installationType],
    ["Recommended Subfloor", ctx.recommendedSubfloor],
    ["Underlay / Adhesive", ctx.underlayRequirement],
    ["Water Resistance", ctx.waterResistance],
    ["Slip Resistance", ctx.slipResistance],
    ["Abrasion Class", ctx.abrasionClass],
    ["Fire Rating", ctx.fireRating],
    ["Acoustic Rating", ctx.acousticRating],
    ["Underfloor Heating", ctx.thermalCompatibility],
    ["Warranty", ctx.warranty],
    ["Country of Origin", ctx.countryOfOrigin],
    ["Indoor / Outdoor", ctx.indoorOutdoorUse],
    ["Traffic Rating", ctx.trafficSuitability],
    ["Target Spaces", ctx.targetApplications.join(", ")],
    ["Recommended Applications", ctx.useCases.join(", ")],
    ["Additional Tags", ctx.tags.join(", ")],
    ["Additional Notes / Features", ctx.additionalFeatures],
    ...ctx.customSpecs.map((s) => [s.key, s.value]),
  ];

  return pairs.filter(([, val]) => Boolean(val)).map(([label, val]) => `- ${label}: ${val}`).join("\n");
};

const mapUpstreamError = async (res, fallbackMsg) => {
  let upstreamCode = "";
  let upstreamType = "";
  try {
    const body = await res.json();
    upstreamCode = body?.error?.code || "";
    upstreamType = body?.error?.type || "";
  } catch {
    // ignore unparseable body
  }

  if (res.status === 401 || res.status === 403 || upstreamCode === "invalid_api_key") {
    return createAiError("AI provider authentication failed. Verify OPENAI_API_KEY in backend/.env.", 503);
  }
  if (
    upstreamCode === "credit_balance_exhausted" ||
    upstreamCode === "insufficient_quota" ||
    upstreamType === "insufficient_quota"
  ) {
    return createAiError(
      "OpenAI API credit balance is exhausted (insufficient quota). Add billing credits on platform.openai.com or update OPENAI_API_KEY in backend/.env.",
      402
    );
  }
  if (res.status === 429 || upstreamCode === "rate_limit_exceeded") {
    return createAiError("AI rate limit reached. Please wait a moment and try again.", 429);
  }
  if (res.status === 400 || upstreamCode === "content_policy_violation" || upstreamType === "invalid_request_error") {
    return createAiError(
      upstreamCode === "content_policy_violation"
        ? "AI request was blocked by provider safety filters. Please adjust the wording."
        : "AI provider rejected the request parameters or model configuration.",
      400
    );
  }
  return createAiError(fallbackMsg, 502);
};

const mapGeminiUpstreamError = async (res, fallbackMsg) => {
  let upstreamStatus = "";
  let upstreamMessage = "";
  try {
    const body = await res.json();
    upstreamStatus = body?.error?.status || "";
    upstreamMessage = String(body?.error?.message || "");
  } catch {
    // ignore unparseable body
  }

  if (
    res.status === 401 ||
    res.status === 403 ||
    upstreamStatus === "UNAUTHENTICATED" ||
    /api key not valid|api_key_invalid/i.test(upstreamMessage)
  ) {
    return createAiError("Gemini API authentication failed. Verify GEMINI_API_KEY in backend/.env.", 503);
  }
  if (res.status === 404) {
    return createAiError(
      "Selected Gemini model is unavailable or deprecated. Update AI_TEXT_MODEL or AI_IMAGE_MODEL in backend/.env.",
      400
    );
  }
  if (res.status === 429) {
    if (/limit:\s*0|billing|quota/i.test(upstreamMessage)) {
      return createAiError(
        "Gemini API quota is exhausted or image generation is disabled on the Free Tier (limit: 0). Enable billing in Google AI Studio or switch provider/model.",
        402
      );
    }
    return createAiError("Gemini AI rate limit reached. Please wait a moment and try again.", 429);
  }
  if (res.status === 503) {
    return createAiError("Gemini model is temporarily busy due to high demand. Please retry in a moment.", 503);
  }
  if (res.status === 400) {
    return createAiError("Gemini rejected the request parameters or content filter.", 400);
  }
  return createAiError(fallbackMsg, 502);
};

const parseJsonContent = (rawContent) => {
  if (!rawContent || typeof rawContent !== "string") {
    throw createAiError("AI provider returned an empty description response.", 502);
  }
  const stripped = rawContent
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(stripped);
  } catch {
    const startIdx = stripped.indexOf("{");
    const endIdx = stripped.lastIndexOf("}");
    if (startIdx !== -1 && endIdx > startIdx) {
      try {
        return JSON.parse(stripped.slice(startIdx, endIdx + 1));
      } catch {
        // Fall through to error below
      }
    }
    throw createAiError("AI provider returned malformed structured data. Please retry.", 502);
  }
};

const callOpenAiText = async ({ config, systemPrompt, userPrompt }) => {
  let res;
  try {
    res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.textModel,
        temperature: 0.4,
        max_tokens: 1100,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      throw createAiError("AI description generation timed out. Please try again.", 504);
    }
    throw createAiError("Unable to reach AI description service.", 502);
  }

  if (!res.ok) {
    throw await mapUpstreamError(res, "AI provider failed to generate product descriptions.");
  }

  const payload = await res.json().catch(() => null);
  return parseJsonContent(payload?.choices?.[0]?.message?.content);
};

const GEMINI_DESCRIPTION_SCHEMA = {
  type: "OBJECT",
  properties: {
    shortDescription: { type: "STRING" },
    description: { type: "STRING" },
    keyFeatures: { type: "ARRAY", items: { type: "STRING" } },
    benefits: { type: "ARRAY", items: { type: "STRING" } },
    recommendedApplications: { type: "ARRAY", items: { type: "STRING" } },
    seoTitle: { type: "STRING" },
    seoDescription: { type: "STRING" },
    seoKeywords: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: [
    "shortDescription",
    "description",
    "keyFeatures",
    "benefits",
    "recommendedApplications",
    "seoTitle",
    "seoDescription",
    "seoKeywords",
  ],
};

const callGeminiText = async ({ config, systemPrompt, userPrompt }) => {
  const fallbackQueue = [
    config.textModel,
    "gemini-3.1-flash-lite-preview",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
  ];
  const candidateModels = Array.from(new Set(fallbackQueue.filter(Boolean)));
  const attemptTimeoutMs = Math.min(config.timeoutMs, 9000);
  let lastError = null;

  for (let i = 0; i < candidateModels.length; i++) {
    const modelName = candidateModels[i];
    const generationConfig = {
      temperature: 0.4,
      maxOutputTokens: modelName.includes("3-flash") ? 4096 : 1600,
      responseMimeType: "application/json",
      responseSchema: GEMINI_DESCRIPTION_SCHEMA,
      // Minimize thinking latency when falling back to Gemini 3 Flash Preview
      ...(modelName === "gemini-3-flash-preview"
        ? { thinkingConfig: { thinkingLevel: "minimal" } }
        : {}),
    };

    let res;
    try {
      const endpoint = `${config.geminiBaseUrl}/models/${encodeURIComponent(modelName)}:generateContent`;
      res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": config.geminiApiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig,
        }),
        signal: AbortSignal.timeout(attemptTimeoutMs),
      });
    } catch (err) {
      if (err.name === "TimeoutError" || err.name === "AbortError") {
        lastError = createAiError("Gemini description generation timed out. Please try again.", 504);
      } else {
        lastError = createAiError("Unable to reach Gemini AI description service.", 502);
      }
      if (i === candidateModels.length - 1) throw lastError;
      continue;
    }

    if (res.ok) {
      const payload = await res.json().catch(() => null);
      const parts = payload?.candidates?.[0]?.content?.parts || [];
      const outputParts = parts.filter((p) => p?.text && !p.thought);
      const rawText = (outputParts.length > 0 ? outputParts : parts)
        .map((p) => p?.text || "")
        .join("")
        .trim();
      try {
        return { parsed: parseJsonContent(rawText), usedModel: modelName };
      } catch (parseErr) {
        lastError = parseErr;
        if (i === candidateModels.length - 1) throw parseErr;
        continue;
      }
    }

    lastError = await mapGeminiUpstreamError(res, "Gemini failed to generate product descriptions.");
    // Retry on alternate fast Flash model on transient 503 capacity spikes or 404 deprecation
    if ((res.status !== 503 && res.status !== 404) || i === candidateModels.length - 1) {
      throw lastError;
    }
  }

  throw lastError || createAiError("Gemini failed to generate product descriptions.", 502);
};

/**
 * Generates structured e-commerce flooring descriptions, bullet points, benefits,
 * applications, and SEO metadata strictly grounded in the admin-supplied product fields.
 */
export const generateProductDescriptions = async (rawProductInput) => {
  const config = getAiConfig();
  ensureProviderConfigured(config, "text");

  const ctx = sanitizeProductContext(rawProductInput);
  if (!ctx.name || !ctx.category) {
    throw createAiError("Product Name and Product Category are required before generating descriptions.", 400);
  }

  const specLines = buildSpecLines(ctx);
  const baseRules = [
    "You are an expert e-commerce copywriter for Floor First, a flooring materials retailer.",
    "Write concise, engaging, accurate, customer-ready copy strictly grounded in the supplied product facts.",
    "CRITICAL RULES:",
    "1. Never invent or fabricate certifications (e.g. ISO, FloorScore, GREENGUARD), test ratings, fire classes, waterproofing claims, warranty years, country of origin, or dimensions that were not provided.",
    "2. If a technical attribute is missing, omit it gracefully rather than guessing.",
    "3. Keep dimensions and thickness in the units provided (e.g. mm for length/width/thickness/wear layer).",
    "4. Avoid keyword stuffing; write naturally for homeowners, designers, and commercial buyers.",
  ];
  const systemPrompt = (
    config.textProvider === "gemini"
      ? [
        ...baseRules,
        "5. Match the JSON schema strictly: shortDescription (max 220 chars), description (2-3 crisp paragraphs separated by \\n\\n, plain prose), keyFeatures (4-6 bullets), benefits (3-5 bullets), recommendedApplications (3-6 tags), seoTitle (max 65 chars), seoDescription (max 160 chars), seoKeywords (6-10 phrases).",
      ]
      : [
        ...baseRules,
        "5. Output ONLY valid JSON with these exact keys:",
        JSON.stringify({
          shortDescription: "1-2 crisp sentences (max 220 characters).",
          description: "2-3 cohesive paragraphs separated by double newlines (plain prose, no markdown headings).",
          keyFeatures: ["4 to 6 concise factual bullet points"],
          benefits: ["3 to 5 concise customer benefits tied to the stated attributes"],
          recommendedApplications: ["3 to 6 practical room or building applications"],
          seoTitle: "Compelling SEO title (max 65 characters)",
          seoDescription: "Compelling SEO meta description (max 160 characters)",
          seoKeywords: ["6 to 10 relevant search phrases"],
        }),
      ]
  ).join("\n");

  const userPrompt = `Generate complete flooring e-commerce product content based ONLY on these confirmed details:\n\n${specLines}`;

  let parsed;
  let usedModel = config.textModel;
  if (config.textProvider === "gemini") {
    const gemRes = await callGeminiText({ config, systemPrompt, userPrompt });
    parsed = gemRes.parsed;
    usedModel = gemRes.usedModel || config.textModel;
  } else {
    parsed = await callOpenAiText({ config, systemPrompt, userPrompt });
  }

  return {
    provider: config.textProvider,
    model: usedModel,
    generated: {
      shortDescription: capString(parsed.shortDescription, 320),
      description: String(parsed.description || "")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim()
        .slice(0, 4000),
      keyFeatures: capArray(parsed.keyFeatures, 8, 160),
      benefits: capArray(parsed.benefits, 8, 160),
      recommendedApplications: capArray(parsed.recommendedApplications, 10, 80),
      seoTitle: capString(parsed.seoTitle, 90),
      seoDescription: capString(parsed.seoDescription, 220),
      seoKeywords: capArray(parsed.seoKeywords, 15, 60),
    },
  };
};

const buildVisualIdentityPrompt = (ctx) => {
  const usageContext = ctx.useCases.length
    ? ctx.useCases.join(", ")
    : ctx.targetApplications.length
      ? ctx.targetApplications.join(", ")
      : "";

  const details = [
    `${ctx.category} product named "${ctx.name}"`,
    ctx.productForm ? `form: ${ctx.productForm}` : "",
    ctx.material ? `material: ${ctx.material}` : "",
    ctx.color ? `color/shade: ${ctx.color}` : "",
    ctx.colourDescription ? `tone detail: ${ctx.colourDescription}` : "",
    ctx.finish ? `surface finish: ${ctx.finish}` : "",
    ctx.pattern ? `pattern: ${ctx.pattern}` : "",
    ctx.surfaceTexture ? `texture: ${ctx.surfaceTexture}` : "",
    ctx.indoorOutdoorUse ? `environment: ${ctx.indoorOutdoorUse}` : "",
    usageContext ? `intended use: ${usageContext}` : "",
    ctx.length && ctx.width
      ? `module proportion ${ctx.length}${ctx.dimensionUnit} x ${ctx.width}${ctx.dimensionUnit}`
      : "",
  ].filter(Boolean);

  return `Product visual identity: ${details.join("; ")}. Keep color, grain, surface pattern, shade, sheen, and texture strictly uniform.`;
};

const resolveUsageSceneProfile = (ctx) => {
  const usageLabels = [...ctx.useCases, ...ctx.tags].filter(Boolean);
  const explicitUsage = usageLabels.length > 0 ? usageLabels.join(", ") : "";
  const corpus = [
    ctx.name,
    ctx.category,
    ctx.type,
    explicitUsage,
    ctx.targetApplications.join(" "),
    ctx.additionalFeatures,
    ctx.indoorOutdoorUse,
    ctx.material,
  ]
    .join(" ")
    .toLowerCase();

  const isRoll = /roll|sheet|carpet/i.test(`${ctx.productForm} ${ctx.category} ${ctx.name}`);
  const isResinPour = /epoxy|polyurethane|\bpu\b|mma|self-level|microtopping|screed|liquid/i.test(
    `${ctx.category} ${ctx.material} ${ctx.productForm} ${ctx.name}`
  );
  const isMat = /\bmat\b|rubber/i.test(`${ctx.name} ${ctx.category} ${ctx.material}`);

  const sampleFormLabel = isResinPour
    ? "smooth cured flooring sample board showcasing seamless resin finish and thickness"
    : isRoll
      ? "partially unrolled flooring sheet/roll sample showing top surface and backing thickness"
      : isMat
        ? "single heavy-duty protective flooring mat/tile sample showing textured grip surface and beveled edges"
        : "single sample plank/tile assembly angled slightly";

  const surfaceDetailClause = isResinPour
    ? "seamless cured coat sheen, subtle aggregate or metallic depth, and uniform surface finish"
    : isMat
      ? "molded traction/grip surface relief, dense rubber/elastomer texture, and heavy-duty edge joints"
      : "authentic surface texture, natural wood/stone/weave grain, bevel edge joints, and true matte/gloss finish";

  if (/\b(horse|stable|equestrian|barn|livestock|cattle|animal|stall)\b/.test(corpus)) {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene:
        "installed flat across a clean wooden-and-steel horse stable aisle and stall bay inside a bright, well-ventilated equestrian barn with stall doors in the background and natural barn daylight, flooring occupying the foreground visual focus",
      alternateScene:
        "installed in a practical equestrian barn grooming and wash area with tidy timber framing, metal tie rings, and crisp natural lighting showcasing the heavy-duty traction mat surface from a wide perspective",
      showcaseScene:
        "installed throughout a spacious modern equestrian stable facility and horse barn walkway with clean architectural timber beams and clear floor visibility",
    };
  }

  if (/\b(padel|tennis|basketball|badminton|pickleball|running track|athletic|track|sports?|court|stadium)\b/.test(corpus)) {
    const sportSpecific = /\bpadel|tennis\b/.test(corpus)
      ? "a bright modern sports court enclosed by glass walls and steel mesh with clean court line markings"
      : /\brunning track|athletic|track\b/.test(corpus)
        ? "an athletic running track facility with crisp painted lane lines and stadium daylight"
        : "a clean indoor athletic sports hall / court with overhead arena lighting and crisp court perimeter lines";
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene: `installed evenly across ${sportSpecific}, with the athletic flooring surface occupying the foreground visual focus`,
      alternateScene: `installed across a multi-purpose sports court and athletic training zone from a wide low-angle perspective highlighting seam precision and shock-absorbing surface texture`,
      showcaseScene: `installed in a flagship professional athletic and sports club facility under crisp daylight and stadium lighting with the continuous court flooring clearly visible`,
    };
  }

  if (/\b(gym|fitness|crossfit|weight|barbell|dumbbell|workout)\b/.test(corpus)) {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene:
        "installed across a modern strength and fitness gym floor with power racks, weight plates, and bright daylight windows, flooring occupying the foreground visual focus",
      alternateScene:
        "installed in a commercial gym functional training and free-weights zone with sleek overhead gym lighting showing full interlocking tile alignment from a wide perspective",
      showcaseScene:
        "installed across a high-end athletic performance studio and commercial fitness center with large glass windows and clean equipment layout",
    };
  }

  if (/\b(dance|ballet|choreography)\b/.test(corpus)) {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene:
        "installed smoothly across a bright contemporary dance studio with wall-to-wall mirrors, ballet barre, and natural studio daylight, floor occupying the foreground focus",
      alternateScene:
        "installed inside a performing arts rehearsal hall with soft overhead studio lighting showcasing seamless marley/performance floor surface",
      showcaseScene:
        "installed in an architectural conservatory dance studio with expansive mirrors and clean natural daylight",
    };
  }

  if (/\b(garage|automotive|detailing|workshop|auto|mechanic)\b/.test(corpus)) {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene:
        "installed neatly across a clean automotive detailing bay and luxury residential garage floor with sleek tool cabinets and bright overhead LED bay lighting, flooring in foreground visual focus",
      alternateScene:
        "installed in a modern vehicle workshop and car storage bay showcasing crisp interlocking tile seams under bright architectural garage lighting",
      showcaseScene:
        "installed throughout a high-end collector garage and automotive showroom with glass partition walls and dramatic studio lighting",
    };
  }

  if (/\b(warehouse|factory|industrial|logistics|forklift|plant|manufacturing|cold storage|hangar)\b/.test(corpus) || ctx.type === "resin") {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene:
        "installed seamlessly across a clean high-bay industrial warehouse and modern facility floor with organized steel racking in the background and crisp overhead LED lighting, flooring in the foreground focus",
      alternateScene:
        "installed in a clean light-manufacturing workshop / commercial logistics corridor showcasing high-durability continuous industrial flooring from a wide perspective",
      showcaseScene:
        "installed across an expansive modern industrial workspace and architectural logistics center with high ceilings and bright daylight clerestory windows",
    };
  }

  if (/\b(playground|play area|kids|daycare|school)\b/.test(corpus)) {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene:
        "installed cleanly across a safe, sunlit outdoor recreational playground pad / kids play area with clean perimeter borders and natural daylight, cushioned flooring in foreground focus",
      alternateScene:
        "installed in a bright modern indoor children's activity center and school playroom with soft natural lighting showing tile seams cleanly",
      showcaseScene:
        "installed across a landscaped community playground and family recreation park with clear safety surfacing in the foreground",
    };
  }

  const isOutdoorOnly =
    ctx.indoorOutdoorUse.toLowerCase() === "outdoor" ||
    ctx.type === "outdoor" ||
    /\b(decking|paver|terrace|patio|poolside|garden|exterior|balcony|courtyard|rooftop)\b/.test(corpus);

  if (isOutdoorOnly) {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene:
        "installed cleanly across a sunlit modern outdoor patio terrace and landscaped courtyard with architectural greenery and pergola shade in warm natural daylight, flooring occupying foreground focus",
      alternateScene:
        "installed along an outdoor poolside deck / villa garden walkway during golden-hour natural light showcasing full continuous weather-resistant pattern from a wide perspective",
      showcaseScene:
        "installed across an upscale architectural outdoor rooftop lounge or villa garden terrace with coastal daylight and contemporary outdoor seating",
    };
  }

  if (/\b(office|corporate|workspace|boardroom|retail|store|boutique|showroom|clinic|hospital)\b/.test(corpus) || ctx.targetApplications.includes("commercial")) {
    const contextDesc = explicitUsage || "modern corporate office interior and commercial workspace";
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene: `installed seamlessly across a clean ${contextDesc} with floor-to-ceiling architectural glass and minimalist furnishings, flooring occupying the foreground visual focus`,
      alternateScene: `installed in a sleek commercial reception / office hallway space with warm architectural recessed lighting showcasing full continuous floor pattern from a wide perspective`,
      showcaseScene: `installed across an expansive architectural commercial showroom or executive workspace with designer seating and natural daylight`,
    };
  }

  if (/\b(hotel|hospitality|lobby|resort|restaurant|cafe|dining)\b/.test(corpus) || ctx.targetApplications.includes("hospitality")) {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene:
        "installed seamlessly across an upscale boutique hotel lobby / hospitality lounge with warm architectural daylight and sculpted seating, flooring occupying foreground focus",
      alternateScene:
        "installed in a refined restaurant or hotel corridor space with warm ambient evening lighting showing continuous flooring pattern from a wide perspective",
      showcaseScene:
        "installed across an expansive luxury resort atrium and hospitality showcase with tall glass facades and warm designer lighting",
    };
  }

  if (explicitUsage) {
    return {
      sampleFormLabel,
      surfaceDetailClause,
      primaryScene: `installed seamlessly in an appropriate real-world ${explicitUsage} environment tailored to "${ctx.name}", with realistic architectural lighting and the flooring surface occupying the foreground visual focus`,
      alternateScene: `installed in an alternate functional ${explicitUsage} setting from a wide perspective showcasing full continuous floor pattern and realistic everyday lighting`,
      showcaseScene: `installed across a flagship architectural ${explicitUsage} showcase highlighting surface performance, realistic scale, and installation quality`,
    };
  }

  return {
    sampleFormLabel,
    surfaceDetailClause,
    primaryScene:
      "installed seamlessly across the floor of a bright modern residential living room with natural daylight from tall windows, contemporary minimalist sofa and coffee table, flooring occupying the foreground visual focus",
    alternateScene:
      "installed in a sleek dining or kitchen/hallway space with warm recessed evening and ambient lighting, wooden or stone cabinetry, showcasing full continuous floor pattern from a wide perspective",
    showcaseScene:
      "installed across an expansive open-plan architectural lounge or boutique commercial showroom with warm architectural lighting, designer lounge chairs, and floor-to-ceiling glass",
  };
};

const buildImageVariationPrompt = (ctx, variationKey, hasReferenceImage = false) => {
  const identity = buildVisualIdentityPrompt(ctx);
  const scene = resolveUsageSceneProfile(ctx);
  const constraints =
    "Photorealistic commercial photography, sharp architectural detail, true-to-life surface texture, strictly no text, no watermarks, no brand logos, no price tags, no measurement labels, no warped tile/plank edges.";
  const referenceClause = hasReferenceImage
    ? "IMPORTANT: Match the exact flooring sample color, grain, vein pattern, finish, and plank/tile look shown in the attached reference product photo."
    : "";

  switch (variationKey) {
    case "main":
      return `E-commerce hero studio product photograph of ${identity} Neatly arranged ${scene.sampleFormLabel} on a clean pure light warm-white studio background, soft directional shadow, crisp edge definition. ${constraints}`;
    case "interior":
      return `Realistic architectural photograph of ${identity} ${referenceClause} ${scene.primaryScene}. ${constraints}`;
    case "texture":
      return `High-resolution macro close-up surface photograph of ${identity} ${referenceClause} Overhead 45-degree close shot showing ${scene.surfaceDetailClause} under crisp studio lighting. ${constraints}`;
    case "alt_interior":
      return `Realistic architectural wide-angle photograph of ${identity} ${referenceClause} ${scene.alternateScene}. ${constraints}`;
    case "lifestyle":
      return `Upscale realistic showcase photograph of ${identity} ${referenceClause} ${scene.showcaseScene}. ${constraints}`;
    default:
      return `${identity} ${constraints}`;
  }
};

const loadReferenceBuffer = async (referenceUrl) => {
  if (!referenceUrl || typeof referenceUrl !== "string") return null;

  if (referenceUrl.startsWith("/uploads/")) {
    const filename = path.basename(referenceUrl);
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      const buf = await fs.promises.readFile(resolved);
      const ext = path.extname(filename).toLowerCase();
      const mime = ext === ".webp" ? "image/webp" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "image/png";
      return { buffer: buf, mimeType: mime, filename };
    }
    return null;
  }

  if (referenceUrl.startsWith("https://")) {
    try {
      const res = await fetch(referenceUrl, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      if (buf.length > 10 * 1024 * 1024) return null;
      const mimeType = res.headers.get("content-type")?.split(";")[0] || "image/png";
      return { buffer: buf, mimeType, filename: "reference.png" };
    } catch {
      return null;
    }
  }

  return null;
};

const extractImageBufferFromOpenAiPayload = async (data, timeoutMs) => {
  const item = data?.data?.[0];
  if (!item) {
    throw createAiError("AI image provider returned an empty image payload.", 502);
  }

  if (item.b64_json) {
    const buffer = Buffer.from(item.b64_json, "base64");
    const outputFmt = data.output_format ? `image/${data.output_format}` : "image/png";
    return { buffer, mimeType: outputFmt };
  }

  if (item.url && item.url.startsWith("https://")) {
    const imgRes = await fetch(item.url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!imgRes.ok) {
      throw createAiError("Failed to download temporary AI-generated image.", 502);
    }
    const mimeType = imgRes.headers.get("content-type")?.split(";")[0] || "image/png";
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    return { buffer, mimeType };
  }

  throw createAiError("AI provider did not return usable image data.", 502);
};

const callOpenAiSingleImage = async ({
  config,
  prompt,
  referenceBufferObj = null,
}) => {
  const supportsEdits = config.isGptImage;

  // Attempt image-reference edit for variations 2-5 on gpt-image-1 to preserve flooring pattern/color consistency
  if (supportsEdits && referenceBufferObj?.buffer) {
    try {
      const form = new FormData();
      const blob = new Blob([referenceBufferObj.buffer], { type: referenceBufferObj.mimeType });
      form.append("model", config.imageModel);
      form.append("image", blob, referenceBufferObj.filename || "reference.png");
      form.append("prompt", prompt);
      form.append("size", config.imageSize);
      form.append("quality", config.imageQuality);

      const editRes = await fetch(`${config.baseUrl}/images/edits`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: form,
        signal: AbortSignal.timeout(config.timeoutMs),
      });

      if (editRes.ok) {
        const editJson = await editRes.json();
        return await extractImageBufferFromOpenAiPayload(editJson, config.timeoutMs);
      }
      // If upstream returns 401/429, fail immediately rather than retrying blindly
      if (editRes.status === 401 || editRes.status === 403 || editRes.status === 429) {
        throw await mapUpstreamError(editRes, "AI image edit failed.");
      }
    } catch (err) {
      if (err.statusCode === 401 || err.statusCode === 403 || err.statusCode === 429 || err.statusCode === 503) {
        throw err;
      }
      // Otherwise fall back to pure prompt generation below
    }
  }

  const requestBody = {
    model: config.imageModel,
    prompt,
    n: 1,
    size: config.imageSize,
    quality: config.imageQuality,
    ...(config.isGptImage
      ? { output_format: "webp" }
      : { response_format: "b64_json" }),
  };

  let res;
  try {
    res = await fetch(`${config.baseUrl}/images/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      throw createAiError("AI image generation timed out. Try regenerating individual images.", 504);
    }
    throw createAiError("Unable to reach AI image generation service.", 502);
  }

  if (!res.ok) {
    throw await mapUpstreamError(res, "AI provider failed to generate product image.");
  }

  const data = await res.json().catch(() => null);
  return await extractImageBufferFromOpenAiPayload(data, config.timeoutMs);
};

const callGeminiSingleImage = async ({
  config,
  prompt,
  referenceBufferObj = null,
}) => {
  const parts = [];
  if (referenceBufferObj?.buffer) {
    parts.push({
      inlineData: {
        mimeType: referenceBufferObj.mimeType || "image/png",
        data: referenceBufferObj.buffer.toString("base64"),
      },
    });
  }
  parts.push({ text: prompt });

  let res;
  try {
    const endpoint = `${config.geminiBaseUrl}/models/${encodeURIComponent(config.imageModel)}:generateContent`;
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.geminiApiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
        },
      }),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      throw createAiError("Gemini image generation timed out. Try regenerating individual images.", 504);
    }
    throw createAiError("Unable to reach Gemini image generation service.", 502);
  }

  if (!res.ok) {
    throw await mapGeminiUpstreamError(res, "Gemini failed to generate product image.");
  }

  const data = await res.json().catch(() => null);
  const candidateParts = data?.candidates?.[0]?.content?.parts || [];
  const imgPart = candidateParts.find((p) => p?.inlineData?.data);
  if (!imgPart?.inlineData?.data) {
    throw createAiError("Gemini returned no image bytes for this prompt.", 502);
  }

  return {
    buffer: Buffer.from(imgPart.inlineData.data, "base64"),
    mimeType: imgPart.inlineData.mimeType || "image/png",
  };
};

const mapCloudflareUpstreamError = async (res, fallbackMsg) => {
  let upstreamMessage = "";
  try {
    const body = await res.json();
    upstreamMessage = String(body?.errors?.[0]?.message || body?.message || "");
  } catch {
    // ignore unparseable body
  }

  if (res.status === 401 || res.status === 403 || /authentication|unauthorized|invalid token/i.test(upstreamMessage)) {
    return createAiError(
      "Cloudflare AI authentication failed. Verify CLOUDFLARE_API_KEY and CLOUDFLARE_ACCOUNT_ID in backend/.env.",
      503
    );
  }
  if (res.status === 404) {
    return createAiError(
      "Cloudflare Workers AI model or Account ID was not found. Check CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_IMAGE_MODEL in backend/.env.",
      400
    );
  }
  if (res.status === 429) {
    return createAiError("Cloudflare Workers AI rate limit reached. Please wait a moment and try again.", 429);
  }
  if (res.status === 400) {
    return createAiError(
      upstreamMessage || "Cloudflare Workers AI rejected the image generation request parameters.",
      400
    );
  }
  return createAiError(upstreamMessage || fallbackMsg, 502);
};

const callCloudflareSingleImage = async ({ config, prompt }) => {
  const endpoint = `${config.cloudflareBaseUrl}/accounts/${encodeURIComponent(
    config.cloudflareAccountId
  )}/ai/run/${config.imageModel}`;

  const requestBody = {
    prompt,
    ...(config.imageModel.includes("flux-1-schnell") ? { steps: 6 } : {}),
  };

  let res;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.cloudflareApiKey}`,
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      throw createAiError("Cloudflare image generation timed out. Try regenerating individual images.", 504);
    }
    throw createAiError("Unable to reach Cloudflare Workers AI image service.", 502);
  }

  if (!res.ok) {
    throw await mapCloudflareUpstreamError(res, "Cloudflare failed to generate product image.");
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  if (contentType.startsWith("image/")) {
    const buffer = Buffer.from(await res.arrayBuffer());
    const detectedMime = detectImageFormat(buffer) || contentType.split(";")[0] || "image/png";
    return { buffer, mimeType: detectedMime };
  }

  const data = await res.json().catch(() => null);
  if (data?.success === false) {
    throw createAiError(
      data?.errors?.[0]?.message || "Cloudflare Workers AI returned an error generating the image.",
      502
    );
  }

  const rawBase64 =
    typeof data?.result?.image === "string"
      ? data.result.image
      : typeof data?.result?.b64_json === "string"
        ? data.result.b64_json
        : typeof data?.result === "string"
          ? data.result
          : "";

  if (!rawBase64) {
    throw createAiError("Cloudflare Workers AI returned no usable image data.", 502);
  }

  const cleanBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
  const buffer = Buffer.from(cleanBase64, "base64");
  const detectedMime = detectImageFormat(buffer) || "image/jpeg";
  return { buffer, mimeType: detectedMime };
};

const callConfiguredSingleImage = (args) => {
  if (args.config.imageProvider === "cloudflare") {
    return callCloudflareSingleImage(args);
  }
  if (args.config.imageProvider === "gemini") {
    return callGeminiSingleImage(args);
  }
  return callOpenAiSingleImage(args);
};

/**
 * Generates 1–5 consistent flooring images anchored on the Main Product Image.
 * Stores every valid generated image in permanent storage (Cloudinary or /uploads/ai-*).
 */
export const generateProductImages = async (rawProductInput, options = {}) => {
  const config = getAiConfig();
  ensureProviderConfigured(config, "image");

  const ctx = sanitizeProductContext(rawProductInput);
  if (!ctx.name || !ctx.category) {
    throw createAiError("Product Name and Product Category are required before generating images.", 400);
  }

  const requestedCount = Math.min(5, Math.max(1, Number(options.count) || 5));
  const targetVariations = AI_IMAGE_VARIATIONS.slice(0, requestedCount);

  const results = [];
  let referenceBufferObj = null;

  for (const variation of targetVariations) {
    const prompt = buildImageVariationPrompt(ctx, variation.key, Boolean(referenceBufferObj));

    try {
      const { buffer, mimeType } = await callConfiguredSingleImage({
        config,
        prompt,
        referenceBufferObj: variation.key === "main" ? null : referenceBufferObj,
      });

      const stored = await saveImageBufferToStorage({
        buffer,
        mimeType,
        originalName: `ai-${variation.key}.webp`,
        prefix: `ai-${variation.key}`,
        maxBytes: 10 * 1024 * 1024,
        requireMagicBytes: true,
      });

      if (variation.key === "main" && !referenceBufferObj) {
        referenceBufferObj = {
          buffer,
          mimeType: stored.mimeType || mimeType,
          filename: "main-product.png",
        };
      }

      results.push({
        variationKey: variation.key,
        order: variation.order,
        label: variation.label,
        kind: variation.kind,
        description: variation.description,
        url: stored.url,
        provider: stored.provider,
        alt: `${ctx.name} — ${variation.label}`,
        status: "ready",
        usedReference: variation.key !== "main" && Boolean(referenceBufferObj),
      });
    } catch (err) {
      // Abort early if the very first image fails due to auth, rate limits, or configuration
      if (results.length === 0) {
        throw err;
      }
      results.push({
        variationKey: variation.key,
        order: variation.order,
        label: variation.label,
        kind: variation.kind,
        description: variation.description,
        url: "",
        alt: `${ctx.name} — ${variation.label}`,
        status: "failed",
        error: err.message || "Generation failed for this slot",
      });
    }
  }

  return {
    provider: config.imageProvider,
    model: config.imageModel,
    images: results,
  };
};

/**
 * Regenerates a single image variation slot, optionally grounded visually on the Main Product Image.
 */
export const regenerateSingleProductImage = async (rawProductInput, options = {}) => {
  const config = getAiConfig();
  ensureProviderConfigured(config, "image");

  const ctx = sanitizeProductContext(rawProductInput);
  if (!ctx.name || !ctx.category) {
    throw createAiError("Product Name and Product Category are required before regenerating an image.", 400);
  }

  const variationKey = String(options.variationKey || "").trim();
  const variation = AI_IMAGE_VARIATIONS.find((v) => v.key === variationKey);
  if (!variation) {
    throw createAiError(
      `Invalid variationKey "${variationKey}". Expected one of: ${Array.from(VALID_VARIATION_KEYS).join(", ")}.`,
      400
    );
  }

  const referenceBufferObj =
    variation.key !== "main" && options.referenceImageUrl
      ? await loadReferenceBuffer(options.referenceImageUrl)
      : null;

  const prompt = buildImageVariationPrompt(ctx, variation.key, Boolean(referenceBufferObj));

  const { buffer, mimeType } = await callConfiguredSingleImage({
    config,
    prompt,
    referenceBufferObj,
  });

  const stored = await saveImageBufferToStorage({
    buffer,
    mimeType,
    originalName: `ai-${variation.key}.webp`,
    prefix: `ai-${variation.key}`,
    maxBytes: 10 * 1024 * 1024,
    requireMagicBytes: true,
  });

  return {
    provider: config.imageProvider,
    model: config.imageModel,
    image: {
      variationKey: variation.key,
      order: variation.order,
      label: variation.label,
      kind: variation.kind,
      description: variation.description,
      url: stored.url,
      provider: stored.provider,
      alt: `${ctx.name} — ${variation.label}`,
      status: "ready",
      usedReference: Boolean(referenceBufferObj),
    },
  };
};
