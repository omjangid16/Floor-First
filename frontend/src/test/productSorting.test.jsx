import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminLayout from "@/components/admin/AdminLayout";
import AdminProductSort from "@/pages/admin/AdminProductSort";

const mockGetSortableProducts = vi.fn();
const mockReorderWebsiteProducts = vi.fn();

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "a1", email: "admin@floorfirst.ae", fullName: "Admin User", role: "admin" },
    signOut: vi.fn(),
  }),
}));

vi.mock("@/lib/adminApi", () => ({
  adminApi: {
    getSortableProducts: (...args) => mockGetSortableProducts(...args),
    reorderWebsiteProducts: (...args) => mockReorderWebsiteProducts(...args),
  },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const sampleProducts = [
  {
    id: "p-1",
    sku: "FF-001",
    name: "Nordic Oak SPC",
    category: "SPC Flooring",
    sellingPrice: 50,
    pricingUnit: "sqft",
    currency: "AED",
    websiteSortOrder: 1,
    isVisible: true,
    images: [],
  },
  {
    id: "p-2",
    sku: "FF-002",
    name: "Carrara Marble Tile",
    category: "Porcelain Tiles",
    sellingPrice: 80,
    pricingUnit: "sqft",
    currency: "AED",
    websiteSortOrder: 2,
    isVisible: true,
    images: [],
  },
  {
    id: "p-3",
    sku: "FF-003",
    name: "Walnut Parquet",
    category: "Parquet Flooring",
    sellingPrice: 100,
    pricingUnit: "sqft",
    currency: "AED",
    websiteSortOrder: 3,
    isVisible: false,
    images: [],
  },
];

const renderSortApp = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

  const utils = render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/admin/sort-products"]}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route path="sort-products" element={<AdminProductSort />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { ...utils, invalidateSpy };
};

describe("Admin Product Sorting (drag and drop)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSortableProducts.mockResolvedValue({
      products: sampleProducts.map((p) => ({ ...p })),
    });
    mockReorderWebsiteProducts.mockImplementation(async (orderedIds) => {
      const byId = new Map(sampleProducts.map((p) => [p.id, p]));
      return {
        message: "Product website sort order updated",
        updatedCount: orderedIds.length,
        products: orderedIds.map((id, idx) => ({
          ...byId.get(id),
          websiteSortOrder: idx + 1,
        })),
      };
    });
  });

  it("exposes Product Sorting in admin sidebar, renders compact cards, and updates websiteSortOrder in real time on drag & drop", async () => {
    const { invalidateSpy } = renderSortApp();

    const sortNavLink = screen.getByRole("link", { name: "Product Sorting" });
    expect(sortNavLink).toHaveAttribute("aria-current", "page");

    const card1 = await screen.findByTestId("sort-card-p-1");
    const card2 = screen.getByTestId("sort-card-p-2");
    const card3 = screen.getByTestId("sort-card-p-3");

    expect(within(card1).getByTestId("sort-badge-p-1")).toHaveTextContent("#1");
    expect(within(card2).getByTestId("sort-badge-p-2")).toHaveTextContent("#2");
    expect(within(card3).getByTestId("sort-badge-p-3")).toHaveTextContent("#3");

    // Drag card #3 ("Walnut Parquet") and drop it onto slot #1 ("Nordic Oak SPC")
    fireEvent.dragStart(card3);
    fireEvent.dragEnter(card1);
    fireEvent.drop(card1);
    fireEvent.dragEnd(card3);

    await waitFor(() => {
      expect(mockReorderWebsiteProducts).toHaveBeenCalledWith(["p-3", "p-1", "p-2"]);
    });

    // Live sort numbers updated immediately in the UI
    expect(screen.getByTestId("sort-badge-p-3")).toHaveTextContent("#1");
    expect(screen.getByTestId("sort-badge-p-1")).toHaveTextContent("#2");
    expect(screen.getByTestId("sort-badge-p-2")).toHaveTextContent("#3");

    expect(await screen.findByText(/saved · live on website/i)).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["products"] });
  });

  it("supports button-based reordering and keeps global sort numbers updated", async () => {
    renderSortApp();
    await screen.findByTestId("sort-card-p-2");

    fireEvent.click(screen.getByRole("button", { name: "Move Carrara Marble Tile earlier" }));

    await waitFor(() => {
      expect(mockReorderWebsiteProducts).toHaveBeenCalledWith(["p-2", "p-1", "p-3"]);
    });

    expect(screen.getByTestId("sort-badge-p-2")).toHaveTextContent("#1");
    expect(screen.getByTestId("sort-badge-p-1")).toHaveTextContent("#2");
    expect(screen.getByTestId("sort-badge-p-3")).toHaveTextContent("#3");
  });
});
