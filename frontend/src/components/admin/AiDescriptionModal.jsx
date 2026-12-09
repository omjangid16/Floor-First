import { useEffect, useRef, useState } from "react";
import { Sparkles, Check, RefreshCw, X, AlertCircle, CheckCircle2 } from "lucide-react";

const SECTION_DEFINITIONS = [
  { key: "shortDescription", label: "Short Product Description", kind: "text", rows: 2 },
  { key: "description", label: "Detailed Product Description", kind: "text", rows: 5 },
  { key: "keyFeatures", label: "Key Features (one per line)", kind: "lines", rows: 4 },
  { key: "benefits", label: "Product Benefits (one per line)", kind: "lines", rows: 4 },
  { key: "recommendedApplications", label: "Recommended Applications (comma separated)", kind: "csv", rows: 2 },
  { key: "seoTitle", label: "SEO Meta Title", kind: "input" },
  { key: "seoDescription", label: "SEO Meta Description", kind: "text", rows: 2 },
  { key: "seoKeywords", label: "Relevant Product Keywords (comma separated)", kind: "csv", rows: 2 },
];

const hasExistingSectionValue = (form, key) => {
  switch (key) {
    case "shortDescription":
      return Boolean(form.shortDescription?.trim());
    case "description":
      return Boolean(form.description?.trim());
    case "keyFeatures":
      return Boolean(form.featuresText?.trim());
    case "benefits":
      return Boolean(form.benefitsText?.trim());
    case "recommendedApplications":
      return Boolean(form.useCasesText?.trim());
    case "seoTitle":
      return Boolean(form.seoTitle?.trim());
    case "seoDescription":
      return Boolean(form.seoDescription?.trim());
    case "seoKeywords":
      return Boolean(form.seoKeywordsText?.trim());
    default:
      return false;
  }
};

const toEditableDraft = (generated = {}) => ({
  shortDescription: generated.shortDescription || "",
  description: generated.description || "",
  keyFeatures: Array.isArray(generated.keyFeatures) ? generated.keyFeatures.join("\n") : "",
  benefits: Array.isArray(generated.benefits) ? generated.benefits.join("\n") : "",
  recommendedApplications: Array.isArray(generated.recommendedApplications)
    ? generated.recommendedApplications.join(", ")
    : "",
  seoTitle: generated.seoTitle || "",
  seoDescription: generated.seoDescription || "",
  seoKeywords: Array.isArray(generated.seoKeywords) ? generated.seoKeywords.join(", ") : "",
});

const AiDescriptionModal = ({
  open,
  onClose,
  form,
  generatedData,
  isGenerating,
  errorMessage,
  onRegenerate,
  onApplyAccepted,
}) => {
  const [draft, setDraft] = useState({});
  const [accepted, setAccepted] = useState({});
  const [alsoSyncTags, setAlsoSyncTags] = useState(false);
  const latestFormRef = useRef(form);
  latestFormRef.current = form;

  useEffect(() => {
    if (!generatedData) return;
    setDraft(toEditableDraft(generatedData));
    const initialAccepted = {};
    SECTION_DEFINITIONS.forEach(({ key }) => {
      // Never overwrite manually written fields by default unless admin explicitly opts in
      initialAccepted[key] = !hasExistingSectionValue(latestFormRef.current, key);
    });
    setAccepted(initialAccepted);
  }, [generatedData]);

  if (!open) return null;

  const toggleSection = (key) => {
    setAccepted((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllAccepted = (onlyEmpty = false) => {
    const next = {};
    SECTION_DEFINITIONS.forEach(({ key }) => {
      next[key] = onlyEmpty ? !hasExistingSectionValue(form, key) : true;
    });
    setAccepted(next);
  };

  const acceptedCount = SECTION_DEFINITIONS.filter((s) => accepted[s.key]).length;

  const handleApply = () => {
    const patch = {};
    SECTION_DEFINITIONS.forEach(({ key }) => {
      if (!accepted[key]) return;
      patch[key] = draft[key] || "";
    });
    onApplyAccepted(patch, { alsoSyncTags });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-5">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border bg-muted/30">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">AI Product Content Review</h3>
              <p className="text-[11px] text-muted-foreground">
                Edit, accept, or reject individual sections. Manually written fields stay protected unless checked.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={onRegenerate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border font-semibold hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin" : ""}`} />
              {isGenerating ? "Generating..." : "Regenerate"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl border border-border hover:bg-muted text-muted-foreground"
              aria-label="Close AI review modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMessage && (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 flex items-start gap-2.5 text-destructive">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{errorMessage}</p>
            </div>
          )}

          {isGenerating && !generatedData && (
            <div className="py-12 flex flex-col items-center justify-center text-center gap-3 text-muted-foreground">
              <RefreshCw className="w-7 h-7 animate-spin text-accent" />
              <p className="font-semibold text-foreground text-sm">
                Generating product descriptions from your specifications…
              </p>
              <p className="max-w-md text-[11px]">
                Crafting factual flooring copy, key features, applications, and SEO metadata.
              </p>
            </div>
          )}

          {generatedData && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <span className="text-[11px] text-muted-foreground">
                  Selected sections: <strong className="text-foreground">{acceptedCount}</strong> of{" "}
                  {SECTION_DEFINITIONS.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAllAccepted(true)}
                    className="px-2.5 py-1 rounded-lg border border-border hover:bg-muted text-[11px] font-medium"
                  >
                    Select Empty Fields Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllAccepted(false)}
                    className="px-2.5 py-1 rounded-lg border border-border hover:bg-muted text-[11px] font-medium"
                  >
                    Select All Sections
                  </button>
                </div>
              </div>

              {SECTION_DEFINITIONS.map((sec) => {
                const hasManual = hasExistingSectionValue(form, sec.key);
                const isChecked = Boolean(accepted[sec.key]);
                const val = draft[sec.key] || "";

                return (
                  <div
                    key={sec.key}
                    className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                      isChecked ? "border-accent/50 bg-accent/5" : "border-border bg-background/60 opacity-85"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-foreground">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSection(sec.key)}
                          className="rounded border-border accent-accent w-4 h-4"
                        />
                        <span>{sec.label}</span>
                      </label>
                      <div className="flex items-center gap-2">
                        {hasManual && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                            Existing content present — check to overwrite
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            isChecked
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {isChecked ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Accepted
                            </>
                          ) : (
                            "Skipped"
                          )}
                        </span>
                      </div>
                    </div>

                    {sec.kind === "input" ? (
                      <input
                        value={val}
                        onChange={(e) => setDraft((prev) => ({ ...prev, [sec.key]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground"
                      />
                    ) : (
                      <textarea
                        rows={sec.rows}
                        value={val}
                        onChange={(e) => setDraft((prev) => ({ ...prev, [sec.key]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground leading-relaxed"
                      />
                    )}
                    {sec.key === "seoTitle" && (
                      <p className="text-[10px] text-muted-foreground">{val.length} / 65 recommended characters</p>
                    )}
                    {sec.key === "seoDescription" && (
                      <p className="text-[10px] text-muted-foreground">{val.length} / 160 recommended characters</p>
                    )}
                  </div>
                );
              })}

              {accepted.seoKeywords && (
                <label className="inline-flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={alsoSyncTags}
                    onChange={(e) => setAlsoSyncTags(e.target.checked)}
                    className="rounded border-border"
                  />
                  Also merge accepted keywords into Product Tags
                </label>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-border bg-muted/20">
          <p className="text-[11px] text-muted-foreground">
            Changes apply to the form first; remember to save the product afterwards.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border font-semibold hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!generatedData || isGenerating || acceptedCount === 0}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl gradient-accent text-accent-foreground font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              Save Generated Content ({acceptedCount})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AiDescriptionModal;
