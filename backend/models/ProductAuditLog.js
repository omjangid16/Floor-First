import mongoose from "mongoose";

const changeItemSchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    oldValue: { type: mongoose.Schema.Types.Mixed, default: null },
    newValue: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const productAuditLogSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
      index: true,
    },
    productId: {
      type: String,
      default: "",
      index: true,
    },
    sku: {
      type: String,
      default: "",
      index: true,
    },
    productName: {
      type: String,
      default: "",
    },
    action: {
      type: String,
      enum: [
        "create",
        "update",
        "archive",
        "restore",
        "delete",
        "quick_toggle",
        "bulk_update",
        "stock_update",
        "excel_import",
      ],
      required: true,
      index: true,
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    adminEmail: {
      type: String,
      default: "",
    },
    adminName: {
      type: String,
      default: "",
    },
    changes: {
      type: [changeItemSchema],
      default: [],
    },
    importBatchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ImportHistory",
      default: null,
    },
    source: {
      type: String,
      enum: ["dashboard", "excel_import", "bulk_action", "inventory", "api", "seed"],
      default: "dashboard",
    },
    note: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

productAuditLogSchema.index({ createdAt: -1 });

const ProductAuditLog = mongoose.model("ProductAuditLog", productAuditLogSchema);
export default ProductAuditLog;
