import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminProducts from "@/pages/admin/AdminProducts";
import AdminProductForm from "@/pages/admin/AdminProductForm";

const mockSourceProduct = {
  id: "899",
  sku: "FF-899",
  name: "Terrazo 101",
  websiteDisplayName: "Terrazo 101 Display",
  slug: "terrazo-101-ff-899",
  category: "Terrazzo Tiles",
  categoryGroup: "Tiles & Stone",
  type: "tile",
  brand: "Floor First",
  material: "Ceramic",
  finish: "Matt",
  colourFamily: "Black & White",
  barcode: "1234567890123",
  shortDescription: "Classic terrazzo tile.",
  description: "Detailed terrazzo description.",
  features: ["Durable finish", "Slip resistant"],
  benefits: ["Low maintenance"],
  useCases: ["Living Rooms", "Bathrooms"],
  tags: ["terrazzo", "matt"],
  seoTitle: "Terrazo 101 | Floor First",
  seoDescription: "Buy Terrazo 101 tiles.",
  seoKeywords: ["terrazzo tile", "ceramic floor"],
  mrp: 150,
  sellingPrice: 120,
  pricingUnit: "sqm",
  currency: "AED",
  status: "Active",
  isVisible: true,
  isPopular: true,
  isFeatured: true,
  stockQuantity: 400,
  availabilityStatus: "In Stock",
  sampleSku: "SAMPLE-899",
  dimensions: { length: "1200", width: "600", thickness: "12", piecesPerBox: "5", dimensionUnit: "mm" },
  technicalSpecs: { wearLayerThickness: "2" },
  images: [{ url: "/uploads/terrazo.jpg", alt: "Terrazo", isPrimary: true, sortOrder: 0, kind: "gallery" }],
  variants: [{ _id: "var1", sku: "FF-899-V1", name: "Large", stockQuantity: 25, availabilityStatus: "In Stock", mrp: 150, sellingPrice: 120 }],
  rating: 4.9,
  reviews: 18,
};

const { mockAdminApi } = vi.hoisted(() => ({
  mockAdminApi: {
    getProducts: vi.fn(),
    getCategories: vi.fn(),
    getProduct: vi.fn(),
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
    aiGenerateDescription: vi.fn(),
    aiGenerateImages: vi.fn(),
  },
}));

vi.mock("@/lib/adminApi", () => ({
  adminApi: mockAdminApi,
}));

const renderWithProviders = (initialPath, element) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/admin/products" element={<AdminProducts />} />
          <Route path="/admin/products/new" element={element} />
          <Route path="/admin/products/:id/edit" element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe("Clone Product workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminApi.getCategories.mockResolvedValue({
      categories: [
        { id: "cat-tile", slug: "tile", legacyId: "tile", name: "Tiles", level: 0 },
        { id: "sub-terrazzo", name: "Terrazzo Tiles", level: 1, parentCategory: "cat-tile", categoryGroup: "Tiles & Stone" },
      ],
    });
    mockAdminApi.getProducts.mockResolvedValue({
      products: [mockSourceProduct],
      pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });
    mockAdminApi.getProduct.mockResolvedValue({ product: mockSourceProduct });
    mockAdminApi.createProduct.mockResolvedValue({ product: { id: "ff-899-copy-test", sku: "FF-899-COPY-TEST" } });
  });

  it("renders a Clone action link pointing to /admin/products/new?clone=<id> in AdminProducts", async () => {
    renderWithProviders("/admin/products", <AdminProductForm />);
    const cloneLink = await screen.findByLabelText("Clone Terrazo 101");
    expect(cloneLink.getAttribute("href")).toBe("/admin/products/new?clone=899");
  });

  it("pre-fills reusable fields in Clone Mode, resets status/stock/SKU, does not trigger AI automatically, and submits via createProduct", async () => {
    renderWithProviders("/admin/products/new?clone=899", <AdminProductForm />);

    expect(
      await screen.findByText(/You are creating a new product based on an existing product/i)
    ).toBeTruthy();

    expect(mockAdminApi.aiGenerateDescription).not.toHaveBeenCalled();
    expect(mockAdminApi.aiGenerateImages).not.toHaveBeenCalled();
    expect(mockAdminApi.createProduct).not.toHaveBeenCalled();

    const nameInput = screen.getByPlaceholderText(/Calacatta Gold Marble Tile/i);
    expect(nameInput.value).toBe("Terrazo 101 (Copy)");

    const skuInput = screen.getByPlaceholderText(/FF-TILE-001/i);
    expect(skuInput.value).toMatch(/^FF-899-COPY-/);
    expect(skuInput.value).not.toBe("FF-899");

    fireEvent.change(nameInput, { target: { value: "Terrazo 202 Edition" } });
    fireEvent.click(screen.getByRole("button", { name: /Create Product/i }));

    await waitFor(() => {
      expect(mockAdminApi.createProduct).toHaveBeenCalledTimes(1);
    });
    expect(mockAdminApi.updateProduct).not.toHaveBeenCalled();

    const payload = mockAdminApi.createProduct.mock.calls[0][0];
    expect(payload.name).toBe("Terrazo 202 Edition");
    expect(payload.clonedFromId).toBe("899");
    expect(payload.status).toBe("Draft");
    expect(payload.isVisible).toBe(false);
    expect(payload.isPopular).toBe(false);
    expect(payload.isFeatured).toBe(false);
    expect(payload.stockQuantity).toBe(0);
    expect(payload.availabilityStatus).toBe("Out of Stock");
    expect(payload.barcode).toBe("");
    expect(payload.sampleSku).toBe("");
    expect(payload.images).toHaveLength(1);
    expect(payload.images[0].url).toBe("/uploads/terrazo.jpg");
    expect(payload.variants[0]._id).toBeUndefined();
    expect(payload.variants[0].stockQuantity).toBe(0);
  });
});
