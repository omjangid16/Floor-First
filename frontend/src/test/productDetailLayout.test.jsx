import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import ProductDetailView from "@/components/ProductDetailView";
import ProductDetail from "@/pages/ProductDetail";
import Products from "@/pages/Products";
import { CartProvider, useCart } from "@/contexts/CartContext";

const mockProduct = {
  id: "oak-001",
  sku: "FF-OAK-001",
  name: "Nordic Herringbone Oak",
  websiteDisplayName: "Nordic Herringbone Oak Plank",
  shortDescription: "Precision brushed European oak with warm matte lacquer finish.",
  description:
    "Full editorial description explaining multi-layer engineered construction, acoustic stability, and care.",
  category: "Engineered Wood Flooring",
  type: "wood",
  material: "Natural hardwood",
  pattern: "Herringbone",
  thicknessMm: 14,
  sellingPrice: 120,
  mrp: 150,
  discountPercent: 20,
  pricingUnit: "sqm",
  installationPrice: 30,
  installationPriceUnit: "sqm",
  currency: "AED",
  inStock: true,
  availabilityStatus: "In Stock",
  features: ["Water-resistant finish", "Click-lock installation"],
  benefits: ["25-year residential warranty"],
  images: [
    { url: "https://example.com/img-1.jpg", isMain: true },
    { url: "https://example.com/img-2.jpg" },
    { url: "https://example.com/img-3.jpg" },
  ],
};

const mockRelatedProducts = [
  {
    id: "oak-002",
    name: "Smoked Walnut Plank",
    category: "Engineered Wood Flooring",
    type: "wood",
    sellingPrice: 140,
    pricingUnit: "sqm",
    currency: "AED",
    inStock: true,
    images: [{ url: "https://example.com/rel-1.jpg", isMain: true }],
  },
  {
    id: "spc-003",
    name: "Desert Sand SPC",
    category: "SPC Flooring",
    type: "vinyl",
    sellingPrice: 89,
    pricingUnit: "sqm",
    currency: "AED",
    inStock: true,
    images: [{ url: "https://example.com/rel-2.jpg", isMain: true }],
  },
];

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: null }),
}));

vi.mock("@/hooks/useWishlist", () => ({
  useWishlist: () => ({ isSaved: () => false, toggle: vi.fn() }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const mockUseProductQuery = vi.fn();
const mockUseProductsQuery = vi.fn();

vi.mock("@/hooks/useCatalog", async () => {
  const actual = await vi.importActual("@/hooks/useCatalog");
  return {
    ...actual,
    useProductQuery: (...args) => mockUseProductQuery(...args),
    useProductsQuery: (...args) => mockUseProductsQuery(...args),
    useCategoriesQuery: () => ({ data: null }),
  };
});

describe("ProductDetailView 9-step layout & sample cart", () => {
  beforeEach(() => {
    localStorage.clear();
    mockUseProductQuery.mockReturnValue({
      data: mockProduct,
      isLoading: false,
      isError: false,
    });
    mockUseProductsQuery.mockImplementation((params) => {
      if (params?.type === "wood") {
        return { data: [mockProduct, mockRelatedProducts[0]] };
      }
      return { data: [mockProduct, ...mockRelatedProducts] };
    });
  });

  it("supports slidable multi-image carousel, short description, CTAs, modal calculator, and accordions", () => {
    const onBuyNow = vi.fn();
    const onAddToCart = vi.fn();
    const onAddSample = vi.fn();

    render(
      <MemoryRouter>
        <ProductDetailView
          product={mockProduct}
          onBuyNow={onBuyNow}
          onAddToCart={onAddToCart}
          onAddSample={onAddSample}
        />
      </MemoryRouter>
    );

    // 1. Multi-image slider (dots + swipe, <> arrows hidden on mobile via hidden lg:flex, no thumbnail strip)
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous image" })).toHaveClass("hidden", "lg:flex");
    expect(screen.getByRole("button", { name: "Next image" })).toHaveClass("hidden", "lg:flex");
    expect(screen.queryByRole("button", { name: "View image 2" })).not.toBeInTheDocument();
    expect(screen.queryByText("Select Options")).not.toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Nordic Herringbone Oak Plank" })
    ).toHaveAttribute("src", "https://example.com/img-1.jpg");

    fireEvent.click(screen.getByRole("button", { name: "Go to image 2" }));
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Nordic Herringbone Oak Plank" })
    ).toHaveAttribute("src", "https://example.com/img-2.jpg");

    // 2. Product name + 3. Short description + 4. Price
    expect(
      screen.getByRole("heading", { name: "Nordic Herringbone Oak Plank" })
    ).toBeInTheDocument();
    expect(screen.getByText(mockProduct.shortDescription)).toBeInTheDocument();
    expect(screen.getByText("AED 120")).toBeInTheDocument();

    // Full description is collapsed initially
    expect(screen.queryByText(mockProduct.description)).not.toBeInTheDocument();

    // 5. Add to Sample Cart button
    fireEvent.click(screen.getByRole("button", { name: /add to sample cart/i }));
    expect(onAddSample).toHaveBeenCalledWith(mockProduct, "");

    // 6. Buy & Calculate Cost buttons + popup calculator modal
    fireEvent.click(screen.getByRole("button", { name: /^buy$/i }));
    expect(onBuyNow).toHaveBeenCalledWith(mockProduct, 20, false);

    expect(screen.queryByRole("heading", { name: "Cost Calculator" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /calculate cost/i }));
    expect(screen.getByRole("heading", { name: "Cost Calculator" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /add to cart/i }));
    expect(onAddToCart).toHaveBeenCalledWith(mockProduct, 20, false);

    // 7. Collapsible Specifications with icon
    const specsToggle = screen.getByRole("button", { name: /specifications/i });
    expect(specsToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Natural hardwood")).not.toBeInTheDocument();
    fireEvent.click(specsToggle);
    expect(specsToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Natural hardwood")).toBeInTheDocument();

    // 8. Collapsible Description
    const descToggle = screen.getByRole("button", { name: /description/i });
    expect(descToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(descToggle);
    expect(descToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(mockProduct.description)).toBeInTheDocument();
    expect(screen.getByText("Water-resistant finish")).toBeInTheDocument();
  });

  it("wires ProductDetail sample cart button into CartContext and displays You May Also Like cards", () => {
    const SampleCounter = () => {
      const { sampleItems, totalItems } = useCart();
      return (
        <div>
          <span data-testid="sample-count">{sampleItems.length}</span>
          <span data-testid="total-count">{totalItems}</span>
        </div>
      );
    };

    render(
      <MemoryRouter initialEntries={["/products/oak-001"]}>
        <CartProvider>
          <SampleCounter />
          <Routes>
            <Route path="/products/:id" element={<ProductDetail />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>
    );

    expect(screen.getByTestId("sample-count")).toHaveTextContent("0");
    fireEvent.click(screen.getByRole("button", { name: /add to sample cart/i }));
    expect(screen.getByTestId("sample-count")).toHaveTextContent("1");
    expect(screen.getByTestId("total-count")).toHaveTextContent("1");

    // 9. You May Also Like section includes same-type + fallback product cards in sqm
    expect(screen.getByRole("heading", { name: "You May Also Like" })).toBeInTheDocument();
    expect(screen.getByText("Smoked Walnut Plank")).toBeInTheDocument();
    expect(screen.getByText("Desert Sand SPC")).toBeInTheDocument();

    const scrollSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    fireEvent.click(screen.getByText("Smoked Walnut Plank"));
    expect(scrollSpy).toHaveBeenCalledWith(0, 0);
    scrollSpy.mockRestore();
  });

  it("opens Specifications & Description by default on desktop and allows desktop <> slide navigation", () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === "(min-width: 1024px)",
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }));

    try {
      render(
        <MemoryRouter>
          <ProductDetailView product={mockProduct} />
        </MemoryRouter>
      );

      // Specifications & Description open by default on desktop
      const specsToggle = screen.getByRole("button", { name: /specifications/i });
      const descToggle = screen.getByRole("button", { name: /description/i });
      expect(specsToggle).toHaveAttribute("aria-expanded", "true");
      expect(descToggle).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("Natural hardwood")).toBeInTheDocument();
      expect(screen.getByText(mockProduct.description)).toBeInTheDocument();

      // Desktop <> buttons cycle images cleanly
      const nextBtn = screen.getByRole("button", { name: "Next image" });
      expect(nextBtn).toHaveClass("lg:flex");
      fireEvent.click(nextBtn);
      expect(screen.getByText("2 / 3")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Previous image" }));
      expect(screen.getByText("1 / 3")).toBeInTheDocument();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("renders a right scroll button (>) on the Products flooring types bar when types overflow", () => {
    const { container } = render(
      <MemoryRouter>
        <CartProvider>
          <Products />
        </CartProvider>
      </MemoryRouter>
    );

    const scroller = container.querySelector(".overflow-x-auto");
    expect(scroller).toBeTruthy();
    Object.defineProperty(scroller, "clientWidth", { value: 600, configurable: true });
    Object.defineProperty(scroller, "scrollWidth", { value: 1200, configurable: true });
    Object.defineProperty(scroller, "scrollLeft", { value: 0, writable: true, configurable: true });

    fireEvent(window, new Event("resize"));
    const scrollRightBtn = screen.getByRole("button", { name: "Scroll flooring types right" });
    expect(scrollRightBtn).toBeInTheDocument();
    fireEvent.click(scrollRightBtn);
    expect(scroller.scrollLeft).toBe(280);

    // Filter panel shows Traffic Level and Space Type, without Shade option
    fireEvent.click(screen.getByRole("button", { name: /filters/i }));
    expect(screen.getByText("Traffic Level")).toBeInTheDocument();
    expect(screen.getByText("Space Type")).toBeInTheDocument();
    expect(screen.queryByText(/^shade$/i)).not.toBeInTheDocument();
  });
});
