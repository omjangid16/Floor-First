import { describe, it, expect } from "vitest";
import {
  calculateCoveragePerBox,
  formatMmValue,
  normalizeMmInput,
} from "@/lib/dimensions";

describe("dimensions & coverage helpers", () => {
  it("computes Coverage per Box = Length × Width × Pieces per Box (mm -> sqm)", () => {
    expect(
      calculateCoveragePerBox({
        length: "1220",
        width: "180",
        piecesPerBox: "10",
        dimensionUnit: "mm",
        coverageUnit: "sqm",
      })
    ).toBe("2.196");

    expect(
      calculateCoveragePerBox({
        length: 600,
        width: 600,
        piecesPerBox: 4,
      })
    ).toBe("1.44");
  });

  it("supports sqft conversion and returns empty string when any input is missing", () => {
    expect(
      calculateCoveragePerBox({
        length: "1220",
        width: "180",
        piecesPerBox: "10",
        coverageUnit: "sqft",
      })
    ).toBe("23.6375");

    expect(
      calculateCoveragePerBox({
        length: "1220",
        width: "180",
        piecesPerBox: "",
      })
    ).toBe("");
  });

  it("normalizes and formats millimeter values without duplicate units", () => {
    expect(normalizeMmInput("0.5 mm")).toBe("0.5");
    expect(normalizeMmInput("1220mm")).toBe("1220");
    expect(formatMmValue("0.5")).toBe("0.5 mm");
    expect(formatMmValue("0.5 mm")).toBe("0.5 mm");
    expect(formatMmValue("")).toBe("");
  });
});
