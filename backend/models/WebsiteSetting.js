import mongoose from "mongoose";

export const DEFAULT_CONTACT_INFORMATION = {
  whatsappCountryCode: "+91",
  whatsappNumber: "9876543210",
  defaultEnquiryMessage:
    "Hello! I am interested in your flooring products. Please share more details.",
};

const websiteSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "default",
      trim: true,
    },
    contactInformation: {
      whatsappCountryCode: {
        type: String,
        trim: true,
        default: DEFAULT_CONTACT_INFORMATION.whatsappCountryCode,
      },
      whatsappNumber: {
        type: String,
        trim: true,
        default: DEFAULT_CONTACT_INFORMATION.whatsappNumber,
      },
      defaultEnquiryMessage: {
        type: String,
        trim: true,
        default: DEFAULT_CONTACT_INFORMATION.defaultEnquiryMessage,
      },
    },
    updatedBy: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

const WebsiteSetting = mongoose.model("WebsiteSetting", websiteSettingSchema);
export default WebsiteSetting;
