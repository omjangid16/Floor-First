const DIMENSION_UNIT_TO_METERS = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  inch: 0.0254,
  in: 0.0254,
  ft: 0.3048,
};

const SQM_TO_SQFT = 10.7639104167;

/**
 * Extracts a numeric value from dimension strings such as "1220", "0.5 mm", or "5mm".
 * Returns null for empty or non-numeric strings (including compound text like "1200 x 600").
 */
export const parseMmNumeric = (val) => {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const match = String(val).trim().match(/^(-?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:mm)?$/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
};

/**
 * Normalizes a millimeter measurement to a clean numeric string (stripping trailing "mm" suffix).
 */
export const normalizeMmString = (val) => {
  if (val === null || val === undefined) return "";
  const trimmed = String(val).trim();
  if (!trimmed) return "";
  const num = parseMmNumeric(trimmed);
  return num !== null ? String(num) : trimmed;
};

/**
 * Computes Coverage per Box from Length × Width × Number of Tiles per Box.
 * Dimensions default to mm and coverage output defaults to sqm (or sqft when requested).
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

/**
 * Normalizes dimension units (default mm), wear layer / dimension numeric formatting,
 * and derives coveragePerBox whenever length, width, and piecesPerBox are provided.
 */
export const normalizeDimensionsAndSpecs = (dimensions = {}, technicalSpecs = {}) => {
  const nextDimensions = { ...(dimensions || {}) };
  if (!nextDimensions.dimensionUnit || !String(nextDimensions.dimensionUnit).trim()) {
    nextDimensions.dimensionUnit = "mm";
  }

  if (String(nextDimensions.dimensionUnit).trim().toLowerCase() === "mm") {
    nextDimensions.dimensionUnit = "mm";
    if (nextDimensions.length !== undefined) nextDimensions.length = normalizeMmString(nextDimensions.length);
    if (nextDimensions.width !== undefined) nextDimensions.width = normalizeMmString(nextDimensions.width);
    if (nextDimensions.thickness !== undefined) {
      nextDimensions.thickness = normalizeMmString(nextDimensions.thickness);
    }
  }

  if (nextDimensions.piecesPerBox !== undefined) {
    nextDimensions.piecesPerBox = normalizeMmString(nextDimensions.piecesPerBox);
  }

  const autoCoverage = calculateCoveragePerBox(nextDimensions);
  if (autoCoverage) {
    nextDimensions.coveragePerBox = autoCoverage;
  }

  const nextTechnicalSpecs = { ...(technicalSpecs || {}) };
  if (nextTechnicalSpecs.wearLayerThickness !== undefined) {
    nextTechnicalSpecs.wearLayerThickness = normalizeMmString(nextTechnicalSpecs.wearLayerThickness);
  }

  return { dimensions: nextDimensions, technicalSpecs: nextTechnicalSpecs };
};
