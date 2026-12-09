# Floor-First Dynamic Product Management System

Complete reference for the database-backed Product Management System, Admin Dashboard, Excel Master Import/Export engine, and Checkout Validation.

---

## 1. Database Structure (MongoDB / Mongoose)

All product, category, import, and audit collections live inside the existing MongoDB database configured by `MONGO_URI`.

| Collection | Model File | Purpose |
|---|---|---|
| `products` | `backend/models/Product.js` | Central source of truth for all flooring products, pricing, inventory, specifications, variants, and media |
| `categories` | `backend/models/Category.js` | Hierarchical category groups (`level: 0`) and flooring types (`level: 1`, 39 master types) |
| `importhistories` | `backend/models/ImportHistory.js` | Tracks Excel/CSV import preview batches, validation errors, and applied SKU counts |
| `productauditlogs` | `backend/models/ProductAuditLog.js` | Tracks field-level edits, admin user, action type, source, and timestamp |
| `orders` | `backend/models/Order.js` | Preserves immutable SKU, product name, pricing unit, and price snapshots on `order_items` |

### Product Schema Highlights
- **Identity & Taxonomy**: `id` (legacy/route ID), `sku` (unique uppercase), `parentSku`, `slug` (unique lowercase), `name`, `websiteDisplayName`, `shortDescription`, `description`, `type`, `category`, `subCategory`, `categoryGroup`, `websiteCategory`, `categoryRef`, `brand`, `manufacturer`, `collectionName`, `countryOfOrigin`, `barcode`, `tags`, `space`, `useCases`, `shade`, `shadeName`, `shadeCode`, `colourFamily`, `colourDescription`.
- **Pricing**: `mrp`, `sellingPrice`, `discountPercent` (auto-calculated), `pricingUnit` (`sqft`, `sqm`, `box`, `tile`, `plank`, `piece`, `slab`, `board`, `pack`, `roll`, `kg`, `litre`, `kit`, `bag`, `set`), `pricePerSqft` (synchronized for backward compatibility), `currency` (`AED`, `USD`, `EUR`, `GBP`, `INR`, `SAR`, `OMR`, `QAR`, `BHD`, `KWD`), `costPrice` & `costPriceUnit` (admin-only), `installationPrice`, `installationPriceUnit`, `removalPrice`, `wastageDefaultPercent`, `wastageSpecialPercent`, `minOrderQty`, `minOrderUnit`, `vatTreatment`, `priceIncludesVat`, `priceValidUntil`, `allowPriceAboveMrp`.
- **Flags & Status**: `status` (`Draft`, `Active`, `Inactive`, `Discontinued`), `isActive`, `isVisible`, `isArchived`, `isPopular`, `isFeatured`, `isNewArrival`, `isOnSale`, `badge`, `websiteSortOrder`.
- **Inventory & Supply**: `stockQuantity`, `stockUnit`, `lowStockThreshold`, `availabilityStatus` (`In Stock`, `Low Stock`, `Out of Stock`, `Made to Order`, `Pre-Order`, `Discontinued`, `On Request`), `inStock`, `madeToOrder`, `procurementLeadTimeDays`, `supplierName`/`supplierCode`/`supplierProductRef` (admin-only), `sampleAvailable`, `sampleSku`, `sampleStockQuantity`.
- **Dimensions & Specifications**: Structured `dimensions` subdocument, `technicalSpecs` subdocument (20 technical fields), common fields (`material`, `finish`, `pattern`, `warranty`, `waterResistance`, `indoorOutdoorUse`, `compatibleLayingPatterns`, `durabilityScore`, `maintenanceScore`, `trafficSuitability`, `installationOption`), plus flexible `customSpecifications` array (`{ key, value, group }`) and `specs` map.
- **Variants**: `variants` array with per-variant `sku`, `name`, `shadeName`, `size`, `thickness`, `finish`, `packSize`, `mrp`, `sellingPrice`, `stockQuantity`, `availabilityStatus`, and `attributes`.
- **Media & SEO**: `thumbnail`, `image`, `images` (`[{ url, alt, isPrimary, sortOrder, kind }]`), `gallery`, `swatchImageUrl`, `installationImageUrl`, `datasheetUrl`, `installationGuideUrl`, `seoTitle`, `seoDescription`, `internalNotes` (admin-only).

---

## 2. REST API Endpoints

### Public Storefront Endpoints
- `GET /api/products` — Public active & visible products with filtering (`type`, `category`, `sub`, `space`, `shade`, `traffic`, `budget`, `popular`, `featured`, `onSale`, `newArrival`, `inStock`, `search`, `sort`, optional `paginated=true&page=&limit=`). Strips admin-only fields.
- `GET /api/products/popular` — Popular visible active products.
- `GET /api/products/featured` — Featured visible active products.
- `GET /api/products/category/:slug` — Products belonging to a category or parent group.
- `GET /api/products/slug/:slug` — Single product by slug (returns 404 for hidden/draft/inactive/archived; marks `isDiscontinued: true` if discontinued & visible).
- `GET /api/products/:id` — Single product by `id`, `sku`, `slug`, or Mongo `_id`.
- `POST /api/products/lookup` — Batch product lookup for cart & wishlist validation.
- `GET /api/categories` — Visible category tree & subcategories with live product counts.
- `GET /api/categories/:slug` — Single visible category with subcategories.

### Protected Admin Endpoints (`Authorization: Bearer <admin-jwt>`, requires `user.role === "admin"`)
- `GET /api/admin/products/stats` — Real MongoDB dashboard counts, category breakdown, stock breakdown, and recently updated products.
- `GET /api/admin/products` — Server-side paginated catalog table with search, filters, and sorting.
- `GET /api/admin/products/:id` — Full admin product record.
- `POST /api/admin/products` — Create product with validation & unique SKU enforcement.
- `PUT / PATCH /api/admin/products/:id` — Update product & log field diffs.
- `DELETE /api/admin/products/:id` — Safely archives product (`?permanent=true` only allowed if not referenced in any customer order).
- `PATCH /api/admin/products/:id/restore` — Restore archived product.
- `PATCH /api/admin/products/:id/popular` — Quick toggle Popular.
- `PATCH /api/admin/products/:id/featured` — Quick toggle Featured.
- `PATCH /api/admin/products/:id/availability` — Quick update Availability.
- `PATCH /api/admin/products/:id/visibility` — Quick toggle Website Visibility.
- `PATCH /api/admin/products/:id/stock` — Update stock quantity, stock unit, threshold, and availability.
- `POST /api/admin/products/bulk` — Bulk actions (`mark_popular`, `unmark_popular`, `mark_featured`, `unmark_featured`, `enable_availability`, `disable_availability`, `show_visible`, `hide_visible`, `archive`, `restore`, `update_status`).
- `GET /api/admin/products/audit-logs` & `GET /api/admin/products/:id/audit-logs` — Audit history.
- `GET /api/admin/products/import/template` — Download `FloorFirst_Product_Master_Template.xlsx`.
- `POST /api/admin/products/import/preview` — Upload `.xlsx` or `.csv` (max 10 MB), validate, and return diff preview without mutating DB.
- `POST /api/admin/products/import` — Confirm and apply a previewed import (`previewId`).
- `POST /api/admin/products/import/:id/cancel` — Cancel an unapplied import preview.
- `GET /api/admin/products/import/history` — Paginated import logs.
- `GET /api/admin/products/import/errors/:id` — Download `.xlsx` error report.
- `GET /api/admin/products/export` — Export all, filtered, or selected SKUs (`?format=xlsx|csv`).
- `GET /api/admin/categories`, `POST /api/admin/categories`, `PUT/PATCH /api/admin/categories/:id`, `PATCH /api/admin/categories/:id/visibility`, `DELETE /api/admin/categories/:id` — Category management.
- `POST /api/admin/upload` — Upload product images (`jpg`, `png`, `webp`, `avif`, max 5 MB). Uses Cloudinary when configured, otherwise saves under `/uploads`.

---

## 3. Admin Access & Provisioning

- Role-based authorization uses `User.role` (`"user"` | `"admin"`) verified server-side on every `/api/admin/*` request by `protect` and `requireAdmin` in `backend/middleware/auth.js`.
- Public registration (`POST /api/auth/register`) always creates `"user"` accounts and ignores any client-supplied role.
- Admin dashboard URL: `/admin` (linked from the user profile menu only when logged in as an admin).

### Provisioning an Admin Account
1. **Via Seed Script**: Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`, then run:
   ```sh
   npm run seed
   ```
2. **Via CLI Script**:
   ```sh
   node backend/scripts/createAdmin.js admin@floorfirst.ae "StrongPassword123!" "Store Admin"
   ```
Do **not** expose default admin credentials in frontend code or production environments.

---

## 4. Excel Template, Import & Export Behavior

- **Template Format**: `GET /api/admin/products/import/template` generates a 4-sheet `.xlsx` workbook matching `FLOORFIRST | FLOORING PRODUCT MASTER TEMPLATE` (`Instructions`, `Flooring Product Master`, `Field Guide`, `Dropdown Lists`) with data-validation dropdowns and the 39 preloaded flooring types.
- **Primary Matching Key**: `SKU Code` (case-insensitive uppercase normalized). Existing SKUs are updated; new SKUs are created; untouched Draft template placeholder rows are ignored safely.
- **Import Safety**:
  - Two-step workflow (**Preview → Confirm/Cancel**) prevents accidental overwrites.
  - Products absent from the uploaded spreadsheet are **never** automatically deleted.
  - Validates required columns, duplicate SKUs in file, numeric prices/stock, `sellingPrice <= mrp`, enums, booleans, category names, and image URLs.
  - Uses Mongoose multi-document transactions on MongoDB replica sets / MongoDB Atlas; on standalone local MongoDB instances without replica sets, falls back cleanly to sequential validated writes.
- **Export**: Produces `.xlsx` or `.csv` using the exact `Flooring Product Master` headers (compatible with re-import), sanitizes cells against spreadsheet formula injection, and never exports customer data.

---

## 5. Environment Variables & Deployment Notes

- **Required**: `MONGO_URI`, `JWT_SECRET`, `PORT`, `CLIENT_ORIGIN`.
- **Optional Media Storage**: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`.
  - When Cloudinary variables are unset, `POST /api/admin/upload` saves images to `backend/uploads/` and returns `/uploads/<filename>`. For ephemeral container deployments (AWS App Runner / ECS Fargate), configure Cloudinary or use external HTTPS image URLs so uploaded images persist across container restarts.

---

## 6. Known Limitations

1. **Order Stock Deduction Units**: `POST /api/orders` decrements `stockQuantity` by `area` (or `quantity` when `area === 0`). If a product's `pricingUnit` differs from its `stockUnit` (for example priced per `sqft` while stocked per `box`), admin should keep `stockUnit` aligned with `pricingUnit` or manage box conversions externally.
2. **Order Cancellation Restock**: Customer order status updates / cancellation restocking are not yet wired into an order management admin module.
3. **Standalone MongoDB Transactions**: Local standalone `mongod` instances do not support multi-document transactions; transactional Excel import atomicity applies when running on a MongoDB replica set or MongoDB Atlas.
4. **Legacy `backend/test-api.js`**: Steps 10–11 in `backend/test-api.js` submit a synthetic `product_id: "tile-1"` that is absent from `backend/data/products.js` (which uses `"tile-001"`). Because checkout now validates every item against MongoDB, `POST /api/orders` rejects `"tile-1"` with HTTP 400. Use `npm run test:pms` for full end-to-end checkout and PMS verification.
