export const DEFAULT_CONTACT_INFORMATION = {
  whatsappCountryCode: "+91",
  whatsappNumber: "9876543210",
  defaultEnquiryMessage:
    "Hello! I am interested in your flooring products. Please share more details.",
};

export const normalizeCountryCodeInput = (value) => {
  const cleaned = String(value ?? "").trim().replace(/\s+/g, "");
  if (!cleaned) return "";
  return cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
};

export const buildWhatsAppUrl = (contactInformation = {}, customMessage = "") => {
  const merged = {
    ...DEFAULT_CONTACT_INFORMATION,
    ...(contactInformation || {}),
  };
  const countryDigits = String(merged.whatsappCountryCode || "").replace(/\D/g, "");
  const numberDigits = String(merged.whatsappNumber || "").replace(/\D/g, "");
  const fullDigits = `${countryDigits}${numberDigits}`;
  const message = String(customMessage || merged.defaultEnquiryMessage || "").trim();

  return `https://wa.me/${fullDigits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
};

export const formatWhatsAppDisplayNumber = (contactInformation = {}) => {
  const countryCode =
    contactInformation?.whatsappCountryCode || DEFAULT_CONTACT_INFORMATION.whatsappCountryCode;
  const number = contactInformation?.whatsappNumber || DEFAULT_CONTACT_INFORMATION.whatsappNumber;
  return `${countryCode} ${number}`.trim();
};
