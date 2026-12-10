import WebsiteSetting, { DEFAULT_CONTACT_INFORMATION } from "../models/WebsiteSetting.js";

const COUNTRY_CODE_REGEX = /^\+\d{1,4}$/;
const WHATSAPP_NUMBER_REGEX = /^\d{7,15}$/;
const MAX_MESSAGE_LENGTH = 1000;

export const normalizeCountryCode = (value) => {
  const cleaned = String(value ?? "").trim().replace(/\s+/g, "");
  if (!cleaned) return "";
  return cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
};

export const buildWhatsAppUrl = (contact = {}, messageOverride = "") => {
  const ccDigits = String(contact.whatsappCountryCode || DEFAULT_CONTACT_INFORMATION.whatsappCountryCode).replace(/\D/g, "");
  const numDigits = String(contact.whatsappNumber || DEFAULT_CONTACT_INFORMATION.whatsappNumber).replace(/\D/g, "");
  const combinedDigits = `${ccDigits}${numDigits}`;
  const text = String(messageOverride || contact.defaultEnquiryMessage || DEFAULT_CONTACT_INFORMATION.defaultEnquiryMessage).trim();
  return `https://wa.me/${combinedDigits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};

export const extractContactInformation = (doc) => {
  const raw = doc?.contactInformation || {};
  const contact = {
    whatsappCountryCode: raw.whatsappCountryCode || DEFAULT_CONTACT_INFORMATION.whatsappCountryCode,
    whatsappNumber: raw.whatsappNumber || DEFAULT_CONTACT_INFORMATION.whatsappNumber,
    defaultEnquiryMessage:
      raw.defaultEnquiryMessage || DEFAULT_CONTACT_INFORMATION.defaultEnquiryMessage,
  };

  return {
    ...contact,
    fullNumber: `${contact.whatsappCountryCode} ${contact.whatsappNumber}`,
    whatsappUrl: buildWhatsAppUrl(contact),
  };
};

export const validateContactInformationPayload = (payload = {}) => {
  const errors = [];
  const whatsappCountryCode = normalizeCountryCode(payload.whatsappCountryCode);
  const whatsappNumber = String(payload.whatsappNumber ?? "").trim();
  const defaultEnquiryMessage = String(payload.defaultEnquiryMessage ?? "").trim();

  if (!whatsappCountryCode || !COUNTRY_CODE_REGEX.test(whatsappCountryCode)) {
    errors.push({
      field: "whatsappCountryCode",
      message: "WhatsApp country code must start with + followed by 1 to 4 digits (e.g. +91).",
    });
  }

  if (!whatsappNumber || !WHATSAPP_NUMBER_REGEX.test(whatsappNumber)) {
    errors.push({
      field: "whatsappNumber",
      message: "WhatsApp number must contain 7 to 15 numeric digits only.",
    });
  }

  if (!defaultEnquiryMessage) {
    errors.push({
      field: "defaultEnquiryMessage",
      message: "Default enquiry message cannot be empty.",
    });
  } else if (defaultEnquiryMessage.length > MAX_MESSAGE_LENGTH) {
    errors.push({
      field: "defaultEnquiryMessage",
      message: `Default enquiry message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
    });
  }

  return {
    errors,
    normalized: {
      whatsappCountryCode,
      whatsappNumber,
      defaultEnquiryMessage,
    },
  };
};

// @desc    Get public website settings (safe non-sensitive fields only)
// @route   GET /api/website-settings
export const getPublicWebsiteSettings = async (req, res, next) => {
  try {
    const settingsDoc = await WebsiteSetting.findOne({ key: "default" })
      .select("contactInformation")
      .lean();

    res.json({
      contactInformation: extractContactInformation(settingsDoc),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get website settings for Admin Dashboard
// @route   GET /api/admin/website-settings
export const getAdminWebsiteSettings = async (req, res, next) => {
  try {
    const settingsDoc = await WebsiteSetting.findOne({ key: "default" }).lean();

    res.json({
      contactInformation: extractContactInformation(settingsDoc),
      updatedAt: settingsDoc?.updatedAt || null,
      updatedBy: settingsDoc?.updatedBy || "",
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Save Contact Information inside Website Settings
// @route   PUT /api/admin/website-settings/contact (and PUT /api/admin/website-settings)
export const updateContactInformationSettings = async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const contactInput =
      body.contactInformation && typeof body.contactInformation === "object"
        ? body.contactInformation
        : body;

    const { errors, normalized } = validateContactInformationPayload(contactInput);
    if (errors.length > 0) {
      return res.status(400).json({
        message: errors[0].message,
        errors,
      });
    }

    const updated = await WebsiteSetting.findOneAndUpdate(
      { key: "default" },
      {
        $set: {
          key: "default",
          contactInformation: normalized,
          updatedBy: req.user?.email || "",
        },
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    ).lean();

    res.json({
      message: "Contact information settings saved",
      contactInformation: extractContactInformation(updated),
      updatedAt: updated?.updatedAt || null,
      updatedBy: updated?.updatedBy || "",
    });
  } catch (error) {
    next(error);
  }
};
