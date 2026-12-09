const DIMENSION_UNIT_TO_METERS = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  inch: 0.0254,
  in: 0.0254,
  ft: 0.3048,
};

const SQM_TO_SQFT = 10.7639104167;

export const parseMmNumeric = (val) => {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const match = String(val).trim().match(/^(-?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:mm)?$/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
};

export const normalizeMmInput = (val) => {
  if (val === null || val === undefined) return "";
  const trimmed = String(val).trim();
  if (!trimmed) return "";
  const num = parseMmNumeric(trimmed);
  return num !== null ? String(num) : trimmed;
};

export const formatMmValue = (val) => {
  const trimmed = String(val ?? "").trim();
  if (!trimmed) return "";
  const num = parseMmNumeric(trimmed);
  return num !== null ? `${num} mm` : trimmed;
};

/**
 * Automatically calculates Coverage per Box using:
 * Coverage per Box = Length × Width × Number of Tiles per Box
 * Dimensions default to mm (converted to meters); coverage defaults to sqm (or sqft).
 */
export const calculateCoveragePerBox = ({
  length,
  width,
  piecesPerBox,
  dimensionUnit = "mm",
  coverageUnit = "sqm",
} = {}) => {
  const lenNum = parseMmNumeric(length);
  const widNum = parseMmNumeric(width);
  const pcsNum = parseMmNumeric(piecesPerBox);

  if (lenNum === null || widNum === null || pcsNum === null || lenNum <= 0 || widNum <= 0 || pcsNum <= 0) {
    return "";
  }

  const unitKey = String(dimensionUnit || "mm").trim().toLowerCase();
  const toMeters = DIMENSION_UNIT_TO_METERS[unitKey] ?? 0.001;
  const areaSqm = lenNum * toMeters * (widNum * toMeters) * pcsNum;

  const targetUnit = String(coverageUnit || "sqm").trim().toLowerCase();
  const result = targetUnit === "sqft" ? areaSqm * SQM_TO_SQFT : areaSqm;
  return Number.isFinite(result) && result > 0 ? String(Number(result.toFixed(4))) : "";
};
