import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import ExcelJS from "exceljs";

// Point test suite to isolated test database before importing app
process.env.MONGO_URI = process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:27017/floor_first_test";
process.env.PORT = "0";
process.env.ADMIN_EMAIL = "testadmin@floorfirst.ae";
process.env.ADMIN_PASSWORD = "AdminSecret123!";
process.env.DEMO_USER_EMAIL = "testuser@floorfirst.ae";
process.env.DEMO_USER_PASSWORD = "UserSecret123!";

const { default: app, server } = await import("../index.js");
const { seedAllData } = await import("../utils/seedService.js");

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

const apiJson = async (path, { method = "GET", token = "", body = undefined } = {}) => {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
};

describe("Floor-First Dynamic Product Management System API", () => {
  let adminToken = "";
  let userToken = "";
  let createdProductId = "";
  let createdCategoryId = "";

  before(async () => {
    await waitForDb();
    await mongoose.connection.dropDatabase();
    const seedRes = await seedAllData();
    assert.equal(seedRes.productResult.seeded, 96);
    assert.equal(seedRes.categoryResult.parentCount, 9);
    assert.equal(seedRes.categoryResult.createdSubcategories, 39);

    const adminLogin = await apiJson("/auth/login", {
      method: "POST",
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(adminLogin.status, 200, JSON.stringify(adminLogin.data));
    assert.equal(adminLogin.data.user.role, "admin");
    adminToken = adminLogin.data.token;

    // Register a normal customer and confirm role escalation via payload is impossible
    const reg = await apiJson("/auth/register", {
      method: "POST",
      body: {
        email: "shopper_test@floorfirst.ae",
        password: "password123",
        fullName: "Normal Shopper",
        role: "admin",
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.role, "user");
    userToken = reg.data.token;
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it("enforces admin authorization on all admin endpoints", async () => {
    const unauth = await apiJson("/admin/products");
    assert.equal(unauth.status, 401);

    const nonAdmin = await apiJson("/admin/products", { token: userToken });
    assert.equal(nonAdmin.status, 403);

    const nonAdminCreate = await apiJson("/admin/products", {
      method: "POST",
      token: userToken,
      body: { sku: "UNAUTH-1", name: "Hack", category: "Porcelain Tiles", sellingPrice: 10 },
    });
    assert.equal(nonAdminCreate.status, 403);

    const adminOk = await apiJson("/admin/products/stats", { token: adminToken });
    assert.equal(adminOk.status, 200);
    assert.equal(adminOk.data.overview.totalProducts, 96);
  });

  it("validates product creation, duplicate SKUs, MRP constraints, and image URLs", async () => {
    const missing = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: { name: "No SKU Product" },
    });
    assert.equal(missing.status, 400);

    const badPrice = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        sku: "FF-TEST-PRICE",
        name: "Price Over MRP",
        category: "SPC Flooring",
        mrp: 100,
        sellingPrice: 150,
      },
    });
    assert.equal(badPrice.status, 400);

    const badImg = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        sku: "FF-TEST-IMG",
        name: "Bad Image Product",
        category: "SPC Flooring",
        sellingPrice: 90,
        thumbnail: "javascript:alert(1)",
      },
    });
    assert.equal(badImg.status, 400);

    const created = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        sku: "FF-SPC-TEST-01",
        name: "Nordic Oak Rigid SPC 6mm",
        category: "SPC Flooring",
        mrp: 120,
        sellingPrice: 90,
        pricingUnit: "sqm",
        currency: "AED",
        costPrice: 55,
        supplierName: "Secret Supplier LLC",
        internalNotes: "Admin confidential margin note",
        stockQuantity: 100,
        stockUnit: "sqm",
        lowStockThreshold: 20,
        isPopular: true,
        isFeatured: true,
        customSpecifications: [{ key: "Wear Layer", value: "0.55 mm", group: "Technical" }],
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.product.discountPercent, 25);
    assert.equal(created.data.product.sku, "FF-SPC-TEST-01");
    createdProductId = created.data.product.id;

    // Duplicate SKU rejection
    const dup = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        sku: "ff-spc-test-01",
        name: "Duplicate SKU Item",
        category: "SPC Flooring",
        sellingPrice: 95,
      },
    });
    assert.equal(dup.status, 409);

    // Website Sort Order uniqueness check & conflict identification
    const sortCheckTaken = await apiJson("/admin/products/sort-order/check?value=1", {
      token: adminToken,
    });
    assert.equal(sortCheckTaken.status, 200);
    assert.equal(sortCheckTaken.data.available, false);
    assert.ok(sortCheckTaken.data.conflict?.name);
    assert.ok(sortCheckTaken.data.conflict?.sku);
    assert.ok(sortCheckTaken.data.message.includes(sortCheckTaken.data.conflict.name));

    const dupSortCreate = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        sku: "FF-SORT-DUP-01",
        name: "Sort Order Conflict Product",
        category: "SPC Flooring",
        sellingPrice: 95,
        websiteSortOrder: 1,
      },
    });
    assert.equal(dupSortCreate.status, 409);
    assert.equal(dupSortCreate.data.conflict?.name, sortCheckTaken.data.conflict.name);
    assert.equal(dupSortCreate.data.errors?.[0]?.field, "websiteSortOrder");

    // Editing a product to keep its own sort order succeeds; changing to another product's fails
    const ownSortCheck = await apiJson(
      `/admin/products/sort-order/check?value=${created.data.product.websiteSortOrder}&excludeId=${createdProductId}`,
      { token: adminToken }
    );
    assert.equal(ownSortCheck.status, 200);
    assert.equal(ownSortCheck.data.available, true);

    const dupSortUpdate = await apiJson(`/admin/products/${createdProductId}`, {
      method: "PUT",
      token: adminToken,
      body: { websiteSortOrder: 1 },
    });
    assert.equal(dupSortUpdate.status, 409);
    assert.ok(dupSortUpdate.data.message.includes(sortCheckTaken.data.conflict.name));
  });

  it("keeps admin-only fields out of public APIs and respects visibility/pagination/filters", async () => {
    const pubList = await apiJson("/products?paginated=true&page=1&limit=10&search=FF-SPC-TEST-01");
    assert.equal(pubList.status, 200);
    assert.equal(pubList.data.products.length, 1);
    assert.equal(pubList.data.products[0].costPrice, undefined);
    assert.equal(pubList.data.products[0].supplierName, undefined);
    assert.equal(pubList.data.products[0].internalNotes, undefined);

    const bySlug = await apiJson(`/products/slug/${pubList.data.products[0].slug}`);
    assert.equal(bySlug.status, 200);
    assert.equal(bySlug.data.sku, "FF-SPC-TEST-01");

    // Hide product -> public must not see it
    const hideRes = await apiJson(`/admin/products/${createdProductId}/visibility`, {
      method: "PATCH",
      token: adminToken,
      body: { isVisible: false },
    });
    assert.equal(hideRes.status, 200);

    const hiddenFetch = await apiJson(`/products/${createdProductId}`);
    assert.equal(hiddenFetch.status, 404);

    // Restore visibility
    await apiJson(`/admin/products/${createdProductId}/visibility`, {
      method: "PATCH",
      token: adminToken,
      body: { isVisible: true },
    });
  });

  it("supports quick toggles, bulk updates, category CRUD, and safe archival", async () => {
    const popRes = await apiJson(`/admin/products/${createdProductId}/popular`, {
      method: "PATCH",
      token: adminToken,
      body: { isPopular: false },
    });
    assert.equal(popRes.status, 200);
    assert.equal(popRes.data.product.isPopular, false);

    const bulkRes = await apiJson("/admin/products/bulk", {
      method: "POST",
      token: adminToken,
      body: { productIds: [createdProductId, "tile-001"], action: "mark_featured" },
    });
    assert.equal(bulkRes.status, 200);
    assert.equal(bulkRes.data.updatedCount, 2);

    // Categories CRUD & safe deletion check
    const catCreate = await apiJson("/admin/categories", {
      method: "POST",
      token: adminToken,
      body: { name: "Acoustic Cork Flooring", categoryGroup: "Wood & Laminate", startingPrice: 115 },
    });
    assert.equal(catCreate.status, 201);
    createdCategoryId = catCreate.data.category.id;

    const catArchive = await apiJson(`/admin/categories/${createdCategoryId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(catArchive.status, 200);
  });

  it("generates Excel template, previews diffs safely, imports valid SKUs, and exports spreadsheets", async () => {
    // 1. Download template
    const tplRes = await fetch(`${BASE_URL}/admin/products/import/template`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(tplRes.status, 200);
    const tplBuffer = Buffer.from(await tplRes.arrayBuffer());
    const tplWb = new ExcelJS.Workbook();
    await tplWb.xlsx.load(tplBuffer);
    assert.ok(tplWb.getWorksheet("Flooring Product Master"));

    // 2. Build test import workbook with: 1 new SKU, 1 existing SKU update, 1 duplicate SKU error, 1 invalid price error
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Flooring Product Master");
    ws.addRow([
      "SKU Code",
      "Product Name",
      "Product Type",
      "Base Material / Composition",
      "Compatible Laying Patterns",
      "MRP",
      "Selling Price",
      "Selling Price Unit",
      "Stock Quantity",
      "Popular?",
      "Product Status",
      "Visible on Website?",
    ]);
    ws.addRow(["FF-EXCEL-NEW-01", "Excel Imported Herringbone", "Parquet Flooring", "Porcelain", "Brick / Staggered", 250, 199, "sqft", 80, "Yes", "Active", "Yes"]);
    ws.addRow(["FF-SPC-TEST-01", "Nordic Oak Rigid SPC 6mm", "SPC Flooring", "PVC vinyl", "Herringbone", 120, 85, "sqm", 95, "Yes", "Active", "Yes"]);
    ws.addRow(["FF-EXCEL-NEW-01", "Duplicate Row", "Parquet Flooring", "Natural hardwood", "Straight", 200, 180, "sqft", 10, "No", "Active", "Yes"]);
    ws.addRow(["FF-BAD-PRICE", "Negative Price Row", "SPC Flooring", "PVC vinyl", "Straight", 100, -15, "sqft", 10, "No", "Active", "Yes"]);

    const importBuf = await wb.xlsx.writeBuffer();
    const form = new FormData();
    form.append(
      "file",
      new Blob([importBuf], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "test-import.xlsx"
    );

    const previewRes = await fetch(`${BASE_URL}/admin/products/import/preview`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    });
    const preview = await previewRes.json();
    assert.equal(previewRes.status, 200);
    assert.equal(preview.summary.newCount, 1);
    assert.equal(preview.summary.updatedCount, 1);
    assert.equal(preview.summary.invalidCount, 2);
    assert.ok(preview.fieldDiffs.some((d) => d.sku === "FF-SPC-TEST-01" && d.field === "Selling Price"));

    // Preview must NOT write new product to DB yet
    const notYet = await apiJson("/products/ff-excel-new-01");
    assert.equal(notYet.status, 404);

    // 3. Error report download
    const errReportRes = await fetch(`${BASE_URL}/admin/products/import/errors/${preview.previewId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(errReportRes.status, 200);

    // 4. Confirm import
    const confirm = await apiJson("/admin/products/import", {
      method: "POST",
      token: adminToken,
      body: { previewId: preview.previewId, skipInvalid: true },
    });
    assert.equal(confirm.status, 200);
    assert.equal(confirm.data.history.summary.appliedCreated, 1);
    assert.equal(confirm.data.history.summary.appliedUpdated, 1);

    // Verify new product exists and existing product updated without deleting other 96 products
    const importedProd = await apiJson("/products/ff-excel-new-01");
    assert.equal(importedProd.status, 200);
    assert.equal(importedProd.data.sellingPrice, 199);
    assert.equal(importedProd.data.material, "porcelain");
    assert.equal(importedProd.data.pattern, "Staggered / Running Bond");

    const statsAfter = await apiJson("/admin/products/stats", { token: adminToken });
    assert.equal(statsAfter.data.overview.totalProducts, 98);

    // 5. Export CSV & XLSX
    const expCsv = await fetch(`${BASE_URL}/admin/products/export?format=csv`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(expCsv.status, 200);
    const csvBody = await expCsv.text();
    assert.ok(csvBody.includes("FF-EXCEL-NEW-01"));
    assert.ok(!csvBody.includes("shopper_test@floorfirst.ae"));
  });

  it("revalidates prices and stock at checkout and preserves order price snapshots", async () => {
    // Attempt order with tampered unit_price (1 instead of 85)
    const orderRes = await apiJson("/orders", {
      method: "POST",
      token: userToken,
      body: {
        items: [
          {
            product_id: createdProductId,
            product_name: "Tampered Name",
            area: 10,
            quantity: 1,
            unit_price: 1, // tampered!
            installation: false,
          },
        ],
        subtotal: 10,
        total: 10,
        shippingAddress: { recipient_name: "Normal Shopper", phone: "+9715000000", line1: "Dubai", city: "Dubai" },
      },
    });
    assert.equal(orderRes.status, 201);
    // Server must compute authoritative price (85 * 10 = 850), ignoring tampered 10!
    assert.equal(orderRes.data.total, 850);
    assert.equal(orderRes.data.order_items[0].unit_price, 85);
    assert.equal(orderRes.data.order_items[0].sku, "FF-SPC-TEST-01");

    // Stock should have decremented atomically from 95 -> 85
    const afterOrderProd = await apiJson(`/admin/products/${createdProductId}`, { token: adminToken });
    assert.equal(afterOrderProd.data.product.stockQuantity, 85);

    // Update product price to 110 in Admin -> historical order total MUST remain 850!
    await apiJson(`/admin/products/${createdProductId}`, {
      method: "PUT",
      token: adminToken,
      body: { sellingPrice: 110 },
    });
    const myOrders = await apiJson("/orders", { token: userToken });
    assert.equal(myOrders.status, 200);
    assert.equal(myOrders.data[0].order_items[0].unit_price, 85);
    assert.equal(myOrders.data[0].total, 850);

    // Permanent delete blocked for product referenced in historical order
    const permDel = await apiJson(`/admin/products/${createdProductId}?permanent=true`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(permDel.status, 409);

    // Mark product Out of Stock -> checkout must reject new orders
    await apiJson(`/admin/products/${createdProductId}/availability`, {
      method: "PATCH",
      token: adminToken,
      body: { availabilityStatus: "Out of Stock" },
    });
    const blockedOrder = await apiJson("/orders", {
      method: "POST",
      token: userToken,
      body: {
        items: [{ product_id: createdProductId, area: 5, quantity: 1 }],
        shippingAddress: { recipient_name: "Normal Shopper", phone: "+9715000000", line1: "Dubai", city: "Dubai" },
      },
    });
    assert.equal(blockedOrder.status, 400);
  });

  it("auto-calculates coveragePerBox from length × width × piecesPerBox in mm and imports (mm) columns", async () => {
    // 1. Update via admin API with dimensions & wearLayerThickness in mm
    const dimCreate = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        sku: "FF-DIM-AUTO-01",
        name: "Auto Coverage SPC Plank",
        category: "SPC Flooring",
        mrp: 110,
        sellingPrice: 89,
        pricingUnit: "sqm",
        stockQuantity: 100,
        dimensions: {
          length: "1220",
          width: "180",
          thickness: "5",
          piecesPerBox: "10",
          coverageUnit: "sqm",
        },
        technicalSpecs: {
          wearLayerThickness: "0.5 mm",
        },
      },
    });
    assert.equal(dimCreate.status, 201);
    assert.equal(dimCreate.data.product.dimensions.dimensionUnit, "mm");
    assert.equal(dimCreate.data.product.dimensions.coveragePerBox, "2.196");
    assert.equal(dimCreate.data.product.technicalSpecs.wearLayerThickness, "0.5");

    // 2. Partial PUT updating only piecesPerBox must preserve length/width & recalculate coveragePerBox
    const dimUpdate = await apiJson(`/admin/products/${dimCreate.data.product.id}`, {
      method: "PUT",
      token: adminToken,
      body: {
        dimensions: {
          piecesPerBox: "12",
        },
      },
    });
    assert.equal(dimUpdate.status, 200);
    assert.equal(dimUpdate.data.product.dimensions.length, "1220");
    assert.equal(dimUpdate.data.product.dimensions.coveragePerBox, "2.6352");

    // 3. Excel preview & commit with (mm) column headers and no Coverage column auto-computes 600×600×4 = 1.44 sqm
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Flooring Product Master");
    ws.addRow([
      "SKU Code",
      "Product Name",
      "Product Type",
      "Selling Price",
      "Length (mm)",
      "Width (mm)",
      "Thickness / Height (mm)",
      "Number of Tiles per Box",
      "Wear Layer Thickness (mm)",
      "Product Status",
      "Visible on Website?",
    ]);
    ws.addRow(["FF-DIM-XLSX-01", "Porcelain Square Tile", "Porcelain Tiles", 120, 600, 600, 9, 4, "0.4 mm", "Active", "Yes"]);
    const buf = await wb.xlsx.writeBuffer();
    const form = new FormData();
    form.append(
      "file",
      new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      "dimensions-mm.xlsx"
    );

    const previewRes = await fetch(`${BASE_URL}/admin/products/import/preview`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    });
    const preview = await previewRes.json();
    assert.equal(previewRes.status, 200);
    assert.equal(preview.summary.newCount, 1);

    const confirmRes = await apiJson("/admin/products/import", {
      method: "POST",
      token: adminToken,
      body: { previewId: preview.previewId, skipInvalid: true },
    });
    assert.equal(confirmRes.status, 200);

    const fetched = await apiJson("/products/ff-dim-xlsx-01");
    assert.equal(fetched.status, 200);
    assert.equal(fetched.data.dimensions.dimensionUnit, "mm");
    assert.equal(fetched.data.dimensions.coveragePerBox, "1.44");
    assert.equal(fetched.data.technicalSpecs.wearLayerThickness, "0.4");
  });

  it("supports cloning an existing product into a fresh unpublished Draft while resetting unique, stock, and rating data", async () => {
    // 1. Seeded source product has active visibility and rating/stock
    const srcRes = await apiJson("/admin/products/tile-001", { token: adminToken });
    assert.equal(srcRes.status, 200);
    const src = srcRes.data.product;
    const beforeUpdatedAt = src.updatedAt;

    // 2. Cloning from nonexistent source returns 404
    const missingSrc = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        clonedFromId: "nonexistent-source-999",
        name: "Bad Clone",
        category: src.category,
        sellingPrice: 100,
      },
    });
    assert.equal(missingSrc.status, 404);

    // 3. Submit clone payload (including tampered client id, createdAt, rating, reviews to verify server hardening)
    const cloneRes = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        clonedFromId: src.id,
        id: "tampered-should-be-ignored",
        _id: "507f1f77bcf86cd799439011",
        createdAt: "2020-01-01T00:00:00.000Z",
        rating: 5,
        reviews: 42,
        name: `${src.name} (Clone Edition)`,
        sku: "FF-CLONE-TEST-01",
        category: src.category,
        material: src.material,
        finish: src.finish,
        description: src.description,
        mrp: src.mrp,
        sellingPrice: src.sellingPrice,
        pricingUnit: src.pricingUnit,
        dimensions: src.dimensions,
        images: src.images,
        seoTitle: "Cloned SEO Title",
        seoDescription: "Cloned SEO Desc",
        seoKeywords: ["terrazzo", "clone"],
        status: "Draft",
        isVisible: false,
        isPopular: false,
        isFeatured: false,
        stockQuantity: 0,
        availabilityStatus: "Out of Stock",
      },
    });
    assert.equal(cloneRes.status, 201);
    const cloned = cloneRes.data.product;

    assert.notEqual(cloned._mongoId, src._mongoId);
    assert.notEqual(cloned.id, src.id);
    assert.equal(cloned.id, "ff-clone-test-01");
    assert.equal(cloned.sku, "FF-CLONE-TEST-01");
    assert.notEqual(cloned.slug, src.slug);
    assert.equal(cloned.clonedFrom, src._mongoId);
    assert.equal(cloned.status, "Draft");
    assert.equal(cloned.isVisible, false);
    assert.equal(cloned.stockQuantity, 0);
    assert.equal(cloned.availabilityStatus, "Out of Stock");
    assert.equal(cloned.rating, 0);
    assert.equal(cloned.reviews, 0);
    assert.notEqual(cloned.createdAt, "2020-01-01T00:00:00.000Z");

    // 4. Draft cloned product must NOT appear on public storefront
    const pubClone = await apiJson(`/products/${cloned.id}`);
    assert.equal(pubClone.status, 404);

    // 5. Duplicate SKU check blocks identical resubmission
    const dupClone = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        clonedFromId: src.id,
        name: "Duplicate Clone Attempt",
        sku: "FF-CLONE-TEST-01",
        category: src.category,
        sellingPrice: src.sellingPrice,
      },
    });
    assert.equal(dupClone.status, 409);

    // 6. Auto-generates unique SKU cleanly when omitted on clone API request
    const autoSkuClone = await apiJson("/admin/products", {
      method: "POST",
      token: adminToken,
      body: {
        clonedFromId: src.id,
        name: "Auto SKU Cloned Tile",
        category: src.category,
        sellingPrice: src.sellingPrice,
      },
    });
    assert.equal(autoSkuClone.status, 201);
    assert.ok(autoSkuClone.data.product.sku.startsWith(`${src.sku}-COPY-`));
    assert.equal(autoSkuClone.data.product.status, "Draft");
    assert.equal(autoSkuClone.data.product.stockQuantity, 0);

    // 7. Original source product remains completely unchanged
    const afterSrcRes = await apiJson("/admin/products/tile-001", { token: adminToken });
    assert.equal(afterSrcRes.status, 200);
    assert.equal(afterSrcRes.data.product.sku, src.sku);
    assert.equal(afterSrcRes.data.product.stockQuantity, src.stockQuantity);
    assert.equal(afterSrcRes.data.product.status, src.status);
    assert.equal(afterSrcRes.data.product.updatedAt, beforeUpdatedAt);
  });

  it("supports drag-and-drop website sort order listing & bulk reordering in real time", async () => {
    const listRes = await apiJson("/admin/products/sort-order", { token: adminToken });
    assert.equal(listRes.status, 200);
    assert.ok(Array.isArray(listRes.data.products));
    assert.ok(listRes.data.products.length >= 2);

    const originalIds = listRes.data.products.map((p) => p.id);
    const reorderedIds = [...originalIds].reverse();

    const invalidEmpty = await apiJson("/admin/products/sort-order", {
      method: "PATCH",
      token: adminToken,
      body: { orderedIds: [] },
    });
    assert.equal(invalidEmpty.status, 400);

    const reorderRes = await apiJson("/admin/products/sort-order", {
      method: "PATCH",
      token: adminToken,
      body: { orderedIds: reorderedIds },
    });
    assert.equal(reorderRes.status, 200);
    assert.equal(reorderRes.data.products[0].id, reorderedIds[0]);
    assert.equal(reorderRes.data.products[0].websiteSortOrder, 1);
    assert.equal(reorderRes.data.products[1].websiteSortOrder, 2);

    // Public catalog sorted by sortOrder reflects the new sequence immediately
    const pubSorted = await apiJson("/products?sort=sortOrder&limit=500");
    assert.equal(pubSorted.status, 200);
    const publicIds = (pubSorted.data.products || []).map((p) => p.id);
    const firstIdx = publicIds.indexOf(reorderedIds[0]);
    const lastIdx = publicIds.indexOf(reorderedIds[reorderedIds.length - 1]);
    if (firstIdx !== -1 && lastIdx !== -1) {
      assert.ok(firstIdx < lastIdx);
    }

    // Restore original order cleanly
    const restoreRes = await apiJson("/admin/products/sort-order", {
      method: "PATCH",
      token: adminToken,
      body: { orderedIds: originalIds },
    });
    assert.equal(restoreRes.status, 200);
  });

  it("manages Website Settings Contact Information in MongoDB and exposes safe public WhatsApp settings", async () => {
    // Unauthenticated & non-admin blocked from admin website settings
    const unauthGet = await apiJson("/admin/website-settings");
    assert.equal(unauthGet.status, 401);

    const userPut = await apiJson("/admin/website-settings/contact", {
      method: "PUT",
      token: userToken,
      body: {
        whatsappCountryCode: "+91",
        whatsappNumber: "9216782857",
        defaultEnquiryMessage: "Hello",
      },
    });
    assert.equal(userPut.status, 403);

    // Public endpoint returns default settings safely without admin metadata
    const defaultPub = await apiJson("/website-settings");
    assert.equal(defaultPub.status, 200);
    assert.equal(defaultPub.data.contactInformation?.whatsappCountryCode, "+91");
    assert.equal(defaultPub.data.contactInformation?.whatsappNumber, "9876543210");
    assert.equal(defaultPub.data.updatedBy, undefined);

    // Reject invalid inputs (non-numeric phone & empty message)
    const invalidNumberRes = await apiJson("/admin/website-settings/contact", {
      method: "PUT",
      token: adminToken,
      body: {
        whatsappCountryCode: "+91",
        whatsappNumber: "92abc",
        defaultEnquiryMessage: "Hi there",
      },
    });
    assert.equal(invalidNumberRes.status, 400);
    assert.equal(invalidNumberRes.data.errors?.[0]?.field, "whatsappNumber");

    const emptyMsgRes = await apiJson("/admin/website-settings/contact", {
      method: "PUT",
      token: adminToken,
      body: {
        whatsappCountryCode: "+91",
        whatsappNumber: "9216782857",
        defaultEnquiryMessage: "   ",
      },
    });
    assert.equal(emptyMsgRes.status, 400);
    assert.equal(emptyMsgRes.data.errors?.[0]?.field, "defaultEnquiryMessage");

    // Valid update persists and is returned to both admin and public endpoints
    const updateRes = await apiJson("/admin/website-settings/contact", {
      method: "PUT",
      token: adminToken,
      body: {
        whatsappCountryCode: "+91",
        whatsappNumber: "9216782857",
        defaultEnquiryMessage: "Hello! Need a flooring quote.",
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.contactInformation.whatsappNumber, "9216782857");
    assert.equal(
      updateRes.data.contactInformation.whatsappUrl,
      "https://wa.me/919216782857?text=Hello!%20Need%20a%20flooring%20quote."
    );

    const adminGet = await apiJson("/admin/website-settings", { token: adminToken });
    assert.equal(adminGet.status, 200);
    assert.equal(adminGet.data.contactInformation.whatsappNumber, "9216782857");
    assert.equal(adminGet.data.updatedBy, process.env.ADMIN_EMAIL);

    const pubGet = await apiJson("/website-settings");
    assert.equal(pubGet.status, 200);
    assert.equal(pubGet.data.contactInformation.whatsappCountryCode, "+91");
    assert.equal(pubGet.data.contactInformation.whatsappNumber, "9216782857");
    assert.equal(
      pubGet.data.contactInformation.defaultEnquiryMessage,
      "Hello! Need a flooring quote."
    );
    assert.equal(pubGet.data.updatedBy, undefined);
  });
});
