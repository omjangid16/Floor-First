import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import Navbar from "@/components/Navbar";
import MobileHeader from "@/components/MobileHeader";
import HelpCenter from "@/pages/HelpCenter";
import Resources from "@/pages/Resources";
import { CartProvider } from "@/contexts/CartContext";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: null, signOut: vi.fn() }),
}));

vi.mock("@/hooks/useWebsiteSettings", () => ({
  usePublicWebsiteSettingsQuery: () => ({ data: { contactInformation: null } }),
}));

describe("Navbar & MobileHeader Help navigation", () => {
  it("exposes Help option in desktop Navbar and opens Help Center page", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <CartProvider>
          <Navbar />
          <Routes>
            <Route path="/" element={<div>Home View</div>} />
            <Route path="/help-center" element={<HelpCenter />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>
    );

    const helpLinks = screen.getAllByRole("link", { name: /^help$/i });
    expect(helpLinks.length).toBeGreaterThanOrEqual(1);
    expect(helpLinks[0]).toHaveAttribute("href", "/help-center");

    fireEvent.click(helpLinks[0]);
    expect(screen.getByRole("heading", { name: /^help center$/i })).toBeInTheDocument();
  });

  it("exposes Help option in MobileHeader drawer and opens Help Center page", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/"]}>
        <CartProvider>
          <MobileHeader />
          <Routes>
            <Route path="/" element={<div>Home View</div>} />
            <Route path="/help-center" element={<HelpCenter />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>
    );

    // Open mobile slide-in navigation drawer
    const menuTrigger = container.querySelector("header button");
    expect(menuTrigger).toBeTruthy();
    fireEvent.click(menuTrigger);

    const mobileHelpLink = screen.getByRole("link", { name: /^help$/i });
    expect(mobileHelpLink).toHaveAttribute("href", "/help-center");

    fireEvent.click(mobileHelpLink);
    expect(screen.getByRole("heading", { name: /^help center$/i })).toBeInTheDocument();
  });

  it("opens Flooring Resources instead of Help Center when clicking Resources in Navbar or MobileHeader", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <CartProvider>
          <Navbar />
          <Routes>
            <Route path="/" element={<div>Home View</div>} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/help-center" element={<HelpCenter />} />
          </Routes>
        </CartProvider>
      </MemoryRouter>
    );

    const resourcesLink = screen.getByRole("link", { name: /^resources$/i });
    expect(resourcesLink).toHaveAttribute("href", "/resources");
    fireEvent.click(resourcesLink);

    expect(screen.getByRole("heading", { name: /flooring resources/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^help center$/i })).not.toBeInTheDocument();
  });
});
