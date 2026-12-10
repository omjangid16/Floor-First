import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminProductForm from "@/pages/admin/AdminProductForm";

const mockCheckWebsiteSortOrder = vi.fn();
const mockGetProduct = vi.fn();
const mockCreateProduct = vi.fn();
const mockUpdateProduct = vi.fn();

vi.mock("@/lib/adminApi", () => ({
  adminApi: {
    getCategories: vi.fn().mockResolvedValue({
      categories: [
        { id: "parent-tile", name: "Tiles", legacyId: "tile", slug: "tile", level: 0 },
        {
          id: "sub-porcelain",
          name: "Porcelain Tiles",
          level: 1,
          parentCategory: "parent-tile",
          categoryGroup: "Tiles & Stone",
        },
      ],
    }),
    checkWebsiteSortOrder: (...args) => mockCheckWebsiteSortOrder(...args),
    getProduct: (...args) => mockGetProduct(...args),
    createProduct: (...args) => mockCreateProduct(...args),
    updateProduct: (...args) => mockUpdateProduct(...args),
    uploadImage: vi.fn(),
  },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const renderFormAt = (initialEntry) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/admin/products/new" element={<AdminProductForm />} />
          <Route path="/admin/products/:id/edit" element={<AdminProductForm />} />
          <Route path="/admin/products" element={<div>Admin Products List</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe("Website Sort Order uniqueness in AdminProductForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckWebsiteSortOrder.mockImplementation(async ({ value, excludeId } = {}) => {
      if (value === undefined || value === "") {
        return { value: null, available: true, nextAvailable: 97, conflict: null, message: "" };
      }
      if (String(value) === "5" && excludeId !== "tile-005") {
        return {
          value: 5,
          available: false,
          nextAvailable: 97,
          conflict: {
            id: "tile-005",
            name: "Calacatta Gold Marble Tile",
            sku: "FF-TILE-005",
            websiteSortOrder: 5,
          },
          message:
            'Website Sort Order 5 is already used by "Calacatta Gold Marble Tile" (SKU: FF-TILE-005)',
        };
      }
      return {
        value: Number(value),
        available: true,
        nextAvailable: 97,
        conflict: null,
        message: `Website Sort Order ${value} is available`,
      };
    });
    mockCreateProduct.mockResolvedValue({ product: { id: "new-1", sku: "FF-NEW-01" } });
    mockUpdateProduct.mockResolvedValue({ product: { id: "tile-005", sku: "FF-TILE-005" } });
  });

  it("auto-suggests next sort order, warns with owning product details on duplicate, and uses suggested number on click", async () => {
    renderFormAt("/admin/products/new");

    // Verify Product Type / Category was replaced by Material and Pattern scrollable dropdowns in Basic Info
    expect(screen.queryByText(/Product Type \/ Category/i)).not.toBeInTheDocument();
    const materialBtn = screen.getByLabelText(/^Material(?:\s*\*)?$/i);
    const patternBtn = screen.getByLabelText(/^Pattern$/i);

    fireEvent.click(materialBtn);
    const materialListbox = screen.getByRole("listbox");
    expect(materialListbox.className).toContain("top-full");
    expect(materialListbox.className).toContain("overflow-y-auto");
    expect(
      Array.from(materialListbox.querySelectorAll('[role="option"]'))
        .map((o) => o.textContent)
        .filter((t) => t !== "Select material...")
    ).toEqual([
      "Clay",
      "porcelain",
      "Ceramic",
      "stone",
      "Vitrified ceramic",
      "Marble chips",
      "cement/resin",
      "Pigmented cement",
      "Natural stone",
      "Natural hardwood",
      "Multi-layer wood",
      "HDF laminate",
      "vinyl parquet",
      "PVC vinyl",
      "Synthetic polymer",
      "Epoxy resin",
      "Polyurethane resin",
      "Resin",
      "Methyl Methacrylate",
      "Textile fibers",
      "Nylon / polypropylene",
      "Natural timber",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "Natural stone" }));

    fireEvent.click(patternBtn);
    const patternListbox = screen.getByRole("listbox");
    expect(patternListbox.className).toContain("top-full");
    expect(patternListbox.className).toContain("overflow-y-auto");
    expect(
      Array.from(patternListbox.querySelectorAll('[role="option"]'))
        .map((o) => o.textContent)
        .filter((t) => t !== "Select pattern...")
    ).toEqual([
      "Straight / Grid",
      "Staggered / Running Bond",
      "Mosaic / Patterned",
      "Modular / Versailles",
      "Border & Inlay Designs",
      "Random / Mixed Width",
      "Parquet & Geometric Styles",
      "Herringbone",
      "Chevron",
      "Other",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "Herringbone" }));

    const groupBtn = screen.getByLabelText(/Flooring Group \(Type\)/i);
    fireEvent.click(groupBtn);
    expect(screen.getByRole("listbox").className).toContain("top-full");
    fireEvent.click(await screen.findByRole("option", { name: "Tiles" }));

    // Fill required fields so submission depends on sort order check
    fireEvent.change(screen.getByPlaceholderText("e.g. Calacatta Gold Marble Tile"), {
      target: { value: "Royal Slate Tile" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. FF-TILE-001"), {
      target: { value: "FF-SLATE-01" },
    });

    fireEvent.click(screen.getByRole("button", { name: /pricing & flags/i }));

    const numberInputs = document.querySelectorAll('input[type="number"]');
    fireEvent.change(numberInputs[1], { target: { value: "145" } });

    const pricingUnitBtn = screen.getByLabelText(/Pricing Unit/i);
    fireEvent.click(pricingUnitBtn);
    expect(screen.getByRole("listbox").className).toContain("overflow-y-auto");
    fireEvent.click(screen.getByRole("option", { name: "per sqm" }));

    const sortInput = screen.getByLabelText(/Website Sort Order/i);
    await waitFor(() => {
      expect(sortInput.value).toBe("97");
    });

    // Type conflicting sort order 5 -> shows which product owns 5 and blocks creation
    fireEvent.change(sortInput, { target: { value: "5" } });

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Calacatta Gold Marble Tile");
    expect(alert.textContent).toContain("FF-TILE-005");

    fireEvent.click(screen.getByRole("button", { name: /Create Product/i }));
    expect(mockCreateProduct).not.toHaveBeenCalled();

    // Click suggested next available (97) -> clears conflict and allows saving
    fireEvent.click(screen.getByRole("button", { name: /Use next available \(97\)/i }));
    expect(sortInput.value).toBe("97");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Create Product/i }));
    await waitFor(() => {
      expect(mockCreateProduct).toHaveBeenCalledTimes(1);
    });
    expect(mockCreateProduct.mock.calls[0][0].websiteSortOrder).toBe(97);
    expect(mockCreateProduct.mock.calls[0][0].material).toBe("Natural stone");
    expect(mockCreateProduct.mock.calls[0][0].pattern).toBe("Herringbone");
    expect(mockCreateProduct.mock.calls[0][0].category).toBe("Natural stone");
  });

  it("allows keeping current sort order while editing the same product and passes excludeId", async () => {
    mockGetProduct.mockResolvedValue({
      product: {
        id: "tile-005",
        sku: "FF-TILE-005",
        name: "Calacatta Gold Marble Tile",
        category: "Porcelain Tiles",
        sellingPrice: 120,
        mrp: 150,
        pricingUnit: "sqm",
        currency: "AED",
        websiteSortOrder: 5,
        status: "Active",
        isVisible: true,
      },
    });

    renderFormAt("/admin/products/tile-005/edit");

    await waitFor(() => {
      expect(screen.getByDisplayValue("Calacatta Gold Marble Tile")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /pricing & flags/i }));
    const sortInput = screen.getByLabelText(/Website Sort Order/i);
    expect(sortInput.value).toBe("5");

    await waitFor(() => {
      expect(mockCheckWebsiteSortOrder).toHaveBeenCalledWith({
        value: "5",
        excludeId: "tile-005",
      });
    });
    expect(await screen.findByText("Sort order 5 is available")).toBeInTheDocument();
  });
});
