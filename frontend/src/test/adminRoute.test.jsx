import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import AdminRoute from "@/components/admin/AdminRoute";

const mockUseAuth = vi.fn();

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

describe("AdminRoute authorization guard", () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it("redirects unauthenticated visitors to sign-in", () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <div>Secret Admin Panel</div>
              </AdminRoute>
            }
          />
          <Route path="/sign-in" element={<div>Sign In Page</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("Sign In Page")).toBeInTheDocument();
    expect(screen.queryByText("Secret Admin Panel")).not.toBeInTheDocument();
  });

  it("blocks ordinary non-admin users with Access Required screen", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "u1", email: "user@floorfirst.ae", role: "user" },
      loading: false,
    });
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <div>Secret Admin Panel</div>
              </AdminRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("Admin Access Required")).toBeInTheDocument();
    expect(screen.queryByText("Secret Admin Panel")).not.toBeInTheDocument();
  });

  it("allows authenticated admin users through", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "a1", email: "admin@floorfirst.ae", role: "admin" },
      loading: false,
    });
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <div>Secret Admin Panel</div>
              </AdminRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("Secret Admin Panel")).toBeInTheDocument();
  });

  it("signs out and redirects back to /admin sign-in when switching accounts", async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue({
      user: { id: "u1", email: "user@floorfirst.ae", role: "user" },
      loading: false,
      signOut,
    });

    const SignInProbe = () => {
      const loc = useLocation();
      return <div>Sign In Page {loc.search}</div>;
    };

    render(
      <MemoryRouter initialEntries={["/admin/products"]}>
        <Routes>
          <Route
            path="/admin/products"
            element={
              <AdminRoute>
                <div>Secret Admin Panel</div>
              </AdminRoute>
            }
          />
          <Route path="/sign-in" element={<SignInProbe />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /sign out & switch account/i }));

    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Sign In Page ?redirect=%2Fadmin%2Fproducts")).toBeInTheDocument();
    });
  });
});
