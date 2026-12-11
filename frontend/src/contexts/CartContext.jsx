import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";

const CartContext = createContext(undefined);

const GUEST_CART_KEY = "ff_guest_cart";
const SAMPLE_CART_KEY = "ff_sample_cart";

const loadGuestCart = () => {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const loadSampleCart = () => {
  try {
    const raw = localStorage.getItem(SAMPLE_CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveSampleCart = (next) => {
  try {
    localStorage.setItem(SAMPLE_CART_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failures
  }
};

export const CartProvider = ({ children }) => {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [sampleItems, setSampleItems] = useState(() => loadSampleCart());
  const [loading, setLoading] = useState(false);
  const hydrated = useRef(false);

  // Restore saved basket from MongoDB (logged-in) or localStorage + live DB lookup (guest)
  useEffect(() => {
    hydrated.current = false;
    let active = true;

    if (!user) {
      const guestRows = loadGuestCart();
      if (guestRows.length === 0) {
        setItems([]);
        hydrated.current = true;
        return;
      }

      const ids = guestRows.map((r) => r.product?.id || r.product_id).filter(Boolean);
      api
        .post("/products/lookup", { ids })
        .then((res) => {
          if (!active) return;
          const byId = new Map((res?.products || []).map((p) => [p.id, p]));
          const issueById = new Map((res?.unavailable || []).map((u) => [u.product_id, u]));

          const hydratedGuest = guestRows
            .map((row) => {
              const pid = row.product?.id || row.product_id;
              const fresh = byId.get(pid);
              const issue = issueById.get(pid);
              if (!fresh && issue?.reason === "hidden") return null;
              return {
                product: fresh || row.product,
                quantity: 1,
                area: Number(row.area) || 0,
                includeInstallation: Boolean(row.includeInstallation),
                availabilityIssue: issue?.reason || null,
                availabilityMessage: issue?.message || "",
              };
            })
            .filter(Boolean);

          setItems(hydratedGuest);
        })
        .catch(() => {
          if (active) setItems(guestRows);
        })
        .finally(() => {
          if (active) hydrated.current = true;
        });

      return () => {
        active = false;
      };
    }

    setLoading(true);
    api
      .get("/cart")
      .then((data) => {
        if (!active) return;
        const restored = (data ?? [])
          .map((row) => {
            if (!row.product) {
              if (row.availabilityIssue === "hidden") {
                return {
                  product: {
                    id: row.product_id,
                    name: "Unavailable Product",
                    category: "Removed",
                    sellingPrice: 0,
                    pricePerSqft: 0,
                    currency: "AED",
                    pricingUnit: "sqft",
                    inStock: false,
                  },
                  quantity: 1,
                  area: Number(row.area) || 0,
                  includeInstallation: Boolean(row.installation),
                  availabilityIssue: row.availabilityIssue,
                  availabilityMessage: row.availabilityMessage || "This product is no longer available.",
                };
              }
              return null;
            }
            return {
              product: row.product,
              quantity: 1,
              area: Number(row.area) || 0,
              includeInstallation: Boolean(row.installation),
              availabilityIssue: row.availabilityIssue || null,
              availabilityMessage: row.availabilityMessage || "",
            };
          })
          .filter(Boolean);

        setItems(restored);
        hydrated.current = true;
      })
      .catch(() => {
        if (active) hydrated.current = true;
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  // Persist cart changes to MongoDB (authenticated) or localStorage (guest)
  useEffect(() => {
    if (!hydrated.current) return;

    if (!user) {
      try {
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
      } catch {
        // ignore storage quota errors
      }
      return;
    }

    const payload = items.map((item) => ({
      product_id: item.product.id,
      area: item.area,
      installation: item.includeInstallation,
    }));

    api.put("/cart", { items: payload }).catch(() => {});
  }, [items, user]);

  // Revalidate current prices & availability directly against MongoDB
  const revalidateCart = useCallback(async () => {
    if (items.length === 0) return { valid: true, priceChanged: false, hasUnavailable: false };

    const ids = items.map((i) => i.product.id);
    const res = await api.post("/products/lookup", { ids });
    const byId = new Map((res?.products || []).map((p) => [p.id, p]));
    const issueById = new Map((res?.unavailable || []).map((u) => [u.product_id, u]));

    let priceChanged = false;
    let hasUnavailable = false;

    const updated = items.map((item) => {
      const fresh = byId.get(item.product.id);
      const issue = issueById.get(item.product.id);
      if (!fresh || issue) {
        hasUnavailable = true;
      }
      if (fresh) {
        const oldPrice = item.product.sellingPrice ?? item.product.pricePerSqft;
        const newPrice = fresh.sellingPrice ?? fresh.pricePerSqft;
        if (Number(oldPrice) !== Number(newPrice)) {
          priceChanged = true;
        }
      }
      return {
        ...item,
        product: fresh || item.product,
        availabilityIssue: issue?.reason || null,
        availabilityMessage: issue?.message || "",
      };
    });

    setItems(updated);
    return {
      valid: !hasUnavailable,
      priceChanged,
      hasUnavailable,
    };
  }, [items]);

  const addToCart = useCallback((product, area, includeInstallation) => {
    if (!product?.inStock || product.availabilityStatus === "Out of Stock" || product.isDiscontinued) {
      return false;
    }
    setItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? {
                ...i,
                product,
                area: i.area + area,
                availabilityIssue: null,
                availabilityMessage: "",
              }
            : i
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          area,
          includeInstallation,
          availabilityIssue: null,
          availabilityMessage: "",
        },
      ];
    });
    return true;
  }, []);

  const removeFromCart = useCallback((productId) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const updateQuantity = useCallback((productId, area) => {
    setItems((prev) =>
      prev.map((i) =>
        i.product.id === productId
          ? {
              ...i,
              area,
            }
          : i
      )
    );
  }, []);

  const toggleInstallation = useCallback((productId) => {
    setItems((prev) =>
      prev.map((i) =>
        i.product.id === productId
          ? {
              ...i,
              includeInstallation: !i.includeInstallation,
            }
          : i
      )
    );
  }, []);

  const addToSampleCart = useCallback((product, variantLabel = "") => {
    if (!product?.id) return;
    setSampleItems((prev) => {
      const normalizedVariant = String(variantLabel || "").trim();
      const exists = prev.some(
        (s) => s.product?.id === product.id && (s.variantLabel || "") === normalizedVariant
      );
      if (exists) return prev;
      const next = [
        ...prev,
        {
          id: `${product.id}${normalizedVariant ? `::${normalizedVariant}` : ""}`,
          product,
          variantLabel: normalizedVariant,
          addedAt: new Date().toISOString(),
        },
      ];
      saveSampleCart(next);
      return next;
    });
  }, []);

  const removeFromSampleCart = useCallback((sampleIdOrProductId) => {
    setSampleItems((prev) => {
      const next = prev.filter(
        (s) => s.id !== sampleIdOrProductId && s.product?.id !== sampleIdOrProductId
      );
      saveSampleCart(next);
      return next;
    });
  }, []);

  const clearSampleCart = useCallback(() => {
    setSampleItems([]);
    try {
      localStorage.removeItem(SAMPLE_CART_KEY);
    } catch {
      // ignore
    }
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    if (user) {
      api.delete("/cart").catch(() => {});
    } else {
      localStorage.removeItem(GUEST_CART_KEY);
    }
  }, [user]);

  const totalItems = items.length + sampleItems.length;
  const hasUnavailableItems = items.some((i) => Boolean(i.availabilityIssue));

  const totalPrice = items.reduce((sum, item) => {
    const unitPrice = item.product.sellingPrice ?? item.product.pricePerSqft ?? 0;
    const installRate = item.product.installationPrice ?? 25;
    const installCost = item.includeInstallation ? item.area * installRate : 0;
    return sum + unitPrice * item.area + installCost;
  }, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        sampleItems,
        loading,
        addToCart,
        addToSampleCart,
        removeFromCart,
        removeFromSampleCart,
        updateQuantity,
        toggleInstallation,
        clearCart,
        clearSampleCart,
        revalidateCart,
        totalItems,
        totalPrice,
        hasUnavailableItems,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartProvider");
  return context;
};
