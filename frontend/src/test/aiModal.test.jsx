import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AiDescriptionModal from "@/components/admin/AiDescriptionModal";
import AiImageGeneratorPanel from "@/components/admin/AiImageGeneratorPanel";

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

  it("allows selecting 1, 2, 3, 4, or 5 AI images in AiImageGeneratorPanel dropdown", async () => {
    const onGenerateBatch = vi.fn().mockResolvedValue({ images: [] });

    render(
      <AiImageGeneratorPanel
        productContext={{ name: "Nordic Oak", category: "SPC Flooring" }}
        hasRequiredFields={true}
        onMissingFields={vi.fn()}
        existingImagesCount={0}
        onGenerateBatch={onGenerateBatch}
        onRegenerateSingle={vi.fn()}
        onCleanupUnused={vi.fn()}
        onApplySelectedImages={vi.fn()}
        currentSwatchUrl=""
      />
    );

    const countSelect = screen.getByLabelText("Number of AI image variations");
    const optionValues = Array.from(countSelect.querySelectorAll("option")).map((o) => o.value);
    expect(optionValues).toEqual(["5", "4", "3", "2", "1"]);

    fireEvent.change(countSelect, { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: /generate product images/i }));
    fireEvent.click(await screen.findByRole("button", { name: /generate 2 images/i }));

    expect(onGenerateBatch).toHaveBeenCalledWith(2);

    const regenReadyBtn = await screen.findByRole("button", { name: /generate product images/i });
    fireEvent.change(countSelect, { target: { value: "1" } });
    fireEvent.click(regenReadyBtn);
    fireEvent.click(await screen.findByRole("button", { name: /generate 1 image$/i }));

    expect(onGenerateBatch).toHaveBeenCalledWith(1);
    await screen.findByRole("button", { name: /generate product images/i });
  });
});
