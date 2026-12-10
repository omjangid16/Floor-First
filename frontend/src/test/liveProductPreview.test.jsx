import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminProductForm from "@/pages/admin/AdminProductForm";

const mockGetProduct = vi.fn();
const mockCreateProduct = vi.fn();
const mockUpdateProduct = vi.fn();

vi.mock("@/lib/adminApi", () => ({
  adminApi: {
    getCategories: vi.fn().mockResolvedValue({
      categories: [
        { id: "parent-wood", name: "Wooden Flooring", legacyId: "wood", slug: "wood", level: 0 },
        {
          id: "sub-spc",
          name: "SPC Flooring",
          level: 1,
          parentCategory: "parent-wood",
          categoryGroup: "Resilient / Vinyl",
        },
      ],
    }),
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

describe("AdminProductForm Toggleable & Collapsible Live Preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts collapsed, toggles open on Preview click, syncs live edits, and collapses cleanly", () => {
    renderFormAt("/admin/products/new");

    const toggleBtn = screen.getByRole("button", { name: /^preview$/i });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Live Website Preview")).not.toBeInTheDocument();

    // Open collapsible inline preview
    fireEvent.click(toggleBtn);
    const preview = screen.getByLabelText("Live Website Preview");
    expect(screen.getByRole("button", { name: /hide preview/i })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    expect(within(preview).getByText("New Product Preview · Preview only (not saved)")).toBeInTheDocument();

    // Edit form fields while preview stays open and updates in real time
    fireEvent.change(screen.getByPlaceholderText("e.g. Calacatta Gold Marble Tile"), {
      target: { value: "Royal Nordic Oak Plank" },
    });
    expect(within(preview).getByText("Royal Nordic Oak Plank")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /pricing & flags/i }));
    fireEvent.change(screen.getByPlaceholderText("List price"), { target: { value: "200" } });
    const numberInputs = document.querySelectorAll('input[type="number"]');
    fireEvent.change(numberInputs[1], { target: { value: "150" } });
    fireEvent.change(numberInputs[3], { target: { value: "35" } });

    expect(within(preview).getByText("AED 1,615")).toBeInTheDocument();
    expect(within(preview).getByText("/sqm")).toBeInTheDocument();
    expect(within(preview).getByText("-25%")).toBeInTheDocument();
    expect(within(preview).getByText("+AED 377/sqm")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /media & seo/i }));
    const urlInput = screen.getByPlaceholderText("https://example.com/floor-image.jpg");
    fireEvent.change(urlInput, { target: { value: "https://cdn.example.com/img-1.jpg" } });
    fireEvent.click(screen.getByRole("button", { name: /add image url/i }));
    fireEvent.change(urlInput, { target: { value: "https://cdn.example.com/img-2.jpg" } });
    fireEvent.click(screen.getByRole("button", { name: /add image url/i }));
    fireEvent.click(screen.getByRole("button", { name: "Set Primary" }));
    expect(within(preview).getByRole("img", { name: "Royal Nordic Oak Plank" }).getAttribute("src")).toBe(
      "https://cdn.example.com/img-2.jpg"
    );

    // Switch to Product Details Preview
    fireEvent.click(within(preview).getByRole("button", { name: /product details preview/i }));
    expect(within(preview).getByText("Specifications")).toBeInTheDocument();
    expect(within(preview).queryByText("Durability")).not.toBeInTheDocument();
    expect(within(preview).queryByText("Maintenance")).not.toBeInTheDocument();
    expect(within(preview).getByText("Save 25%")).toBeInTheDocument();
    expect(mockCreateProduct).not.toHaveBeenCalled();

    // Collapse using panel's Collapse preview button
    fireEvent.click(within(preview).getByRole("button", { name: /collapse preview/i }));
    expect(screen.queryByLabelText("Live Website Preview")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^preview$/i })).toHaveAttribute(
      "aria-expanded",
      "false"
    );

    // Toggle open & closed via top Preview / Hide Preview button, preserving form state
    fireEvent.click(screen.getByRole("button", { name: /^preview$/i }));
    expect(screen.getByLabelText("Live Website Preview")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /hide preview/i }));
    expect(screen.queryByLabelText("Live Website Preview")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /basic info/i }));
    expect(screen.getByPlaceholderText("e.g. Calacatta Gold Marble Tile").value).toBe(
      "Royal Nordic Oak Plank"
    );
  });

  it("loads existing product in Edit mode and cloned product in Clone mode when Preview is toggled", async () => {
    mockGetProduct.mockResolvedValue({
      product: {
        id: "tile-001",
        sku: "FF-TILE-001",
        name: "Calacatta Gold Marble Tile",
        category: "Porcelain Tiles",
        type: "tile",
        sellingPrice: 450,
        mrp: 500,
        pricingUnit: "sqft",
        currency: "AED",
        installationPrice: 25,
        status: "Active",
        isVisible: true,
        images: [{ url: "https://cdn.example.com/calacatta.jpg", isPrimary: true, sortOrder: 0 }],
      },
    });

    const editRender = renderFormAt("/admin/products/tile-001/edit");
    await waitFor(() => {
      expect(screen.getByDisplayValue("Calacatta Gold Marble Tile")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /^preview$/i }));
    const editPreview = screen.getByLabelText("Live Website Preview");
    expect(within(editPreview).getByText("Calacatta Gold Marble Tile")).toBeInTheDocument();
    expect(within(editPreview).getByText("Editing Product · Preview only (not saved)")).toBeInTheDocument();
    editRender.unmount();

    renderFormAt("/admin/products/new?clone=tile-001");
    await waitFor(() => {
      expect(screen.getByText("Clone Product: Calacatta Gold Marble Tile (Copy)")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /^preview$/i }));
    const clonePreview = screen.getByLabelText("Live Website Preview");
    expect(within(clonePreview).getByText("Calacatta Gold Marble Tile (Copy)")).toBeInTheDocument();
    expect(within(clonePreview).getByText("Cloned Draft Preview · Preview only (not saved)")).toBeInTheDocument();
    expect(within(clonePreview).getByText("Draft · Hidden")).toBeInTheDocument();
  });
});
