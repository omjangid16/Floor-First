import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminLayout from "@/components/admin/AdminLayout";
import AdminWebsiteSettings from "@/pages/admin/AdminWebsiteSettings";

const mockGetWebsiteSettings = vi.fn();
const mockUpdateContactSettings = vi.fn();
const mockToast = vi.fn();

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "a1", email: "admin@floorfirst.ae", fullName: "Admin User", role: "admin" },
    signOut: vi.fn(),
  }),
}));

vi.mock("@/lib/adminApi", () => ({
  adminApi: {
    getWebsiteSettings: (...args) => mockGetWebsiteSettings(...args),
    updateContactSettings: (...args) => mockUpdateContactSettings(...args),
  },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: (...args) => mockToast(...args) }),
}));

const renderWebsiteSettings = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

  const utils = render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/admin/website-settings"]}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route path="website-settings" element={<AdminWebsiteSettings />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return { ...utils, invalidateSpy };
};

describe("Admin Dashboard – Website Settings – Contact Information", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetWebsiteSettings.mockResolvedValue({
      contactInformation: {
        whatsappCountryCode: "+91",
        whatsappNumber: "9876543210",
        defaultEnquiryMessage:
          "Hello! I am interested in your flooring products. Please share more details.",
      },
      updatedAt: "2026-12-09T10:00:00.000Z",
      updatedBy: "admin@floorfirst.ae",
    });
    mockUpdateContactSettings.mockImplementation(async (payload) => ({
      message: "Contact information settings saved",
      contactInformation: {
        ...payload,
        fullNumber: `${payload.whatsappCountryCode} ${payload.whatsappNumber}`,
        whatsappUrl: `https://wa.me/${payload.whatsappCountryCode.replace(/\D/g, "")}${payload.whatsappNumber}?text=${encodeURIComponent(payload.defaultEnquiryMessage)}`,
      },
      updatedAt: "2026-12-09T10:05:00.000Z",
      updatedBy: "admin@floorfirst.ae",
    }));
  });

  it("renders Website Settings link in sidebar, loads saved contact settings, validates invalid inputs, and saves updates", async () => {
    const { invalidateSpy } = renderWebsiteSettings();

    const settingsNavLink = screen.getByRole("link", { name: "Website Settings" });
    expect(settingsNavLink).toHaveAttribute("aria-current", "page");

    expect(await screen.findByText("Contact Information")).toBeInTheDocument();

    const countryInput = screen.getByLabelText("WhatsApp Country Code");
    const numberInput = screen.getByLabelText("WhatsApp Number");
    const messageInput = screen.getByLabelText("Default Enquiry Message");

    await waitFor(() => {
      expect(countryInput).toHaveValue("+91");
      expect(numberInput).toHaveValue("9876543210");
      expect(messageInput).toHaveValue(
        "Hello! I am interested in your flooring products. Please share more details."
      );
    });

    // Reject invalid phone number cleanly before calling API
    fireEvent.change(numberInput, { target: { value: "123abc" } });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    const numberErrors = await screen.findAllByText(
      /enter a valid whatsapp number with 7 to 15 digits/i
    );
    expect(numberErrors.length).toBeGreaterThanOrEqual(1);
    expect(mockUpdateContactSettings).not.toHaveBeenCalled();

    // Update valid settings and verify save + live preview + query invalidation
    fireEvent.change(countryInput, { target: { value: "+971" } });
    fireEvent.change(numberInput, { target: { value: "551667112" } });
    fireEvent.change(messageInput, {
      target: { value: "Hi Floor First! Please share brochure & price per sqm." },
    });

    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdateContactSettings).toHaveBeenCalledWith({
        whatsappCountryCode: "+971",
        whatsappNumber: "551667112",
        defaultEnquiryMessage: "Hi Floor First! Please share brochure & price per sqm.",
      });
    });

    expect(await screen.findByText("Contact information settings saved")).toBeInTheDocument();
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Settings Saved" })
    );
    expect(screen.getByText("+971 551667112")).toBeInTheDocument();
    expect(
      screen.getByText(
        "https://wa.me/971551667112?text=Hi%20Floor%20First!%20Please%20share%20brochure%20%26%20price%20per%20sqm."
      )
    ).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["website-settings"] });
  });
});
