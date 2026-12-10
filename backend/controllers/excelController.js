import ExcelJS from "exceljs";
import mongoose from "mongoose";
import Product, {
  PRICING_UNITS,
  CURRENCIES,
  PRODUCT_STATUSES,
  AVAILABILITY_STATUSES,
  slugify,
} from "../models/Product.js";
import Category from "../models/Category.js";
import ImportHistory from "../models/ImportHistory.js";
import {
  flooringSubcategories,
  resolveCategoryMetadata,
} from "../data/categoriesData.js";
import {
  EXCEL_COLUMNS,
  HEADER_ALIASES,
  TEMPLATE_INSTRUCTIONS,
  FIELD_GUIDE_ROWS,
  EXCEL_DROPDOWN_DICTIONARY,
} from "../utils/excelColumns.js";
import {
  escapeRegex,
  isValidImageUrlOrPath,
  normalizeUnit,
  recordAuditLog,
} from "../utils/productHelpers.js";
import {
  calculateCoveragePerBox,
  normalizeMmString,
  parseMmNumeric,
} from "../utils/dimensions.js";

const safeCellString = (val) => {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if (val.text !== undefined) return String(val.text).trim();
    if (val.result !== undefined) return String(val.result).trim();
    if (Array.isArray(val.richText)) return val.richText.map((r) => r.text).join("").trim();
    if (val instanceof Date) return val.toISOString().split("T")[0];
  }
  return String(val).trim();
};

const sanitizeExportCell = (val) => {
  if (val === null || val === undefined) return "";
  if (typeof val === "number" || typeof val === "boolean") return val;
  const s = String(val);
  // Prevent CSV/Excel formula injection
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
};

const parseStrictBoolean = (raw) => {
  const s = safeCellString(raw).toLowerCase();
  if (!s) return { provided: false, valid: true, value: undefined };
  if (["yes", "true", "1", "y"].includes(s)) return { provided: true, valid: true, value: true };
  if (["no", "false", "0", "n"].includes(s)) return { provided: true, valid: true, value: false };
  return { provided: true, valid: false, value: undefined };
};

const parseStrictNumber = (raw) => {
  const s = safeCellString(raw);
  if (!s) return { provided: false, valid: true, value: undefined };
  const cleaned = s.replace(/,/g, "");
  const n = Number(cleaned);
  if (Number.isNaN(n) || !Number.isFinite(n)) {
    return { provided: true, valid: false, value: undefined };
  }
  return { provided: true, valid: true, value: n };
};

const normalizeEnum = (raw, allowedList) => {
  const s = safeCellString(raw);
  if (!s) return { provided: false, valid: true, value: undefined };
  const matched = allowedList.find((item) => item.toLowerCase() === s.toLowerCase());
  if (matched) return { provided: true, valid: true, value: matched };
  return { provided: true, valid: false, value: s };
};

const CANONICAL_MATERIAL_OPTIONS = [
  "Clay",
  "porcelain",
  "Ceramic",
  "stone",
  "Vitrified ceramic",
  "Marble chips",
  "cement/resin",
  "Pigmented cement",
  "Natural stone",
  "Natural hardwood",
  "Multi-layer wood",
  "HDF laminate",
  "vinyl parquet",
  "PVC vinyl",
  "Synthetic polymer",
  "Epoxy resin",
  "Polyurethane resin",
  "Resin",
  "Methyl Methacrylate",
  "Textile fibers",
  "Nylon / polypropylene",
  "Natural timber",
];

const CANONICAL_PATTERN_OPTIONS = [
  "Straight / Grid",
  "Staggered / Running Bond",
  "Mosaic / Patterned",
  "Modular / Versailles",
  "Border & Inlay Designs",
  "Random / Mixed Width",
  "Parquet & Geometric Styles",
  "Herringbone",
  "Chevron",
  "Other",
];

const PATTERN_ALIAS_MAP = {
  straight: "Straight / Grid",
  grid: "Straight / Grid",
  "straight / grid": "Straight / Grid",
  "brick / staggered": "Staggered / Running Bond",
  staggered: "Staggered / Running Bond",
  brick: "Staggered / Running Bond",
  "running bond": "Staggered / Running Bond",
  "staggered / running bond": "Staggered / Running Bond",
  mosaic: "Mosaic / Patterned",
  patterned: "Mosaic / Patterned",
  "mosaic / patterned": "Mosaic / Patterned",
  versailles: "Modular / Versailles",
  modular: "Modular / Versailles",
  "modular / versailles": "Modular / Versailles",
  border: "Border & Inlay Designs",
  inlay: "Border & Inlay Designs",
  "border & inlay designs": "Border & Inlay Designs",
  random: "Random / Mixed Width",
  "mixed width": "Random / Mixed Width",
  "random / mixed width": "Random / Mixed Width",
  basketweave: "Parquet & Geometric Styles",
  parquet: "Parquet & Geometric Styles",
  geometric: "Parquet & Geometric Styles",
  "parquet & geometric styles": "Parquet & Geometric Styles",
  herringbone: "Herringbone",
  chevron: "Chevron",
  diagonal: "Other",
  custom: "Other",
  other: "Other",
};

const resolveImportedMaterial = (rawMaterial, rawBaseMaterial) => {
  const source = safeCellString(rawMaterial) || safeCellString(rawBaseMaterial);
  if (!source) return "";
  const exact = CANONICAL_MATERIAL_OPTIONS.find((m) => m.toLowerCase() === source.toLowerCase());
  return exact || source;
};

const resolveImportedPattern = (rawPattern, rawCompatiblePatterns) => {
  let candidate = safeCellString(rawPattern);
  if (!candidate && rawCompatiblePatterns) {
    const firstToken = safeCellString(rawCompatiblePatterns)
      .split(/[;,]/)
      .map((s) => s.trim())
      .filter(Boolean)[0];
    if (firstToken && firstToken.toLowerCase() !== "not applicable") {
      candidate = firstToken;
    }
  }
  if (!candidate) return "";
  const lower = candidate.toLowerCase();
  if (PATTERN_ALIAS_MAP[lower]) return PATTERN_ALIAS_MAP[lower];
  const exact = CANONICAL_PATTERN_OPTIONS.find((p) => p.toLowerCase() === lower);
  return exact || candidate;
};

const getProductExportValue = (product, key) => {
  if (key.startsWith("dim.")) {
    return product.dimensions?.[key.slice(4)] ?? "";
  }
  if (key.startsWith("tech.")) {
    return product.technicalSpecs?.[key.slice(5)] ?? "";
  }
  if (key === "additionalImages") {
    const extras = (product.gallery || []).filter((u) => u && u !== product.thumbnail);
    return extras.join("; ");
  }
  if (key === "compatibleLayingPatterns") {
    return Array.isArray(product.compatibleLayingPatterns) ? product.compatibleLayingPatterns.join("; ") : "";
  }
  if (["isPopular", "isFeatured", "isNewArrival", "isVisible", "priceIncludesVat", "madeToOrder", "sampleAvailable"].includes(key)) {
    return product[key] ? "Yes" : "No";
  }
  if (["createdAt", "updatedAt", "priceValidUntil"].includes(key)) {
    return product[key] ? new Date(product[key]).toISOString().split("T")[0] : "";
  }
  return product[key] ?? "";
};

const buildExportWorkbook = async (products) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Floor First Product Management";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Flooring Product Master", {
    views: [{ state: "frozen", ySplit: 4, xSplit: 4 }],
  });

  // Row 1: Title banner
  sheet.addRow(["FLOORFIRST | UNIFIED FLOORING PRODUCT MASTER"]);
  sheet.getRow(1).font = { bold: true, size: 13 };

  // Row 2: Guidance
  sheet.addRow([
    "One row = one sellable product / shade / SKU. SKU Code is the unique import key. Leave non-applicable technical fields blank.",
  ]);
  sheet.getRow(2).font = { italic: true, size: 10, color: { argb: "FF555555" } };

  // Row 3: Group headers
  const groupRow = sheet.addRow(EXCEL_COLUMNS.map((c) => c.group));
  groupRow.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
  groupRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF222831" } };
  });

  // Row 4: Column headers
  const headerRow = sheet.addRow(EXCEL_COLUMNS.map((c) => c.header));
  headerRow.font = { bold: true, size: 10 };
  headerRow.eachCell((cell, colNumber) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3EFEA" } };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FFCCCCCC" } },
    };
    const colDef = EXCEL_COLUMNS[colNumber - 1];
    sheet.getColumn(colNumber).width = colDef?.width || 18;
  });

  for (const p of products) {
    const rowVals = EXCEL_COLUMNS.map((col) => sanitizeExportCell(getProductExportValue(p, col.key)));
    sheet.addRow(rowVals);
  }

  return workbook;
};

// @desc    Download official Floor-First Excel template matching uploaded master workbook
// @route   GET /api/admin/products/import/template
export const downloadImportTemplate = async (req, res, next) => {
  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Floor First";
    workbook.created = new Date();

    // Sheet 1: Instructions
    const instSheet = workbook.addWorksheet("Instructions");
    instSheet.getColumn(1).width = 28;
    instSheet.getColumn(2).width = 92;
    TEMPLATE_INSTRUCTIONS.forEach((row, idx) => {
      const r = instSheet.addRow(row);
      if (idx === 0) r.font = { bold: true, size: 13 };
      else if (row[0]) r.getCell(1).font = { bold: true };
    });

    // Sheet 2: Flooring Product Master
    const masterSheet = workbook.addWorksheet("Flooring Product Master", {
      views: [{ state: "frozen", ySplit: 4, xSplit: 4 }],
    });
    masterSheet.addRow(["FLOORFIRST | UNIFIED FLOORING PRODUCT MASTER"]);
    masterSheet.getRow(1).font = { bold: true, size: 13 };
    masterSheet.addRow([
      "One row = one sellable product / shade / SKU. Enter prices with their corresponding unit; leave non-applicable technical fields blank. Do not create duplicate rows for the same SKU.",
    ]);
    masterSheet.getRow(2).font = { italic: true, size: 10, color: { argb: "FF555555" } };

    const groupRow = masterSheet.addRow(EXCEL_COLUMNS.map((c) => c.group));
    groupRow.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    groupRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF222831" } };
    });

    const headerRow = masterSheet.addRow(EXCEL_COLUMNS.map((c) => c.header));
    headerRow.font = { bold: true, size: 10 };
    headerRow.eachCell((cell, colNumber) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3EFEA" } };
      masterSheet.getColumn(colNumber).width = EXCEL_COLUMNS[colNumber - 1]?.width || 18;
    });

    // Preload 1 sample example row + the 39 Draft category placeholder rows from the uploaded template
    const sampleRow = EXCEL_COLUMNS.map((c) => {
      const sampleValues = {
        id: "PRD-SAMPLE-001",
        sku: "FF-SPC-SAMPLE-01",
        name: "Nordic Oak Rigid SPC 5mm (Example Row)",
        category: "SPC Flooring",
        categoryGroup: "Resilient / Vinyl",
        brand: "Floor First",
        shadeName: "Natural Oak",
        status: "Draft",
        isPopular: "Yes",
        isFeatured: "No",
        isNewArrival: "Yes",
        isVisible: "No",
        shortDescription: "100% waterproof rigid core SPC click-lock plank.",
        description: "Sample product row showing valid formatting. Change Status to Active & Visible to Yes before importing to live catalog.",
        "dim.productForm": "Plank",
        "dim.length": "1220",
        "dim.width": "180",
        "dim.thickness": "5",
        "dim.dimensionUnit": "mm",
        "dim.piecesPerBox": "10",
        "dim.coveragePerBox": "2.196",
        "dim.coverageUnit": "sqm",
        "dim.packagingUnit": "box",
        "tech.baseMaterial": "Stone Plastic Composite",
        material: "PVC vinyl",
        pattern: "Straight / Grid",
        "tech.wearLayerThickness": "0.5",
        finish: "Matt",
        installationOption: "Click-lock / Floating",
        compatibleLayingPatterns: "Straight; Herringbone",
        waterResistance: "Waterproof",
        indoorOutdoorUse: "Indoor",
        warranty: "15 Years",
        mrp: 89,
        sellingPrice: 69,
        pricingUnit: "sqm",
        installationPrice: 25,
        installationPriceUnit: "sqm",
        wastageDefaultPercent: 7,
        wastageSpecialPercent: 12,
        currency: "AED",
        vatTreatment: "Standard rated",
        priceIncludesVat: "Yes",
        availabilityStatus: "In Stock",
        stockQuantity: 350,
        stockUnit: "sqm",
        lowStockThreshold: 50,
        sampleAvailable: "Yes",
      };
      return sampleValues[c.key] ?? "";
    });
    masterSheet.addRow(sampleRow);

    for (const sub of flooringSubcategories) {
      const placeholderRow = EXCEL_COLUMNS.map((c) => {
        if (c.key === "category") return sub.name;
        if (c.key === "categoryGroup") return sub.categoryGroup;
        if (c.key === "status") return "Draft";
        return "";
      });
      masterSheet.addRow(placeholderRow);
    }

    // Sheet 3: Field Guide
    const guideSheet = workbook.addWorksheet("Field Guide");
    guideSheet.getColumn(1).width = 26;
    guideSheet.getColumn(2).width = 48;
    guideSheet.getColumn(3).width = 24;
    guideSheet.getColumn(4).width = 56;
    FIELD_GUIDE_ROWS.forEach((row, idx) => {
      const r = guideSheet.addRow(row);
      if (idx === 0) r.font = { bold: true };
    });

    // Sheet 4: Dropdown Lists
    const dropdownSheet = workbook.addWorksheet("Dropdown Lists");
    const dictKeys = Object.keys(EXCEL_DROPDOWN_DICTIONARY);
    const dictHeaders = [
      "Product Type",
      "Product Category Group",
      "Product Status",
      "Availability Status",
      "Product Form",
      "Dimension Unit",
      "Coverage Unit",
      "Packaging Unit",
      "Weight Unit",
      "Price Unit",
      "Installation Price Unit",
      "Minimum Order Unit",
      "Currency",
      "VAT Treatment",
      "Yes / No",
      "Sample Available?",
      "Indoor / Outdoor Use",
      "Surface Finish",
      "Compatible Laying Patterns",
      "Installation / Fixing Method",
      "Water / Moisture Resistance",
      "Sample Request Status",
    ];
    const dHeaderRow = dropdownSheet.addRow(dictHeaders);
    dHeaderRow.font = { bold: true };

    const maxLen = Math.max(...dictKeys.map((k) => EXCEL_DROPDOWN_DICTIONARY[k].length));
    for (let i = 0; i < maxLen; i++) {
      dropdownSheet.addRow(dictKeys.map((k) => EXCEL_DROPDOWN_DICTIONARY[k][i] ?? ""));
    }
    dictHeaders.forEach((_, idx) => {
      dropdownSheet.getColumn(idx + 1).width = 24;
    });

    // Attach Excel list data validations for key columns on rows 5..200
    const colIndexByDict = new Map();
    dictKeys.forEach((k, idx) => {
      const letter = dropdownSheet.getColumn(idx + 1).letter;
      colIndexByDict.set(k, `'Dropdown Lists'!$${letter}$2:$${letter}$${EXCEL_DROPDOWN_DICTIONARY[k].length + 1}`);
    });
    EXCEL_COLUMNS.forEach((col, colIdx) => {
      if (!col.dropdown || !colIndexByDict.has(col.dropdown)) return;
      const formula = colIndexByDict.get(col.dropdown);
      const colLetter = masterSheet.getColumn(colIdx + 1).letter;
      for (let r = 5; r <= 120; r++) {
        masterSheet.getCell(`${colLetter}${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [formula],
        };
      }
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="FloorFirst_Product_Master_Template.xlsx"'
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    next(error);
  }
};

// @desc    Parse uploaded .xlsx or .csv file, validate against MongoDB, return diff preview
// @route   POST /api/admin/products/import/preview
export const previewExcelImport = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Please upload an Excel (.xlsx) or CSV (.csv) file" });
    }

    const fileName = req.file.originalname || "import.xlsx";
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (!["xlsx", "csv"].includes(ext)) {
      return res.status(400).json({
        message: "Unsupported file type. Please upload a .xlsx or .csv file.",
      });
    }

    const workbook = new ExcelJS.Workbook();
    if (ext === "csv") {
      const csvText = req.file.buffer.toString("utf8");
      const lines = csvText.split(/\r?\n/);
      const ws = workbook.addWorksheet("Sheet1");
      // Simple RFC4180-compatible CSV parser
      for (const line of lines) {
        if (!line.trim()) continue;
        const cells = [];
        let cur = "";
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
              cur += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === "," && !inQuotes) {
            cells.push(cur);
            cur = "";
          } else {
            cur += ch;
          }
        }
        cells.push(cur);
        ws.addRow(cells);
      }
    } else {
      await workbook.xlsx.load(req.file.buffer);
    }

    const worksheet =
      workbook.getWorksheet("Flooring Product Master") ||
      workbook.worksheets.find(
        (ws) => !["Instructions", "Field Guide", "Dropdown Lists"].includes(ws.name)
      ) ||
      workbook.worksheets[0];

    if (!worksheet || worksheet.rowCount === 0) {
      return res.status(400).json({ message: "The uploaded spreadsheet is empty" });
    }

    // Locate header row (supports row 1 standard headers or row 4 template headers)
    let headerRowIndex = -1;
    let headerMap = new Map(); // colNumber -> { rawHeader, mappedKey }

    const scanLimit = Math.min(12, worksheet.rowCount);
    for (let r = 1; r <= scanLimit; r++) {
      const row = worksheet.getRow(r);
      const tempMap = new Map();
      let hasSku = false;
      let hasNameOrPrice = false;

      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const raw = safeCellString(cell.value);
        if (!raw) return;
        const normalized = raw.toLowerCase().replace(/\s+/g, " ");
        const mappedKey = HEADER_ALIASES[normalized] || null;
        if (mappedKey === "sku") hasSku = true;
        if (mappedKey === "name" || mappedKey === "sellingPrice") hasNameOrPrice = true;
        tempMap.set(colNumber, { rawHeader: raw, mappedKey });
      });

      if (hasSku && hasNameOrPrice) {
        headerRowIndex = r;
        headerMap = tempMap;
        break;
      }
    }

    if (headerRowIndex === -1) {
      return res.status(400).json({
        message:
          'Required headers missing. Expected columns such as "SKU Code" (or "SKU"), "Product Name" (or "Name"), and "Selling Price".',
      });
    }

    const mappedKeys = new Set([...headerMap.values()].map((v) => v.mappedKey).filter(Boolean));
    const missingReqCols = [];
    if (!mappedKeys.has("sku")) missingReqCols.push("SKU Code");
    if (!mappedKeys.has("name")) missingReqCols.push("Product Name");
    if (!mappedKeys.has("sellingPrice")) missingReqCols.push("Selling Price");
    if (missingReqCols.length > 0) {
      return res.status(400).json({
        message: `Missing required columns: ${missingReqCols.join(", ")}`,
      });
    }

    // Load DB lookup maps
    const [existingProducts, dbCategories] = await Promise.all([
      Product.find({}).lean(),
      Category.find({ isArchived: { $ne: true } }).populate("parentCategory", "name slug legacyId").lean(),
    ]);

    const productBySku = new Map(existingProducts.map((p) => [p.sku.toUpperCase(), p]));
    const validCategoryNames = new Set([
      ...dbCategories.map((c) => c.name.toLowerCase()),
      ...dbCategories.map((c) => c.slug.toLowerCase()),
      ...flooringSubcategories.map((s) => s.name.toLowerCase()),
      ...["Porcelain", "Mosaic", "Terrazzo", "Ceramic", "Marble", "Travertine", "Granite", "Limestone", "Slate", "Sandstone", "Quartzite", "Onyx", "Basalt", "Engineered Wood", "Parquet", "Laminate", "Bamboo", "Hardwood", "SPC Click", "LVT", "WPC", "PVC Rolls", "Epoxy Coating", "Self-Leveling", "PU Floor", "MMA", "Wall-to-Wall", "Carpet Tiles", "Area Rugs", "WPC Decking", "Natural Wood", "Composite", "Gym Tiles", "Sports Surface", "Playground", "Anti-Fatigue"].map((x) => x.toLowerCase()),
    ]);
    const dbCategoryByName = new Map(dbCategories.map((c) => [c.name.toLowerCase(), c]));

    const seenFileSkus = new Map(); // sku -> firstRowNumber
    const errors = [];
    const previewRows = [];
    const fieldDiffs = [];
    const rowsToCreate = [];
    const rowsToUpdate = [];

    let totalRows = 0;
    let ignoredPlaceholderRows = 0;
    let newCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;
    let invalidCount = 0;

    for (let r = headerRowIndex + 1; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      const rawObj = {};
      const extraSpecs = [];
      let nonEmptyCount = 0;

      headerMap.forEach((meta, colNum) => {
        const val = safeCellString(row.getCell(colNum).value);
        if (val !== "") nonEmptyCount++;
        if (meta.mappedKey) {
          rawObj[meta.mappedKey] = val;
        } else if (val !== "") {
          extraSpecs.push({ key: meta.rawHeader, value: val, group: "Imported Spec" });
        }
      });

      if (nonEmptyCount === 0) continue;

      // Ignore untouched category placeholder rows from the Floor-First master template
      const isTemplatePlaceholder =
        !rawObj.sku &&
        !rawObj.name &&
        !rawObj.sellingPrice &&
        !rawObj.mrp &&
        !rawObj.stockQuantity &&
        Boolean(rawObj.category) &&
        (!rawObj.status || rawObj.status.toLowerCase() === "draft");

      if (isTemplatePlaceholder) {
        ignoredPlaceholderRows++;
        continue;
      }

      totalRows++;
      const rowErrors = [];
      const sku = safeCellString(rawObj.sku).toUpperCase();

      if (!sku) {
        rowErrors.push({ row: r, sku: "", field: "SKU Code", message: "SKU Code is required" });
      } else if (!/^[A-Z0-9][A-Z0-9_-]{1,63}$/.test(sku)) {
        rowErrors.push({
          row: r,
          sku,
          field: "SKU Code",
          message: "SKU must be 2–64 alphanumeric/hyphen/underscore characters",
        });
      } else if (seenFileSkus.has(sku)) {
        rowErrors.push({
          row: r,
          sku,
          field: "SKU Code",
          message: `Duplicate SKU "${sku}" in file (first seen on row ${seenFileSkus.get(sku)})`,
        });
      } else {
        seenFileSkus.set(sku, r);
      }

      const existing = sku ? productBySku.get(sku) : null;
      const name = safeCellString(rawObj.name);
      if (!existing && !name) {
        rowErrors.push({ row: r, sku, field: "Product Name", message: "Product Name is required for new products" });
      }

      const categoryVal = safeCellString(rawObj.category);
      if (!existing && !categoryVal) {
        rowErrors.push({ row: r, sku, field: "Product Type / Category", message: "Category is required for new products" });
      } else if (categoryVal && !validCategoryNames.has(categoryVal.toLowerCase())) {
        rowErrors.push({
          row: r,
          sku,
          field: "Product Type / Category",
          message: `Unknown category "${categoryVal}". Must match an existing category or flooring type.`,
        });
      }

      // Numeric validations
      const sellingParsed = parseStrictNumber(rawObj.sellingPrice);
      if (!existing && !sellingParsed.provided) {
        rowErrors.push({ row: r, sku, field: "Selling Price", message: "Selling Price is required for new products" });
      } else if (!sellingParsed.valid || (sellingParsed.provided && sellingParsed.value < 0)) {
        rowErrors.push({ row: r, sku, field: "Selling Price", message: "Invalid Selling Price" });
      }

      const mrpParsed = parseStrictNumber(rawObj.mrp);
      if (!mrpParsed.valid || (mrpParsed.provided && mrpParsed.value < 0)) {
        rowErrors.push({ row: r, sku, field: "MRP", message: "Invalid MRP" });
      } else if (
        mrpParsed.provided &&
        mrpParsed.value > 0 &&
        sellingParsed.provided &&
        sellingParsed.valid &&
        sellingParsed.value > mrpParsed.value
      ) {
        rowErrors.push({ row: r, sku, field: "Selling Price", message: "Selling Price exceeds MRP" });
      }

      const stockParsed = parseStrictNumber(rawObj.stockQuantity);
      if (!stockParsed.valid || (stockParsed.provided && stockParsed.value < 0)) {
        rowErrors.push({ row: r, sku, field: "Stock Quantity", message: "Invalid Stock Quantity" });
      }

      const reorderParsed = parseStrictNumber(rawObj.lowStockThreshold);
      if (!reorderParsed.valid || (reorderParsed.provided && reorderParsed.value < 0)) {
        rowErrors.push({ row: r, sku, field: "Reorder Level", message: "Invalid Reorder Level" });
      }

      const costParsed = parseStrictNumber(rawObj.costPrice);
      if (!costParsed.valid || (costParsed.provided && costParsed.value < 0)) {
        rowErrors.push({ row: r, sku, field: "Purchase Cost Price", message: "Invalid Purchase Cost Price" });
      }

      const installPriceParsed = parseStrictNumber(rawObj.installationPrice);
      if (!installPriceParsed.valid || (installPriceParsed.provided && installPriceParsed.value < 0)) {
        rowErrors.push({ row: r, sku, field: "Installation Price", message: "Invalid Installation Price" });
      }

      const wastageDefParsed = parseStrictNumber(rawObj.wastageDefaultPercent);
      if (!wastageDefParsed.valid || (wastageDefParsed.provided && (wastageDefParsed.value < 0 || wastageDefParsed.value > 100))) {
        rowErrors.push({ row: r, sku, field: "Wastage % – Default", message: "Wastage % must be 0–100" });
      }

      const wastageSpecParsed = parseStrictNumber(rawObj.wastageSpecialPercent);
      if (!wastageSpecParsed.valid || (wastageSpecParsed.provided && (wastageSpecParsed.value < 0 || wastageSpecParsed.value > 100))) {
        rowErrors.push({ row: r, sku, field: "Wastage % – Herringbone", message: "Wastage % must be 0–100" });
      }

      const mmNumericChecks = [
        ["dim.length", "Length (mm)"],
        ["dim.width", "Width (mm)"],
        ["dim.thickness", "Thickness / Height (mm)"],
        ["dim.piecesPerBox", "Pieces per Box / Pack"],
        ["tech.wearLayerThickness", "Wear Layer Thickness (mm)"],
      ];
      for (const [colKey, label] of mmNumericChecks) {
        const parsedDim = parseMmNumeric(rawObj[colKey]);
        if (parsedDim !== null && parsedDim < 0) {
          rowErrors.push({ row: r, sku, field: label, message: `${label} cannot be negative` });
        }
      }

      // Enum validations
      const statusEnum = normalizeEnum(rawObj.status, PRODUCT_STATUSES);
      if (!statusEnum.valid) {
        rowErrors.push({
          row: r,
          sku,
          field: "Product Status",
          message: `Invalid status "${rawObj.status}". Allowed: ${PRODUCT_STATUSES.join(", ")}`,
        });
      }

      const availEnum = normalizeEnum(rawObj.availabilityStatus, AVAILABILITY_STATUSES);
      if (!availEnum.valid) {
        rowErrors.push({
          row: r,
          sku,
          field: "Availability Status",
          message: `Invalid availability "${rawObj.availabilityStatus}". Allowed: ${AVAILABILITY_STATUSES.join(", ")}`,
        });
      }

      let pricingUnitVal;
      if (rawObj.pricingUnit) {
        const u = normalizeUnit(rawObj.pricingUnit);
        if (!PRICING_UNITS.includes(u)) {
          rowErrors.push({
            row: r,
            sku,
            field: "Selling Price Unit",
            message: `Invalid unit "${rawObj.pricingUnit}"`,
          });
        } else {
          pricingUnitVal = u;
        }
      }

      let currencyVal;
      if (rawObj.currency) {
        const cur = rawObj.currency.toUpperCase();
        if (!CURRENCIES.includes(cur)) {
          rowErrors.push({
            row: r,
            sku,
            field: "Currency",
            message: `Invalid currency "${rawObj.currency}"`,
          });
        } else {
          currencyVal = cur;
        }
      }

      // Boolean validations
      const popularBool = parseStrictBoolean(rawObj.isPopular);
      if (!popularBool.valid) rowErrors.push({ row: r, sku, field: "Popular?", message: `Invalid boolean "${rawObj.isPopular}"` });

      const featuredBool = parseStrictBoolean(rawObj.isFeatured);
      if (!featuredBool.valid) rowErrors.push({ row: r, sku, field: "Featured Product?", message: `Invalid boolean "${rawObj.isFeatured}"` });

      const newArrivalBool = parseStrictBoolean(rawObj.isNewArrival);
      if (!newArrivalBool.valid) rowErrors.push({ row: r, sku, field: "New Arrival?", message: `Invalid boolean "${rawObj.isNewArrival}"` });

      const visibleBool = parseStrictBoolean(rawObj.isVisible);
      if (!visibleBool.valid) rowErrors.push({ row: r, sku, field: "Visible on Website?", message: `Invalid boolean "${rawObj.isVisible}"` });

      const availableBool = parseStrictBoolean(rawObj.available);
      if (!availableBool.valid) rowErrors.push({ row: r, sku, field: "Available", message: `Invalid boolean "${rawObj.available}"` });

      const vatIncBool = parseStrictBoolean(rawObj.priceIncludesVat);
      if (!vatIncBool.valid) rowErrors.push({ row: r, sku, field: "Price Includes VAT?", message: `Invalid boolean "${rawObj.priceIncludesVat}"` });

      const madeToOrderBool = parseStrictBoolean(rawObj.madeToOrder);
      if (!madeToOrderBool.valid) rowErrors.push({ row: r, sku, field: "Made to Order?", message: `Invalid boolean "${rawObj.madeToOrder}"` });

      // Image URLs validation
      const primaryImg = safeCellString(rawObj.thumbnail);
      if (primaryImg && !isValidImageUrlOrPath(primaryImg)) {
        rowErrors.push({ row: r, sku, field: "Primary Product Photo URL", message: "Invalid primary image URL/path" });
      }
      const extraImgsRaw = safeCellString(rawObj.additionalImages || rawObj.imageUrls);
      const parsedImageList = [];
      if (primaryImg) parsedImageList.push(primaryImg);
      if (extraImgsRaw) {
        const splitUrls = extraImgsRaw.split(/[;|,]/).map((s) => s.trim()).filter(Boolean);
        for (const u of splitUrls) {
          if (!isValidImageUrlOrPath(u)) {
            rowErrors.push({ row: r, sku, field: "Additional Photo URLs", message: `Invalid image URL "${u}"` });
          } else if (!parsedImageList.includes(u)) {
            parsedImageList.push(u);
          }
        }
      }

      if (rowErrors.length > 0) {
        invalidCount++;
        errors.push(...rowErrors);
        previewRows.push({
          row: r,
          sku: sku || `ROW-${r}`,
          name: name || existing?.name || "",
          category: categoryVal || existing?.category || "",
          action: "Invalid",
          errors: rowErrors.map((e) => `${e.field}: ${e.message}`),
        });
        continue;
      }

      // Build normalized payload
      const catMeta = resolveCategoryMetadata(categoryVal || existing?.category, rawObj.categoryGroup || existing?.categoryGroup);
      const matchedCat = categoryVal ? dbCategoryByName.get(categoryVal.toLowerCase()) : null;

      let resolvedType = existing?.type || catMeta.type;
      if (matchedCat) {
        resolvedType = matchedCat.parentCategory?.legacyId || matchedCat.parentCategory?.slug || matchedCat.legacyId || resolvedType;
      }

      const importedMaterial = resolveImportedMaterial(rawObj.material, rawObj["tech.baseMaterial"]);
      const importedPattern = resolveImportedPattern(rawObj.pattern, rawObj.compatibleLayingPatterns);

      const normalizedDoc = {
        ...(rawObj.id ? { id: rawObj.id } : {}),
        sku,
        ...(rawObj.parentSku ? { parentSku: rawObj.parentSku.toUpperCase() } : {}),
        ...(name ? { name } : {}),
        ...(rawObj.websiteDisplayName ? { websiteDisplayName: rawObj.websiteDisplayName } : {}),
        ...(rawObj.slug ? { slug: slugify(rawObj.slug) } : {}),
        ...(categoryVal ? { category: categoryVal, subCategory: catMeta.canonicalCategory } : {}),
        ...(rawObj.categoryGroup || catMeta.categoryGroup ? { categoryGroup: rawObj.categoryGroup || catMeta.categoryGroup } : {}),
        ...(matchedCat ? { categoryRef: matchedCat._id } : {}),
        type: resolvedType,
        ...(rawObj.brand ? { brand: rawObj.brand } : {}),
        ...(rawObj.manufacturer ? { manufacturer: rawObj.manufacturer } : {}),
        ...(rawObj.collectionName ? { collectionName: rawObj.collectionName } : {}),
        ...(rawObj.shadeName ? { shadeName: rawObj.shadeName, shade: slugify(rawObj.shadeName) } : {}),
        ...(rawObj.shadeCode ? { shadeCode: rawObj.shadeCode } : {}),
        ...(rawObj.colourFamily ? { colourFamily: rawObj.colourFamily } : {}),
        ...(rawObj.colourDescription ? { colourDescription: rawObj.colourDescription } : {}),
        ...(rawObj.countryOfOrigin ? { countryOfOrigin: rawObj.countryOfOrigin } : {}),
        ...(rawObj.barcode ? { barcode: rawObj.barcode } : {}),
        ...(rawObj.shortDescription ? { shortDescription: rawObj.shortDescription } : {}),
        ...(rawObj.description ? { description: rawObj.description } : {}),
        ...(statusEnum.provided ? { status: statusEnum.value } : {}),
        ...(popularBool.provided ? { isPopular: popularBool.value } : {}),
        ...(featuredBool.provided ? { isFeatured: featuredBool.value } : {}),
        ...(newArrivalBool.provided ? { isNewArrival: newArrivalBool.value } : {}),
        ...(visibleBool.provided ? { isVisible: visibleBool.value } : {}),
        ...(sellingParsed.provided ? { sellingPrice: sellingParsed.value } : {}),
        ...(mrpParsed.provided ? { mrp: mrpParsed.value } : {}),
        ...(costParsed.provided ? { costPrice: costParsed.value } : {}),
        ...(rawObj.costPriceUnit ? { costPriceUnit: normalizeUnit(rawObj.costPriceUnit) } : {}),
        ...(pricingUnitVal ? { pricingUnit: pricingUnitVal } : {}),
        ...(installPriceParsed.provided ? { installationPrice: installPriceParsed.value } : {}),
        ...(rawObj.installationPriceUnit ? { installationPriceUnit: normalizeUnit(rawObj.installationPriceUnit) } : {}),
        ...(wastageDefParsed.provided ? { wastageDefaultPercent: wastageDefParsed.value } : {}),
        ...(wastageSpecParsed.provided ? { wastageSpecialPercent: wastageSpecParsed.value } : {}),
        ...(currencyVal ? { currency: currencyVal } : {}),
        ...(rawObj.vatTreatment ? { vatTreatment: rawObj.vatTreatment } : {}),
        ...(vatIncBool.provided ? { priceIncludesVat: vatIncBool.value } : {}),
        ...(stockParsed.provided ? { stockQuantity: stockParsed.value } : {}),
        ...(rawObj.stockUnit ? { stockUnit: normalizeUnit(rawObj.stockUnit) } : {}),
        ...(reorderParsed.provided ? { lowStockThreshold: reorderParsed.value } : {}),
        ...(availEnum.provided
          ? { availabilityStatus: availEnum.value }
          : availableBool.provided
          ? { availabilityStatus: availableBool.value ? "In Stock" : "Out of Stock" }
          : {}),
        ...(madeToOrderBool.provided ? { madeToOrder: madeToOrderBool.value } : {}),
        ...(rawObj.supplierName ? { supplierName: rawObj.supplierName } : {}),
        ...(rawObj.supplierCode ? { supplierCode: rawObj.supplierCode } : {}),
        ...(rawObj.supplierProductRef ? { supplierProductRef: rawObj.supplierProductRef } : {}),
        ...(rawObj.sampleSku ? { sampleSku: rawObj.sampleSku } : {}),
        ...(importedMaterial ? { material: importedMaterial } : {}),
        ...(importedPattern ? { pattern: importedPattern } : {}),
        ...(rawObj.finish ? { finish: rawObj.finish } : {}),
        ...(rawObj.installationOption ? { installationOption: rawObj.installationOption } : {}),
        ...(rawObj.waterResistance ? { waterResistance: rawObj.waterResistance } : {}),
        ...(rawObj.indoorOutdoorUse ? { indoorOutdoorUse: rawObj.indoorOutdoorUse } : {}),
        ...(rawObj.warranty ? { warranty: rawObj.warranty } : {}),
        ...(rawObj.compatibleLayingPatterns
          ? {
              compatibleLayingPatterns: rawObj.compatibleLayingPatterns
                .split(/[;,]/)
                .map((s) => s.trim())
                .filter(Boolean),
            }
          : {}),
        ...(rawObj.swatchImageUrl ? { swatchImageUrl: rawObj.swatchImageUrl } : {}),
        ...(rawObj.installationImageUrl ? { installationImageUrl: rawObj.installationImageUrl } : {}),
        ...(rawObj.datasheetUrl ? { datasheetUrl: rawObj.datasheetUrl } : {}),
        ...(rawObj.installationGuideUrl ? { installationGuideUrl: rawObj.installationGuideUrl } : {}),
        ...(rawObj.websiteCategory ? { websiteCategory: rawObj.websiteCategory } : {}),
        ...(rawObj.seoTitle ? { seoTitle: rawObj.seoTitle } : {}),
        ...(rawObj.seoDescription ? { seoDescription: rawObj.seoDescription } : {}),
        ...(rawObj.internalNotes ? { internalNotes: rawObj.internalNotes } : {}),
      };

      // Attach nested dimensions & technicalSpecs only for provided fields
      const dimUpdates = {};
      const techUpdates = {};
      Object.keys(rawObj).forEach((k) => {
        if (k.startsWith("dim.") && rawObj[k] !== "") dimUpdates[k.slice(4)] = rawObj[k];
        if (k.startsWith("tech.") && rawObj[k] !== "") techUpdates[k.slice(5)] = rawObj[k];
      });
      if (Object.keys(dimUpdates).length > 0) {
        const effectiveDimUnit =
          dimUpdates.dimensionUnit || existing?.dimensions?.dimensionUnit || "mm";
        if (effectiveDimUnit.toLowerCase() === "mm") {
          dimUpdates.dimensionUnit = "mm";
          if (dimUpdates.length !== undefined) dimUpdates.length = normalizeMmString(dimUpdates.length);
          if (dimUpdates.width !== undefined) dimUpdates.width = normalizeMmString(dimUpdates.width);
          if (dimUpdates.thickness !== undefined) dimUpdates.thickness = normalizeMmString(dimUpdates.thickness);
        }
        if (dimUpdates.piecesPerBox !== undefined) {
          dimUpdates.piecesPerBox = normalizeMmString(dimUpdates.piecesPerBox);
        }
        const computedCoverage = calculateCoveragePerBox({
          ...(existing?.dimensions || {}),
          ...dimUpdates,
        });
        if (computedCoverage) {
          dimUpdates.coveragePerBox = computedCoverage;
        }
        normalizedDoc.dimensions = dimUpdates;
      }
      if (Object.keys(techUpdates).length > 0) {
        if (techUpdates.wearLayerThickness !== undefined) {
          techUpdates.wearLayerThickness = normalizeMmString(techUpdates.wearLayerThickness);
        }
        normalizedDoc.technicalSpecs = techUpdates;
      }
      if (extraSpecs.length > 0) normalizedDoc.customSpecifications = extraSpecs;
      if (parsedImageList.length > 0) {
        normalizedDoc.thumbnail = parsedImageList[0];
        normalizedDoc.image = parsedImageList[0];
        normalizedDoc.images = parsedImageList.map((url, idx) => ({
          url,
          alt: name || existing?.name || sku,
          isPrimary: idx === 0,
          sortOrder: idx,
          kind: "gallery",
        }));
      }

      if (!existing) {
        newCount++;
        rowsToCreate.push(normalizedDoc);
        previewRows.push({
          row: r,
          sku,
          name: normalizedDoc.name,
          category: normalizedDoc.category,
          sellingPrice: normalizedDoc.sellingPrice,
          stockQuantity: normalizedDoc.stockQuantity ?? 250,
          action: "Create",
          errors: [],
        });
      } else {
        // Compute field-level diff for preview
        const comparableFields = [
          ["name", "Product Name"],
          ["category", "Category"],
          ["brand", "Brand"],
          ["mrp", "MRP"],
          ["sellingPrice", "Selling Price"],
          ["pricingUnit", "Pricing Unit"],
          ["currency", "Currency"],
          ["status", "Status"],
          ["availabilityStatus", "Availability"],
          ["stockQuantity", "Stock Quantity"],
          ["isPopular", "Popular"],
          ["isFeatured", "Featured"],
          ["isVisible", "Visible"],
          ["isNewArrival", "New Arrival"],
          ["finish", "Finish"],
          ["warranty", "Warranty"],
          ["thumbnail", "Primary Image"],
          ["description", "Description"],
        ];

        const rowDiffs = [];
        for (const [fieldKey, label] of comparableFields) {
          if (normalizedDoc[fieldKey] === undefined) continue;
          const prevVal = existing[fieldKey] ?? "";
          const nextVal = normalizedDoc[fieldKey];
          if (String(prevVal) !== String(nextVal)) {
            rowDiffs.push({
              sku,
              field: label,
              fieldKey,
              existingValue: prevVal,
              newValue: nextVal,
              action: "Update",
            });
          }
        }

        // Check nested dimension/tech/extra diffs too
        if (normalizedDoc.dimensions) {
          for (const [dk, dv] of Object.entries(normalizedDoc.dimensions)) {
            if (String(existing.dimensions?.[dk] ?? "") !== String(dv)) {
              rowDiffs.push({
                sku,
                field: `Dimension: ${dk}`,
                fieldKey: `dimensions.${dk}`,
                existingValue: existing.dimensions?.[dk] ?? "",
                newValue: dv,
                action: "Update",
              });
            }
          }
        }
        if (normalizedDoc.technicalSpecs) {
          for (const [tk, tv] of Object.entries(normalizedDoc.technicalSpecs)) {
            if (String(existing.technicalSpecs?.[tk] ?? "") !== String(tv)) {
              rowDiffs.push({
                sku,
                field: `Spec: ${tk}`,
                fieldKey: `technicalSpecs.${tk}`,
                existingValue: existing.technicalSpecs?.[tk] ?? "",
                newValue: tv,
                action: "Update",
              });
            }
          }
        }

        if (rowDiffs.length > 0) {
          updatedCount++;
          fieldDiffs.push(...rowDiffs);
          rowsToUpdate.push({ sku, updates: normalizedDoc });
          previewRows.push({
            row: r,
            sku,
            name: normalizedDoc.name || existing.name,
            category: normalizedDoc.category || existing.category,
            sellingPrice: normalizedDoc.sellingPrice ?? existing.sellingPrice,
            stockQuantity: normalizedDoc.stockQuantity ?? existing.stockQuantity,
            action: "Update",
            changedFieldsCount: rowDiffs.length,
            errors: [],
          });
        } else {
          unchangedCount++;
          previewRows.push({
            row: r,
            sku,
            name: existing.name,
            category: existing.category,
            sellingPrice: existing.sellingPrice,
            stockQuantity: existing.stockQuantity,
            action: "Unchanged",
            errors: [],
          });
        }
      }
    }

    const historyRecord = await ImportHistory.create({
      fileName,
      fileSize: req.file.size || 0,
      fileType: ext,
      admin: req.user._id,
      adminEmail: req.user.email,
      status: "previewed",
      summary: {
        totalRows,
        newCount,
        updatedCount,
        unchangedCount,
        invalidCount,
        ignoredPlaceholderRows,
        appliedCreated: 0,
        appliedUpdated: 0,
      },
      errors,
      previewPayload: {
        rowsToCreate,
        rowsToUpdate,
      },
    });

    res.json({
      previewId: historyRecord.id,
      fileName,
      summary: historyRecord.summary,
      previewRows,
      fieldDiffs,
      errors,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Confirm and apply a previewed Excel import safely
// @route   POST /api/admin/products/import
export const confirmExcelImport = async (req, res, next) => {
  try {
    const { previewId, skipInvalid = true } = req.body || {};
    if (!previewId || !mongoose.Types.ObjectId.isValid(previewId)) {
      return res.status(400).json({ message: "Valid previewId is required to apply import" });
    }

    const history = await ImportHistory.findById(previewId);
    if (!history) {
      return res.status(404).json({ message: "Import preview session not found" });
    }
    if (history.status !== "previewed") {
      return res.status(400).json({ message: `This import session is already "${history.status}"` });
    }
    if (history.errors.length > 0 && !skipInvalid) {
      return res.status(400).json({
        message: "Import contains validation errors and skipInvalid is disabled",
        errors: history.errors,
      });
    }

    const { rowsToCreate = [], rowsToUpdate = [] } = history.previewPayload || {};
    let appliedCreated = 0;
    let appliedUpdated = 0;
    const appliedSkus = [];
    let transactional = false;

    const applyBatch = async (session = null) => {
      const saveOpts = session ? { session } : undefined;

      for (const item of rowsToCreate) {
        const desiredSlug = slugify(item.slug || `${item.name}-${item.sku}`);
        const slugExists = await Product.findOne({ slug: desiredSlug }, null, saveOpts);
        const finalSlug = slugExists ? `${desiredSlug}-${Date.now().toString().slice(-4)}` : desiredSlug;

        const doc = new Product({
          ...item,
          id: item.id || item.sku.toLowerCase(),
          slug: finalSlug,
          createdBy: req.user?.email || "",
          updatedBy: req.user?.email || "",
        });
        await doc.save(saveOpts);
        appliedCreated++;
        appliedSkus.push(doc.sku);

        await recordAuditLog({
          product: doc,
          action: "excel_import",
          admin: req.user,
          changes: [{ field: "sku", oldValue: null, newValue: doc.sku }],
          source: "excel_import",
          importBatchId: history._id,
          note: `Created from Excel (${history.fileName})`,
        });
      }

      for (const entry of rowsToUpdate) {
        const product = await Product.findOne({ sku: entry.sku }, null, saveOpts);
        if (!product) continue;

        const before = product.toJSON();
        const updates = { ...entry.updates };
        const dimUpdates = updates.dimensions;
        const techUpdates = updates.technicalSpecs;
        const customSpecs = updates.customSpecifications;
        delete updates.dimensions;
        delete updates.technicalSpecs;
        delete updates.customSpecifications;
        delete updates.id;

        Object.assign(product, updates);
        if (dimUpdates) {
          product.dimensions = { ...(product.dimensions?.toObject?.() || product.dimensions || {}), ...dimUpdates };
        }
        if (techUpdates) {
          product.technicalSpecs = {
            ...(product.technicalSpecs?.toObject?.() || product.technicalSpecs || {}),
            ...techUpdates,
          };
        }
        if (Array.isArray(customSpecs) && customSpecs.length > 0) {
          const merged = [...(product.customSpecifications || [])];
          for (const spec of customSpecs) {
            const idx = merged.findIndex((m) => m.key.toLowerCase() === spec.key.toLowerCase());
            if (idx >= 0) merged[idx].value = spec.value;
            else merged.push(spec);
          }
          product.customSpecifications = merged;
        }
        product.updatedBy = req.user?.email || "";
        await product.save(saveOpts);
        appliedUpdated++;
        appliedSkus.push(product.sku);

        const after = product.toJSON();
        const diffs = [];
        for (const key of Object.keys(updates)) {
          if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
            diffs.push({ field: key, oldValue: before[key] ?? null, newValue: after[key] ?? null });
          }
        }
        await recordAuditLog({
          product,
          action: "excel_import",
          admin: req.user,
          changes: diffs,
          source: "excel_import",
          importBatchId: history._id,
          note: `Updated from Excel (${history.fileName})`,
        });
      }
    };

    // Attempt transaction for replica set / Atlas deployments, fall back cleanly on standalone local mongod
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await applyBatch(session);
      });
      transactional = true;
    } catch (txErr) {
      const msg = String(txErr?.message || "");
      const isStandaloneNoTx =
        txErr?.code === 20 ||
        msg.includes("Transaction numbers are only allowed on a replica set") ||
        msg.includes("does not support transactions");
      if (isStandaloneNoTx) {
        appliedCreated = 0;
        appliedUpdated = 0;
        appliedSkus.length = 0;
        await applyBatch(null);
      } else {
        history.status = "failed";
        await history.save();
        throw txErr;
      }
    } finally {
      await session.endSession();
    }

    history.status = "completed";
    history.summary.appliedCreated = appliedCreated;
    history.summary.appliedUpdated = appliedUpdated;
    history.appliedSkus = appliedSkus;
    history.previewPayload = null;
    history.completedAt = new Date();
    await history.save();

    res.json({
      message: `Import completed: ${appliedCreated} created, ${appliedUpdated} updated.`,
      transactional,
      history,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel a previewed Excel import
// @route   POST /api/admin/products/import/:id/cancel
export const cancelExcelImport = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid import preview ID" });
    }
    const history = await ImportHistory.findById(req.params.id);
    if (!history) return res.status(404).json({ message: "Import preview not found" });

    history.status = "cancelled";
    history.previewPayload = null;
    await history.save();
    res.json({ message: "Import preview cancelled", history });
  } catch (error) {
    next(error);
  }
};

// @desc    List past Excel import history batches
// @route   GET /api/admin/products/import/history
export const getImportHistory = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const [total, items] = await Promise.all([
      ImportHistory.countDocuments(),
      ImportHistory.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    res.json({
      history: items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Download validation error report for an import session
// @route   GET /api/admin/products/import/errors/:id
export const downloadImportErrorReport = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid import ID" });
    }
    const history = await ImportHistory.findById(req.params.id);
    if (!history) return res.status(404).json({ message: "Import record not found" });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Import Validation Errors");
    sheet.addRow(["Row Number", "SKU Code", "Field", "Error Message"]).font = { bold: true };
    sheet.getColumn(1).width = 14;
    sheet.getColumn(2).width = 22;
    sheet.getColumn(3).width = 26;
    sheet.getColumn(4).width = 60;

    for (const err of history.errors || []) {
      sheet.addRow([
        err.row,
        sanitizeExportCell(err.sku || ""),
        sanitizeExportCell(err.field || ""),
        sanitizeExportCell(err.message || ""),
      ]);
    }

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="import-errors-${history.id}.xlsx"`
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    next(error);
  }
};

// @desc    Export products to .xlsx or .csv (all, filtered, or selected IDs/SKUs)
// @route   GET /api/admin/products/export
export const exportProducts = async (req, res, next) => {
  try {
    const {
      format = "xlsx",
      ids = "",
      search = "",
      category = "",
      type = "",
      availability = "",
      status = "",
      popular = "",
      featured = "",
      includeArchived = "false",
    } = req.query;

    const filter = {};
    if (includeArchived !== "true") {
      filter.isArchived = { $ne: true };
    }

    if (ids && String(ids).trim()) {
      const idList = String(ids)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      filter.$or = [{ id: { $in: idList } }, { sku: { $in: idList.map((x) => x.toUpperCase()) } }];
    } else {
      if (search && String(search).trim()) {
        const rx = new RegExp(escapeRegex(String(search).trim()), "i");
        filter.$or = [{ name: rx }, { sku: rx }, { category: rx }, { brand: rx }];
      }
      if (category) filter.category = new RegExp(`^${escapeRegex(category)}$`, "i");
      if (type) filter.type = String(type).toLowerCase();
      if (availability) filter.availabilityStatus = availability;
      if (status) filter.status = status;
      if (popular === "true") filter.isPopular = true;
      if (featured === "true") filter.isFeatured = true;
    }

    const products = await Product.find(filter).sort({ websiteSortOrder: 1, name: 1 }).lean();
    const timestamp = new Date().toISOString().split("T")[0];

    if (String(format).toLowerCase() === "csv") {
      const escapeCsv = (val) => {
        const s = String(sanitizeExportCell(val));
        if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
        return s;
      };
      const lines = [EXCEL_COLUMNS.map((c) => escapeCsv(c.header)).join(",")];
      for (const p of products) {
        lines.push(EXCEL_COLUMNS.map((c) => escapeCsv(getProductExportValue(p, c.key))).join(","));
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="floor-first-products-${timestamp}.csv"`
      );
      return res.send(lines.join("\n"));
    }

    const workbook = await buildExportWorkbook(products);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="floor-first-products-${timestamp}.xlsx"`
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    next(error);
  }
};
