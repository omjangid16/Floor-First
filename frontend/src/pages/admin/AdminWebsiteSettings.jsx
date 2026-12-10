import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  Phone,
  Save,
  Settings,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";
import { setCachedWebsiteSettings } from "@/hooks/useWebsiteSettings";
import { useToast } from "@/hooks/use-toast";
import {
  DEFAULT_CONTACT_INFORMATION,
  buildWhatsAppUrl,
  formatWhatsAppDisplayNumber,
  normalizeCountryCodeInput,
} from "@/lib/whatsapp";

const COUNTRY_CODE_PRESETS = [
  { code: "+91", label: "+91 (India)" },
  { code: "+971", label: "+971 (UAE)" },
  { code: "+966", label: "+966 (Saudi Arabia)" },
  { code: "+974", label: "+974 (Qatar)" },
  { code: "+965", label: "+965 (Kuwait)" },
  { code: "+968", label: "+968 (Oman)" },
  { code: "+973", label: "+973 (Bahrain)" },
  { code: "+44", label: "+44 (UK)" },
  { code: "+1", label: "+1 (US / Canada)" },
];

const COUNTRY_CODE_REGEX = /^\+\d{1,4}$/;
const WHATSAPP_NUMBER_REGEX = /^\d{7,15}$/;
const MAX_MESSAGE_LENGTH = 1000;

const validateForm = (values) => {
  const nextErrors = {};
  const normalizedCode = normalizeCountryCodeInput(values.whatsappCountryCode);
  const cleanNumber = String(values.whatsappNumber || "").trim();
  const cleanMsg = String(values.defaultEnquiryMessage || "").trim();

  if (!normalizedCode || !COUNTRY_CODE_REGEX.test(normalizedCode)) {
    nextErrors.whatsappCountryCode =
      "Enter a valid country code starting with + followed by 1 to 4 digits (e.g. +91).";
  }

  if (!cleanNumber || !WHATSAPP_NUMBER_REGEX.test(cleanNumber)) {
    nextErrors.whatsappNumber =
      "Enter a valid WhatsApp number with 7 to 15 digits only (no spaces or symbols).";
  }

  if (!cleanMsg) {
    nextErrors.defaultEnquiryMessage = "Default enquiry message cannot be empty.";
  } else if (cleanMsg.length > MAX_MESSAGE_LENGTH) {
    nextErrors.defaultEnquiryMessage = `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`;
  }

  return nextErrors;
};

const AdminWebsiteSettings = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [form, setForm] = useState(DEFAULT_CONTACT_INFORMATION);
  const [fieldErrors, setFieldErrors] = useState({});
  const [statusBanner, setStatusBanner] = useState(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-website-settings"],
    queryFn: () => adminApi.getWebsiteSettings(),
  });

  useEffect(() => {
    const incoming = data?.contactInformation;
    if (!incoming) return;
    setForm({
      whatsappCountryCode:
        incoming.whatsappCountryCode || DEFAULT_CONTACT_INFORMATION.whatsappCountryCode,
      whatsappNumber: incoming.whatsappNumber || DEFAULT_CONTACT_INFORMATION.whatsappNumber,
      defaultEnquiryMessage:
        incoming.defaultEnquiryMessage || DEFAULT_CONTACT_INFORMATION.defaultEnquiryMessage,
    });
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: (payload) => adminApi.updateContactSettings(payload),
    onSuccess: (res) => {
      const saved = res?.contactInformation;
      if (saved) {
        setForm({
          whatsappCountryCode: saved.whatsappCountryCode,
          whatsappNumber: saved.whatsappNumber,
          defaultEnquiryMessage: saved.defaultEnquiryMessage,
        });
        setCachedWebsiteSettings(saved);
      }
      setFieldErrors({});
      setStatusBanner({
        type: "success",
        message: res?.message || "Contact information settings saved successfully.",
      });
      toast({
        title: "Settings Saved",
        description: res?.message || "Contact information settings updated.",
      });
      queryClient.invalidateQueries({ queryKey: ["admin-website-settings"] });
      queryClient.invalidateQueries({ queryKey: ["website-settings"] });
    },
    onError: (err) => {
      const serverErrors = {};
      if (Array.isArray(err?.data?.errors)) {
        err.data.errors.forEach((item) => {
          if (item?.field && item?.message) {
            serverErrors[item.field] = item.message;
          }
        });
      }
      if (Object.keys(serverErrors).length > 0) {
        setFieldErrors(serverErrors);
      }
      const message = err?.message || "Failed to save website contact settings.";
      setStatusBanner({ type: "error", message });
      toast({
        title: "Save Failed",
        description: message,
        variant: "destructive",
      });
    },
  });

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (statusBanner) setStatusBanner(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const errors = validateForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstErr = Object.values(errors)[0];
      setStatusBanner({ type: "error", message: firstErr });
      toast({
        title: "Validation Error",
        description: firstErr,
        variant: "destructive",
      });
      return;
    }

    const payload = {
      whatsappCountryCode: normalizeCountryCodeInput(form.whatsappCountryCode),
      whatsappNumber: String(form.whatsappNumber || "").trim(),
      defaultEnquiryMessage: String(form.defaultEnquiryMessage || "").trim(),
    };
    saveMutation.mutate(payload);
  };

  const previewUrl = buildWhatsAppUrl(form);
  const previewDisplayNumber = formatWhatsAppDisplayNumber(form);
  const matchingPreset = COUNTRY_CODE_PRESETS.some((p) => p.code === form.whatsappCountryCode)
    ? form.whatsappCountryCode
    : "";

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Page Overview Banner */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-foreground">Website Settings</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Manage global storefront configuration and customer contact channels stored in MongoDB.
            </p>
          </div>
        </div>
        {data?.updatedAt && (
          <p className="text-[11px] text-muted-foreground shrink-0">
            Last updated: {new Date(data.updatedAt).toLocaleString()}
          </p>
        )}
      </div>

      {isError && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 flex items-center justify-between gap-3 text-sm text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Unable to load saved website settings. Showing defaults.</span>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1.5 rounded-xl bg-background border border-border text-xs font-semibold text-foreground hover:bg-muted"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Contact Information Section */}
        <section
          aria-labelledby="contact-info-heading"
          className="lg:col-span-7 bg-card rounded-2xl border border-border p-5 sm:p-6 shadow-sm"
        >
          <div className="flex items-center gap-2.5 pb-4 border-b border-border/70">
            <div className="w-8 h-8 rounded-lg bg-[#25D366]/10 text-[#25D366] flex items-center justify-center shrink-0">
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <h3 id="contact-info-heading" className="text-sm sm:text-base font-bold text-foreground">
                Contact Information
              </h3>
              <p className="text-xs text-muted-foreground">
                Configure your WhatsApp number and default enquiry message for public website links.
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              Loading contact information settings...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
              {statusBanner && (
                <div
                  role="status"
                  className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                    statusBanner.type === "success"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                      : "border-destructive/40 bg-destructive/10 text-destructive"
                  }`}
                >
                  {statusBanner.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{statusBanner.message}</span>
                </div>
              )}

              {/* WhatsApp Country Code & Number */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="whatsappCountryCode"
                    className="block text-xs font-semibold text-foreground mb-1.5"
                  >
                    WhatsApp Country Code
                  </label>
                  <div className="space-y-2">
                    <input
                      id="whatsappCountryCode"
                      name="whatsappCountryCode"
                      type="text"
                      value={form.whatsappCountryCode}
                      onChange={(e) => handleFieldChange("whatsappCountryCode", e.target.value)}
                      placeholder="+91"
                      className={`w-full h-10 px-3.5 rounded-xl bg-muted/60 border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/30 ${
                        fieldErrors.whatsappCountryCode ? "border-destructive" : "border-border"
                      }`}
                    />
                    <select
                      aria-label="Quick country code presets"
                      value={matchingPreset}
                      onChange={(e) => {
                        if (e.target.value) handleFieldChange("whatsappCountryCode", e.target.value);
                      }}
                      className="w-full h-9 px-3 rounded-xl bg-background border border-border text-xs text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/30"
                    >
                      <option value="">Choose preset code...</option>
                      {COUNTRY_CODE_PRESETS.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {fieldErrors.whatsappCountryCode && (
                    <p className="text-[11px] text-destructive mt-1">
                      {fieldErrors.whatsappCountryCode}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-7">
                  <label
                    htmlFor="whatsappNumber"
                    className="block text-xs font-semibold text-foreground mb-1.5"
                  >
                    WhatsApp Number
                  </label>
                  <input
                    id="whatsappNumber"
                    name="whatsappNumber"
                    type="tel"
                    inputMode="numeric"
                    value={form.whatsappNumber}
                    onChange={(e) => handleFieldChange("whatsappNumber", e.target.value)}
                    placeholder="9876543210"
                    className={`w-full h-10 px-3.5 rounded-xl bg-muted/60 border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/30 ${
                      fieldErrors.whatsappNumber ? "border-destructive" : "border-border"
                    }`}
                  />
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    Enter 7 to 15 digits without spaces, dashes, or leading zeros.
                  </p>
                  {fieldErrors.whatsappNumber && (
                    <p className="text-[11px] text-destructive mt-1">{fieldErrors.whatsappNumber}</p>
                  )}
                </div>
              </div>

              {/* Default Enquiry Message */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="defaultEnquiryMessage"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Default Enquiry Message
                  </label>
                  <span className="text-[11px] text-muted-foreground">
                    {form.defaultEnquiryMessage.length}/{MAX_MESSAGE_LENGTH}
                  </span>
                </div>
                <textarea
                  id="defaultEnquiryMessage"
                  name="defaultEnquiryMessage"
                  rows={4}
                  value={form.defaultEnquiryMessage}
                  onChange={(e) => handleFieldChange("defaultEnquiryMessage", e.target.value)}
                  placeholder="Hello! I am interested in your flooring products. Please share more details."
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-muted/60 border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/30 resize-y ${
                    fieldErrors.defaultEnquiryMessage ? "border-destructive" : "border-border"
                  }`}
                />
                {fieldErrors.defaultEnquiryMessage && (
                  <p className="text-[11px] text-destructive mt-1">
                    {fieldErrors.defaultEnquiryMessage}
                  </p>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-border/60">
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-accent text-accent-foreground text-xs sm:text-sm font-semibold shadow-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {saveMutation.isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Live WhatsApp Enquiry Preview */}
        <aside className="lg:col-span-5 bg-card rounded-2xl border border-border p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#25D366]/10 text-[#25D366] flex items-center justify-center">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">Live WhatsApp Preview</h4>
              <p className="text-[11px] text-muted-foreground">
                Public enquiry link generated from your contact settings
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                Combined WhatsApp Number
              </span>
              <p className="text-sm font-bold text-foreground mt-0.5">{previewDisplayNumber}</p>
            </div>

            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                Prefilled Customer Message
              </span>
              <div className="mt-1 rounded-xl bg-[#25D366]/10 border border-[#25D366]/20 px-3 py-2 text-xs text-foreground whitespace-pre-wrap">
                {form.defaultEnquiryMessage || DEFAULT_CONTACT_INFORMATION.defaultEnquiryMessage}
              </div>
            </div>

            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                Generated Link
              </span>
              <p className="mt-1 text-[11px] font-mono text-muted-foreground break-all bg-background rounded-lg border border-border px-2.5 py-1.5">
                {previewUrl}
              </p>
            </div>
          </div>

          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Test WhatsApp Link
          </a>
        </aside>
      </div>
    </div>
  );
};

export default AdminWebsiteSettings;
