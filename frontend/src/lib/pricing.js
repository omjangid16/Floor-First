export const SQFT_PER_SQM = 10.7639;

/**
 * Converts square-foot product pricing to per-square-meter display pricing
 * while preserving products already priced per sqm or custom units (box, roll, etc.).
 */
export const formatSqmDisplayPrice = ({
  price = 0,
  mrp = 0,
  unit = "sqft",
  currency = "AED",
} = {}) => {
  const isSqft = !unit || unit === "sqft";
  const convertedPrice = isSqft
    ? Math.round((Number(price) || 0) * SQFT_PER_SQM)
    : Number(price) || 0;
  const convertedMrp =
    mrp > 0
      ? isSqft
        ? Math.round((Number(mrp) || 0) * SQFT_PER_SQM)
        : Number(mrp) || 0
      : 0;

  return {
    price: convertedPrice,
    mrp: convertedMrp,
    unit: isSqft ? "sqm" : unit,
    currency: currency || "AED",
  };
};
