import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Category name is required"],
      trim: true,
    },
    slug: {
      type: String,
      required: [true, "Category slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    legacyId: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },
    parentCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
      index: true,
    },
    categoryGroup: {
      type: String,
      trim: true,
      default: "",
    },
    level: {
      type: Number,
      default: 0, // 0 = top-level flooring group, 1 = flooring type / subcategory
    },
    description: {
      type: String,
      default: "",
    },
    benefitText: {
      type: String,
      default: "",
    },
    badge: {
      type: String,
      default: "",
    },
    image: {
      type: String,
      default: "",
    },
    bestFor: {
      type: [String],
      default: [],
    },
    startingPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    defaultSpecFields: {
      type: [String],
      default: [],
    },
    isVisible: {
      type: Boolean,
      default: true,
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    seoTitle: {
      type: String,
      default: "",
    },
    seoDescription: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret._id.toString();
        if (ret.parentCategory && typeof ret.parentCategory === "object" && ret.parentCategory._id) {
          ret.parentCategory = {
            id: ret.parentCategory._id.toString(),
            name: ret.parentCategory.name,
            slug: ret.parentCategory.slug,
            legacyId: ret.parentCategory.legacyId,
          };
        } else if (ret.parentCategory) {
          ret.parentCategory = ret.parentCategory.toString();
        }
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

categorySchema.index({ name: 1 });
categorySchema.index({ parentCategory: 1, sortOrder: 1 });
categorySchema.index({ isVisible: 1, isArchived: 1, sortOrder: 1 });

const Category = mongoose.model("Category", categorySchema);
export default Category;
