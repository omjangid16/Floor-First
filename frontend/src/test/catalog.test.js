import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { formatProductPrice, resolveProductImage, buildQueryString } from "@/hooks/useCatalog";

describe("Catalog helpers", () => {
  it("formats selling price, pricing unit, and currency with fallback", () => {
    expect(formatProductPrice({ sellingPrice: 149, pricingUnit: "sqm", currency: "AED" })).toEqual({
      price: 149,
      unit: "sqm",
      currency: "AED",
    });
    expect(formatProductPrice({ pricePerSqft: 289 })).toEqual({
      price: 289,
      unit: "sqft",
      currency: "AED",
    });
  });

  it("prefers custom thumbnail/image over local type fallback", () => {
    expect(resolveProductImage({ thumbnail: "https://cdn.example.com/p1.jpg", type: "tile" })).toBe(
      "https://cdn.example.com/p1.jpg"
    );
    const fallback = resolveProductImage({ type: "wood" });
    expect(typeof fallback).toBe("string");
    expect(fallback.length).toBeGreaterThan(0);
  });

  it("builds clean query strings ignoring empty values", () => {
    expect(buildQueryString({ type: "tile", search: "", page: 2 })).toBe("?type=tile&page=2");
    expect(buildQueryString({})).toBe("");
  });
});
