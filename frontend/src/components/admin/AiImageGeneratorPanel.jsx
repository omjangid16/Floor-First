import { useState } from "react";
import {
  Sparkles,
  RefreshCw,
  Star,
  Trash2,
  Check,
  Eye,
  X,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  Loader2,
} from "lucide-react";

const AiImageGeneratorPanel = ({
  productContext,
  hasRequiredFields,
  onMissingFields,
  existingImagesCount,
  onGenerateBatch,
  onRegenerateSingle,
  onCleanupUnused,
  onApplySelectedImages,
  currentSwatchUrl,
}) => {
  const [imageCount, setImageCount] = useState(5);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  const [regeneratingKey, setRegeneratingKey] = useState("");
  const [stagedImages, setStagedImages] = useState([]);
  const [selectedMap, setSelectedMap] = useState({});
  const [mainKey, setMainKey] = useState("main");
  const [applyTextureAsSwatch, setApplyTextureAsSwatch] = useState(!currentSwatchUrl);
  const [replaceExistingGallery, setReplaceExistingGallery] = useState(existingImagesCount === 0);
  const [errorMsg, setErrorMsg] = useState("");
  const [previewItem, setPreviewItem] = useState(null);
  const [discardedUrls, setDiscardedUrls] = useState([]);

  const handleRequestGenerateClick = () => {
    if (!hasRequiredFields) {
      onMissingFields();
      return;
    }
    setErrorMsg("");
    setShowConfirmModal(true);
  };

  const runBatchGeneration = async () => {
    setShowConfirmModal(false);
    setErrorMsg("");
    setIsGeneratingBatch(true);

    // Clean up any unattached temporary images from a previous cancelled staging batch
    const prevUrls = stagedImages.map((img) => img.url).filter(Boolean);
    try {
      const res = await onGenerateBatch(imageCount);
      const list = Array.isArray(res?.images) ? res.images : [];
      setStagedImages(list);

      const nextSelected = {};
      let firstReadyKey = "";
      list.forEach((item) => {
        const isReady = item.status === "ready" && Boolean(item.url);
        nextSelected[item.variationKey] = isReady;
        if (isReady && !firstReadyKey) firstReadyKey = item.variationKey;
      });
      setSelectedMap(nextSelected);
      setMainKey(nextSelected.main ? "main" : firstReadyKey);

      if (prevUrls.length > 0) {
        onCleanupUnused(prevUrls).catch(() => {});
      }
    } catch (err) {
      setErrorMsg(err?.message || "Failed to generate AI product images.");
    } finally {
      setIsGeneratingBatch(false);
    }
  };

  const handleRegenerateOne = async (variationKey) => {
    if (isGeneratingBatch || regeneratingKey) return;
    setErrorMsg("");
    setRegeneratingKey(variationKey);

    const existingItem = stagedImages.find((img) => img.variationKey === variationKey);
    const oldUrl = existingItem?.url || "";
    const mainRefItem = stagedImages.find(
      (img) => img.variationKey === (mainKey || "main") && img.status === "ready" && img.url
    );
    const referenceUrl =
      variationKey !== "main" ? mainRefItem?.url || "" : "";

    try {
      const res = await onRegenerateSingle(variationKey, referenceUrl);
      if (res?.image) {
        setStagedImages((prev) =>
          prev.map((item) => (item.variationKey === variationKey ? res.image : item))
        );
        setSelectedMap((prev) => ({ ...prev, [variationKey]: true }));
        if (!mainKey) setMainKey(variationKey);
        if (oldUrl && oldUrl !== res.image.url) {
          onCleanupUnused([oldUrl]).catch(() => {});
        }
      }
    } catch (err) {
      setErrorMsg(err?.message || "Failed to regenerate this image variation.");
    } finally {
      setRegeneratingKey("");
    }
  };

  const handleMoveStaged = (idx, dir) => {
    setStagedImages((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleRemoveStaged = (variationKey) => {
    const target = stagedImages.find((img) => img.variationKey === variationKey);
    if (target?.url) {
      setDiscardedUrls((prev) => [...prev, target.url]);
      onCleanupUnused([target.url]).catch(() => {});
    }
    setStagedImages((prev) => prev.filter((img) => img.variationKey !== variationKey));
    setSelectedMap((prev) => {
      const copy = { ...prev };
      delete copy[variationKey];
      return copy;
    });
    if (mainKey === variationKey) {
      const fallback = stagedImages.find(
        (img) => img.variationKey !== variationKey && img.status === "ready" && img.url
      );
      setMainKey(fallback?.variationKey || "");
    }
  };

  const selectedList = stagedImages.filter(
    (img) => selectedMap[img.variationKey] && img.status === "ready" && img.url
  );

  const handleApplyToProduct = () => {
    if (selectedList.length === 0) return;

    const chosenUrls = new Set(selectedList.map((i) => i.url));
    const unselectedUrls = [
      ...discardedUrls,
      ...stagedImages.filter((i) => i.url && !chosenUrls.has(i.url)).map((i) => i.url),
    ];
    if (unselectedUrls.length > 0) {
      onCleanupUnused(unselectedUrls).catch(() => {});
    }

    const effectiveMainKey = chosenUrls.has(
      stagedImages.find((i) => i.variationKey === mainKey)?.url
    )
      ? mainKey
      : selectedList[0].variationKey;

    const textureItem = selectedList.find((i) => i.variationKey === "texture");

    onApplySelectedImages({
      images: selectedList.map((item, idx) => ({
        url: item.url,
        alt: item.alt || productContext?.name || "AI generated product image",
        isPrimary: item.variationKey === effectiveMainKey,
        sortOrder: idx,
        kind: item.kind || "gallery",
      })),
      replaceExisting: replaceExistingGallery,
      swatchUrl: applyTextureAsSwatch && textureItem ? textureItem.url : "",
    });

    setStagedImages([]);
    setSelectedMap({});
    setDiscardedUrls([]);
  };

  const handleDiscardAll = () => {
    const urls = stagedImages.map((i) => i.url).filter(Boolean);
    if (urls.length > 0) {
      onCleanupUnused(urls).catch(() => {});
    }
    setStagedImages([]);
    setSelectedMap({});
    setErrorMsg("");
  };

  return (
    <div className="rounded-2xl border border-border bg-muted/25 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-accent" />
            AI Product Image Studio
          </h4>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Generates 1–5 visually consistent photos (Main, Interior Room, Macro Texture, Alt Room, Lifestyle) anchored to your product specs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={imageCount}
            onChange={(e) => setImageCount(Number(e.target.value))}
            disabled={isGeneratingBatch || Boolean(regeneratingKey)}
            className="px-3 py-2 rounded-xl border border-border bg-background text-xs font-medium"
            aria-label="Number of AI image variations"
          >
            <option value={5}>5 Images (Full Suite)</option>
            <option value={4}>4 Images</option>
            <option value={3}>3 Images</option>
            <option value={2}>2 Images</option>
            <option value={1}>1 Image (Main Only)</option>
          </select>

          <button
            type="button"
            disabled={isGeneratingBatch || Boolean(regeneratingKey)}
            onClick={handleRequestGenerateClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl gradient-accent text-accent-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {isGeneratingBatch ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {isGeneratingBatch ? "Generating Images..." : "Generate Product Images ✨"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 flex items-start gap-2 text-destructive text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{errorMsg}</p>
        </div>
      )}

      {isGeneratingBatch && (
        <div className="rounded-xl border border-border bg-background p-5 flex items-center gap-3">
          <Loader2 className="w-5 h-5 animate-spin text-accent shrink-0" />
          <div>
            <p className="font-semibold text-foreground text-xs">
              Generating {imageCount} consistent flooring {imageCount === 1 ? "photograph" : "photographs"}…
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Creating the studio main image first, then matching room & texture variations. Nothing is saved to your product until you approve below.
            </p>
          </div>
        </div>
      )}

      {/* Staged Generated Images Preview & Approval Grid */}
      {stagedImages.length > 0 && !isGeneratingBatch && (
        <div className="space-y-4 pt-2 border-t border-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-foreground">
              Preview & Select Generated Images ({selectedList.length} selected)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRequestGenerateClick}
                disabled={Boolean(regeneratingKey)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-background hover:bg-muted text-[11px] font-semibold disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" /> Regenerate All
              </button>
              <button
                type="button"
                onClick={handleDiscardAll}
                className="px-3 py-1.5 rounded-xl border border-border text-destructive hover:bg-destructive/10 text-[11px] font-semibold"
              >
                Discard Drafts
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stagedImages.map((img, idx) => {
              const isSelected = Boolean(selectedMap[img.variationKey]);
              const isMain = mainKey === img.variationKey;
              const isBusy = regeneratingKey === img.variationKey;
              const isReady = img.status === "ready" && Boolean(img.url);

              return (
                <div
                  key={img.variationKey}
                  className={`rounded-xl border p-3 bg-background space-y-2.5 transition-all ${
                    isMain && isSelected
                      ? "border-accent ring-1 ring-accent/30"
                      : isSelected
                      ? "border-foreground/30"
                      : "border-border opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-[11px] text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!isReady}
                        checked={isSelected}
                        onChange={() =>
                          setSelectedMap((prev) => ({
                            ...prev,
                            [img.variationKey]: !prev[img.variationKey],
                          }))
                        }
                        className="rounded border-border"
                      />
                      <span className="truncate">
                        {img.order}. {img.label}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveStaged(img.variationKey)}
                      className="p-1 rounded text-destructive hover:bg-destructive/10"
                      title="Remove generated image"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="relative aspect-square rounded-lg overflow-hidden border border-border bg-muted flex items-center justify-center">
                    {isBusy ? (
                      <div className="flex flex-col items-center gap-2 text-muted-foreground">
                        <Loader2 className="w-5 h-5 animate-spin text-accent" />
                        <span className="text-[10px]">Regenerating…</span>
                      </div>
                    ) : isReady ? (
                      <>
                        <img
                          src={img.url}
                          alt={img.alt}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPreviewItem(img)}
                          className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/65 text-white hover:bg-black/80"
                          title="Zoom preview"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {isMain && isSelected && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-accent text-accent-foreground text-[10px] font-bold">
                            Main Image
                          </span>
                        )}
                      </>
                    ) : (
                      <div className="p-3 text-center space-y-1">
                        <p className="text-[11px] font-semibold text-destructive">Generation Failed</p>
                        <p className="text-[10px] text-muted-foreground">{img.error || "Retry slot"}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      disabled={!isReady || !isSelected}
                      onClick={() => setMainKey(img.variationKey)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 ${
                        isMain && isSelected
                          ? "bg-accent text-accent-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Star className="w-2.5 h-2.5" />
                      {isMain && isSelected ? "Main" : "Set Main"}
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(regeneratingKey)}
                      onClick={() => handleRegenerateOne(img.variationKey)}
                      className="px-2 py-1 rounded-lg border border-border text-[10px] font-semibold hover:bg-muted inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${isBusy ? "animate-spin" : ""}`} />
                      Regenerate
                    </button>

                    <div className="ml-auto flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveStaged(idx, -1)}
                        className="p-1 rounded hover:bg-muted disabled:opacity-30"
                        title="Move earlier"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === stagedImages.length - 1}
                        onClick={() => handleMoveStaged(idx, 1)}
                        className="p-1 rounded hover:bg-muted disabled:opacity-30"
                        title="Move later"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
              {existingImagesCount > 0 && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceExistingGallery}
                    onChange={(e) => setReplaceExistingGallery(e.target.checked)}
                    className="rounded border-border"
                  />
                  Replace current gallery images ({existingImagesCount})
                </label>
              )}
              {selectedList.some((i) => i.variationKey === "texture") && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyTextureAsSwatch}
                    onChange={(e) => setApplyTextureAsSwatch(e.target.checked)}
                    className="rounded border-border"
                  />
                  Also set Close-up Texture as Swatch URL
                </label>
              )}
            </div>

            <button
              type="button"
              disabled={selectedList.length === 0 || Boolean(regeneratingKey)}
              onClick={handleApplyToProduct}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              Save Selected Images ({selectedList.length})
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Modal before hitting paid Image Generation */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-foreground">
                  Generate {imageCount} AI Product {imageCount === 1 ? "Image" : "Images"}?
                </h4>
                <p className="text-muted-foreground mt-1 leading-relaxed">
                  This will call the AI image provider to create {imageCount} consistent{" "}
                  {imageCount === 1 ? "image" : "images"} for{" "}
                  <strong className="text-foreground">{productContext?.name || "this product"}</strong> (
                  {productContext?.category}).
                </p>
                <p className="text-[11px] text-muted-foreground mt-2">
                  Generated images appear in a staging preview first so you can review, regenerate individual angles, select your main image, and save.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-xl border border-border font-semibold hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={runBatchGeneration}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl gradient-accent text-accent-foreground font-semibold hover:opacity-90"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate {imageCount} {imageCount === 1 ? "Image" : "Images"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zoom Lightbox Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-card border border-border rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <div>
                <p className="text-xs font-bold text-foreground">
                  {previewItem.order}. {previewItem.label}
                </p>
                <p className="text-[11px] text-muted-foreground">{previewItem.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewItem.url}
              alt={previewItem.alt}
              className="w-full max-h-[75vh] object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default AiImageGeneratorPanel;
