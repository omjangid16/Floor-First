import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AiDescriptionModal from "@/components/admin/AiDescriptionModal";

describe("AiDescriptionModal review & protection behavior", () => {
  const baseForm = {
    shortDescription: "",
    description: "Manually curated flooring overview.",
    featuresText: "",
    benefitsText: "",
    useCasesText: "",
    seoTitle: "",
    seoDescription: "",
    seoKeywordsText: "",
  };

  const generatedData = {
    shortDescription: "AI short summary for Nordic Oak.",
    description: "AI detailed flooring description.",
    keyFeatures: ["5 mm rigid core", "Matt surface finish"],
    benefits: ["Easy everyday maintenance"],
    recommendedApplications: ["Living Rooms", "Bedrooms"],
    seoTitle: "Nordic Oak SPC | Floor First",
    seoDescription: "Shop Nordic Oak SPC flooring.",
    seoKeywords: ["oak spc", "waterproof plank"],
  };

  it("keeps existing manually written fields unchecked by default while selecting empty fields", () => {
    const onApplyAccepted = vi.fn();
    const onClose = vi.fn();

    render(
      <AiDescriptionModal
        open={true}
        onClose={onClose}
        form={baseForm}
        generatedData={generatedData}
        isGenerating={false}
        errorMessage=""
        onRegenerate={vi.fn()}
        onApplyAccepted={onApplyAccepted}
      />
    );

    expect(screen.getByText(/Existing content present/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Save Generated Content/i }));

    expect(onApplyAccepted).toHaveBeenCalledTimes(1);
    const [patch] = onApplyAccepted.mock.calls[0];
    expect(patch.shortDescription).toBe("AI short summary for Nordic Oak.");
    expect(patch.keyFeatures).toBe("5 mm rigid core\nMatt surface finish");
    // Must NOT overwrite existing manual description unless explicitly checked by admin
    expect(patch.description).toBeUndefined();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
