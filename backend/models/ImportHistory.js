import mongoose from "mongoose";

const importErrorSchema = new mongoose.Schema(
  {
    row: { type: Number, required: true },
    sku: { type: String, default: "" },
    field: { type: String, default: "" },
    message: { type: String, required: true },
  },
  { _id: false }
);

const importHistorySchema = new mongoose.Schema(
  {
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    fileType: {
      type: String,
      default: "xlsx",
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    adminEmail: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["previewed", "completed", "failed", "cancelled"],
      default: "previewed",
      index: true,
    },
    summary: {
      totalRows: { type: Number, default: 0 },
      newCount: { type: Number, default: 0 },
      updatedCount: { type: Number, default: 0 },
      unchangedCount: { type: Number, default: 0 },
      invalidCount: { type: Number, default: 0 },
      ignoredPlaceholderRows: { type: Number, default: 0 },
      appliedCreated: { type: Number, default: 0 },
      appliedUpdated: { type: Number, default: 0 },
    },
    errors: {
      type: [importErrorSchema],
      default: [],
    },
    appliedSkus: {
      type: [String],
      default: [],
    },
    previewPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    suppressReservedKeysWarning: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.previewPayload;
        return ret;
      },
    },
  }
);

importHistorySchema.index({ createdAt: -1 });

const ImportHistory = mongoose.model("ImportHistory", importHistorySchema);
export default ImportHistory;
