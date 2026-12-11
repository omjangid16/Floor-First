import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import CategoryCalculator from "@/pages/CategoryCalculator";
import CalculatorWizard from "@/components/calculator/CalculatorWizard";
import CalculatorResults from "@/components/calculator/CalculatorResults";
import ProductDetailView from "@/components/ProductDetailView";

const { mockUseProductsQuery, mockAddToCart } = vi.hoisted(() => ({
  mockUseProductsQuery: vi.fn(() => ({ data: [] })),
  mockAddToCart: vi.fn(() => true),
}));

vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({ addToCart: mockAddToCart }),
}));

vi.mock("@/hooks/useCatalog", () => ({
  useProductsQuery: (...args) => mockUseProductsQuery(...args),
  resolveProductImage: () => "",
  formatProductPrice: (p) => ({
    price: p?.sellingPrice ?? 0,
    unit: p?.pricingUnit || "sqft",
    currency: p?.currency || "AED",
  }),
}));

describe("Calculator square-meter defaults and bounds (min 20, max 500)", () => {
  it("defaults CategoryCalculator Step 4 to Sq Meter with min 20 and max 500", async () => {
    render(
      <MemoryRouter initialEntries={["/calculator/vinyl"]}>
        <Routes>
          <Route path="/calculator/:categoryId" element={<CategoryCalculator />} />
        </Routes>
      </MemoryRouter>
    );

    // Step 1: verify starting price footer & unified card layout, then pick SPC
    expect(screen.getAllByText("Starting at").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("AED 48").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("/sqm").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByText("SPC (Stone Plastic Composite)"));
    fireEvent.click(screen.getAllByRole("button", { name: /continue/i })[0]);

    // Step 2: Select Pattern (unified card with bottom overlay & footer)
    await screen.findByText("Select Pattern");
    const patternButtons = document.querySelectorAll(".grid button");
    fireEvent.click(patternButtons[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /continue/i })[0]);

    // Step 3: Select Product
    await screen.findByText("Select Product");
    expect(screen.getAllByText("AED 48").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("/sqm").length).toBeGreaterThanOrEqual(1);
    const shadeButtons = document.querySelectorAll(".grid button");
    fireEvent.click(shadeButtons[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /continue/i })[0]);

    // Step 4: Enter Your Area (sq m by default, min 20, max 500)
    await screen.findByText("Enter Your Area");
    expect(screen.getByText("sq m")).toBeInTheDocument();
    expect(screen.getByText("20 sq m")).toBeInTheDocument();
    expect(screen.getByText("500 sq m")).toBeInTheDocument();

    const slider = screen.getByRole("slider");
    expect(slider).toHaveAttribute("aria-valuemin", "20");
    expect(slider).toHaveAttribute("aria-valuemax", "500");

    const areaInput = screen.getByRole("spinbutton");
    expect(areaInput).toHaveAttribute("min", "20");
    expect(areaInput).toHaveAttribute("max", "500");
    expect(areaInput).toHaveValue(50);

    // Clamps below 20 up to 20 and above 500 down to 500
    fireEvent.change(areaInput, { target: { value: "5" } });
    expect(areaInput).toHaveValue(20);
    fireEvent.change(areaInput, { target: { value: "900" } });
    expect(areaInput).toHaveValue(500);

    // Step 5: button should say "Request Sample" instead of "Continue"
    fireEvent.click(screen.getAllByRole("button", { name: /continue/i })[0]);
    await screen.findByText("Price Estimate");
    expect(screen.queryByRole("button", { name: /continue/i })).not.toBeInTheDocument();
    const requestSampleBtns = screen.getAllByRole("button", { name: /request sample/i });
    expect(requestSampleBtns.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(requestSampleBtns[0]);
    await screen.findByText("Schedule a Visit");

    // Step 6: validate date min >= today & time bounds 09:00..18:00
    const dateInput = screen.getByLabelText(/date/i);
    const timeInput = screen.getByLabelText(/time/i);
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    expect(dateInput).toHaveAttribute("min", todayIso);
    expect(timeInput).toHaveAttribute("min", "09:00");
    expect(timeInput).toHaveAttribute("max", "18:00");

    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Jane Doe" } });
    fireEvent.change(screen.getByPlaceholderText("your@email.com"), { target: { value: "jane@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("Enter your mobile number"), { target: { value: "501234567" } });

    // Older date blocks continuing
    fireEvent.change(dateInput, { target: { value: "2020-01-01" } });
    expect(screen.getByText("Cannot select a past date")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^continue$/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^confirm$/i })[0]).toBeDisabled();

    // Out-of-hours time blocks continuing even with today's date
    fireEvent.change(dateInput, { target: { value: todayIso } });
    fireEvent.change(timeInput, { target: { value: "20:00" } });
    expect(screen.getByText("Select time between 09:00 and 18:00")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^confirm$/i })[0]).toBeDisabled();

    // Valid time (09:00..18:00) enables Confirm button and shows Thank You + Summary
    fireEvent.change(timeInput, { target: { value: "14:30" } });
    const confirmBtn = screen.getAllByRole("button", { name: /^confirm$/i })[0];
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);

    await screen.findByText("Thank You!");
    expect(screen.getByText("Your Summary")).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("14:30")).toBeInTheDocument();
  });

  it("defaults CalculatorWizard to sqm (min 20, max 500) and displays sqm in CalculatorResults", async () => {
    const onCalculate = vi.fn();
    render(
      <MemoryRouter>
        <CalculatorWizard onCalculate={onCalculate} />
      </MemoryRouter>
    );

    // Step 1 -> Step 2 -> Step 3 -> Step 4 -> Step 5
    fireEvent.click(screen.getByText("Living Room"));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    await screen.findByText("Choose Flooring Type");
    fireEvent.click(screen.getByText("Tile"));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    await screen.findByText("Pick a Design");
    const designCard = document.querySelector(".grid button");
    fireEvent.click(designCard);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    await screen.findByText("Select Package");
    fireEvent.click(screen.getByText("Standard"));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    await screen.findByText("Set Area & Budget");
    expect(screen.getByText("20 sqm")).toBeInTheDocument();
    expect(screen.getByText("500 sqm")).toBeInTheDocument();
    const rangeInputs = document.querySelectorAll('input[type="range"]');
    expect(rangeInputs[0]).toHaveAttribute("min", "20");
    expect(rangeInputs[0]).toHaveAttribute("max", "500");

    fireEvent.click(screen.getByRole("button", { name: /get estimate/i }));
    expect(onCalculate).toHaveBeenCalledWith(
      expect.objectContaining({
        area: 50,
        unit: "sqm",
      })
    );

    render(
      <MemoryRouter>
        <CalculatorResults
          inputs={onCalculate.mock.calls[0][0]}
          onBack={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByText("50 sqm")).toBeInTheDocument();
    expect(screen.getByText("AED 1600/sqm")).toBeInTheDocument();
  });

  it("renders ProductDetailView Cost Calculator in sqm with min 20 and converts sqft product rates cleanly", () => {
    const onAddToCart = vi.fn();
    render(
      <MemoryRouter>
        <ProductDetailView
          product={{
            id: "tile-1",
            sku: "FF-TILE-1",
            name: "Marble Tile",
            category: "Marble",
            type: "tile",
            sellingPrice: 100,
            pricingUnit: "sqft",
            installationPrice: 20,
            installationPriceUnit: "sqft",
            currency: "AED",
            inStock: true,
            availabilityStatus: "In Stock",
          }}
          onAddToCart={onAddToCart}
        />
      </MemoryRouter>
    );

    // Open Cost Calculator popup modal
    expect(screen.queryByRole("heading", { name: "Cost Calculator" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /calculate cost/i }));

    expect(screen.getByRole("heading", { name: "Cost Calculator" })).toBeInTheDocument();
    expect(screen.getAllByText("20 sqm").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("500 sqm")).toBeInTheDocument();
    const slider = screen.getByRole("slider");
    expect(slider).toHaveAttribute("min", "20");
    expect(slider).toHaveAttribute("max", "500");

    // Decrement button must not go below min 20 sqm
    fireEvent.click(screen.getByRole("button", { name: "Decrease coverage area" }));
    expect(screen.getByText("Flooring (20 sqm)")).toBeInTheDocument();
    expect(screen.getByText("AED 1,076.39/sqm")).toBeInTheDocument();
    expect(screen.getAllByText("AED 21,528")).toHaveLength(2);
  });

  it("supports Without Installation and With Installation with product wastage percentages and prices on Step 5", async () => {
    mockUseProductsQuery.mockReturnValue({
      data: [
        {
          id: "spc-nordic-01",
          name: "Nordic Herringbone SPC",
          category: "SPC Flooring",
          type: "vinyl",
          sellingPrice: 65,
          installationPrice: 40,
          installationPriceUnit: "sqm",
          wastageDefaultPercent: 9,
          wastageSpecialPercent: 15,
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/calculator/vinyl"]}>
        <Routes>
          <Route path="/calculator/:categoryId" element={<CategoryCalculator />} />
        </Routes>
      </MemoryRouter>
    );

    // Step 1 -> Step 2 -> Step 3 -> Step 4 -> Step 5 (50 sqm default)
    expect(screen.getAllByText("AED 700").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("/sqm").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByText("SPC (Stone Plastic Composite)"));
    fireEvent.click(screen.getAllByRole("button", { name: /continue/i })[0]);

    await screen.findByText("Select Pattern");
    fireEvent.click(document.querySelectorAll(".grid button")[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /continue/i })[0]);

    await screen.findByText("Select Product");
    expect(screen.getAllByText("AED 700").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("/sqm").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: "Add Light Oak to cart" }));
    expect(mockAddToCart).toHaveBeenCalledTimes(1);
    fireEvent.click(document.querySelectorAll(".grid button")[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /continue/i })[0]);

    await screen.findByText("Enter Your Area");
    fireEvent.click(screen.getAllByRole("button", { name: /continue/i })[0]);

    // Default: Without Installation keeps the original breakdown without wastage/installation rows
    const withoutBtn = await screen.findByRole("radio", { name: /without installation/i });
    const withBtn = screen.getByRole("radio", { name: /with installation/i });
    expect(withoutBtn).toHaveAttribute("aria-checked", "true");
    expect(withBtn).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByText(/Default Wastage/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Special Pattern Wastage/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Installation Charge/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("AED 71,581").length).toBeGreaterThanOrEqual(2);

    // Switch to With Installation: adds Installation Charge + Default Wastage % + Special Pattern Wastage %
    fireEvent.click(withBtn);
    expect(withBtn).toHaveAttribute("aria-checked", "true");
    expect(screen.getAllByText("Installation Charge").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("AED 2,000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Default Wastage (9%)").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("AED 6,442").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Special Pattern Wastage (15%)").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("AED 10,737").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("AED 90,760").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Installation & wastage based on Nordic Herringbone SPC/i)).toBeInTheDocument();
  });
});
