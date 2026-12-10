import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "a1", email: "admin@floorfirst.ae", fullName: "Admin User", role: "admin" },
    signOut: vi.fn(),
  }),
}));

describe("AdminLayout collapsible sidebar", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts expanded, toggles collapsed cleanly with valid active classes, and persists preference", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/admin/products"]}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route path="products" element={<div>Products Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    const desktopAside = container.querySelector("aside[data-collapsed]");
    expect(desktopAside).not.toBeNull();
    expect(desktopAside.getAttribute("data-collapsed")).toBe("false");
    expect(screen.getByText("Products")).toBeInTheDocument();
    expect(screen.getByText("Add New Product")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /collapse sidebar/i }));

    expect(desktopAside.getAttribute("data-collapsed")).toBe("true");
    expect(localStorage.getItem("ff_admin_sidebar_collapsed")).toBe("true");
    expect(screen.queryByText("Products")).not.toBeInTheDocument();
    expect(screen.queryByText("Add New Product")).not.toBeInTheDocument();

    const productsLink = screen.getByRole("link", { name: "Products" });
    expect(productsLink).toBeInTheDocument();
    expect(productsLink).toHaveAttribute("aria-current", "page");
    expect(productsLink.className).toContain("bg-sidebar-accent");
    expect(productsLink.className).not.toContain("=>");

    const dashboardLink = screen.getByRole("link", { name: "Dashboard" });
    expect(dashboardLink.className).not.toContain("=>");
    expect(dashboardLink.className).not.toContain("border-l-2");

    fireEvent.click(screen.getByRole("button", { name: /expand sidebar/i }));
    expect(desktopAside.getAttribute("data-collapsed")).toBe("false");
    expect(localStorage.getItem("ff_admin_sidebar_collapsed")).toBe("false");
    expect(screen.getByText("Products")).toBeInTheDocument();
  });

  it("opens mobile drawer and closes it when selecting a navigation route", async () => {
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<div>Dashboard Content</div>} />
            <Route path="categories" element={<div>Categories Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /open admin navigation/i }));
    expect(screen.getByRole("button", { name: /close admin navigation/i })).toBeInTheDocument();

    const flooringTypeLinks = screen.getAllByRole("link", { name: "Flooring Type" });
    fireEvent.click(flooringTypeLinks[flooringTypeLinks.length - 1]);

    await waitFor(() => {
      expect(screen.getByText("Categories Content")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /close admin navigation/i })).not.toBeInTheDocument();
    });
  });
});
