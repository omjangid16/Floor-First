import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Trash2,
  Plus,
  Minus,
  ArrowLeft,
  ShoppingBag,
  CreditCard,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Package,
} from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import api from "@/lib/api";
import { resolveProductImage, formatProductPrice } from "@/hooks/useCatalog";

const Cart = () => {
  const {
    items,
    sampleItems,
    removeFromCart,
    removeFromSampleCart,
    updateQuantity,
    toggleInstallation,
    clearCart,
    revalidateCart,
    totalPrice,
    hasUnavailableItems,
  } = useCart();
  const { user } = useAuth();
  const { toast } = useToast();
  const [step, setStep] = useState("cart");
  const [submitting, setSubmitting] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [confirmedOrderNumber, setConfirmedOrderNumber] = useState("");
  const [formData, setFormData] = useState({
    name: user?.fullName || user?.user_metadata?.full_name || "",
    email: user?.email || "",
    phone: user?.phone || user?.user_metadata?.phone || "",
    address: "",
    city: "Dubai",
    notes: "",
  });

  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        name: prev.name || user.fullName || user.user_metadata?.full_name || "",
        email: prev.email || user.email || "",
        phone: prev.phone || user.phone || user.user_metadata?.phone || "",
      }));
    }
  }, [user]);

  const handleProceedToCheckout = async () => {
    setCheckingOut(true);
    try {
      const check = await revalidateCart();
      if (check.priceChanged) {
        toast({
          title: "Prices Updated",
          description: "One or more item prices changed in our catalog. Your cart totals have been updated.",
        });
      }
      if (!check.valid) {
        toast({
          title: "Unavailable items in cart",
          description: "Please remove out-of-stock or discontinued items before proceeding to checkout.",
          variant: "destructive",
        });
        return;
      }
      setStep("details");
    } catch (err) {
      toast({
        title: "Could not verify cart",
        description: err.message || "Please try again.",
        variant: "destructive",
      });
    } finally {
      setCheckingOut(false);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const check = await revalidateCart();
      if (!check.valid) {
        toast({
          title: "Item Availability Changed",
          description: "An item in your cart became unavailable. Please review your cart.",
          variant: "destructive",
        });
        setStep("cart");
        setSubmitting(false);
        return;
      }

      if (user) {
        const orderData = await api.post("/orders", {
          items: items.map((i) => ({
            product_id: i.product.id,
            product_name: i.product.name,
            image: i.product.thumbnail || i.product.image || "",
            area: i.area,
            quantity: i.quantity || 1,
            installation: i.includeInstallation,
          })),
          shippingAddress: {
            recipient_name: formData.name,
            phone: formData.phone,
            line1: formData.address,
            city: formData.city,
          },
          customerInfo: {
            name: formData.name,
            email: formData.email,
            phone: formData.phone,
          },
          notes: formData.notes,
        });

        if (orderData?.orderNumber) {
          setConfirmedOrderNumber(orderData.orderNumber);
        }
      }

      clearCart();
      setStep("confirmation");
    } catch (error) {
      await revalidateCart().catch(() => {});
      toast({
        title: "Could not place order",
        description: error.message || "Failed to submit your order. Please check item availability.",
        variant: "destructive",
      });
      if (error.status === 400 || error.status === 409) {
        setStep("cart");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "confirmation") {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-center max-w-md mx-auto px-4"
        >
          <div className="w-20 h-20 rounded-full gradient-accent flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-accent-foreground" />
          </div>
          <h1 className="text-3xl font-display font-bold text-foreground mb-3">
            Order Confirmed!
          </h1>
          <p className="text-muted-foreground font-body mb-2">
            Order #{confirmedOrderNumber || `FF-2026-${Math.floor(Math.random() * 9000 + 1000)}`}
          </p>
          <p className="text-muted-foreground font-body mb-8">
            Our team will contact you within 24 hours to schedule installation and finalize details.
          </p>
          <Link
            to="/products"
            className="gradient-accent text-accent-foreground px-8 py-3.5 rounded-lg font-body font-bold inline-block hover:opacity-90 transition-opacity"
          >
            Continue Shopping
          </Link>
        </motion.div>
      </main>
    );
  }

  if (items.length === 0 && sampleItems.length === 0) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <ShoppingBag className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
          <h1 className="text-3xl font-display font-bold text-foreground mb-3">
            Your Cart is Empty
          </h1>
          <p className="text-muted-foreground font-body mb-6">
            Browse our premium flooring collection to get started.
          </p>
          <Link
            to="/products"
            className="gradient-accent text-accent-foreground px-8 py-3.5 rounded-lg font-body font-bold inline-block hover:opacity-90 transition-opacity"
          >
            Browse Products
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="container-luxury py-8 lg:py-12">
        <Link
          to="/products"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground font-body text-sm transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Continue Shopping
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground">
            {step === "cart" ? "Shopping Cart" : "Checkout Details"}
          </h1>
          {step === "cart" && (
            <button
              onClick={() => revalidateCart()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh Prices &amp; Stock
            </button>
          )}
        </div>

        {hasUnavailableItems && step === "cart" && (
          <div className="mb-6 rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
            <p className="text-sm text-destructive font-medium">
              Some items in your cart are out of stock, discontinued, or no longer available. Remove them to proceed with checkout.
            </p>
          </div>
        )}

        {step === "cart" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-4">
              {items.map((item) => {
                const { price: unitPrice, unit, currency } = formatProductPrice(item.product);
                const installRate = item.product.installationPrice ?? 25;
                const isUnavailable = Boolean(item.availabilityIssue);

                return (
                  <motion.div
                    key={item.product.id}
                    layout
                    className={`bg-card rounded-xl border p-6 shadow-luxury ${
                      isUnavailable ? "border-destructive/50 bg-destructive/5" : "border-border"
                    }`}
                  >
                    <div className="flex gap-4">
                      <div className="w-24 h-24 rounded-lg bg-secondary shrink-0 overflow-hidden">
                        <img
                          src={resolveProductImage(item.product)}
                          alt={item.product.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between">
                          <div>
                            <p className="text-xs text-accent font-body font-bold uppercase">
                              {item.product.category}
                              {item.product.sku && (
                                <span className="text-muted-foreground ml-2 font-mono">
                                  ({item.product.sku})
                                </span>
                              )}
                            </p>
                            <Link
                              to={`/products/${item.product.id}`}
                              className="font-display font-bold text-foreground hover:text-accent transition-colors"
                            >
                              {item.product.name}
                            </Link>
                            {isUnavailable && (
                              <p className="text-xs font-semibold text-destructive mt-1">
                                {item.availabilityMessage || "Currently unavailable"}
                              </p>
                            )}
                          </div>
                          <button
                            onClick={() => removeFromCart(item.product.id)}
                            className="p-2 text-muted-foreground hover:text-destructive transition-colors"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-4">
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground font-body">Qty:</span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() =>
                                  updateQuantity(item.product.id, Math.max(5, item.area - 5))
                                }
                                className="w-7 h-7 rounded bg-secondary flex items-center justify-center hover:bg-sand-dark transition-colors"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-20 text-center font-body font-semibold text-foreground text-sm">
                                {item.area} {unit}
                              </span>
                              <button
                                onClick={() => updateQuantity(item.product.id, item.area + 5)}
                                className="w-7 h-7 rounded bg-secondary flex items-center justify-center hover:bg-sand-dark transition-colors"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.includeInstallation}
                              onChange={() => toggleInstallation(item.product.id)}
                              className="w-4 h-4 accent-burnt-orange"
                            />
                            <span className="text-sm font-body text-muted-foreground">
                              Installation (+{currency} {installRate}/{unit})
                            </span>
                          </label>

                          <div className="ml-auto">
                            <span className="font-display font-bold text-foreground">
                              {currency}{" "}
                              {(
                                unitPrice * item.area +
                                (item.includeInstallation ? item.area * installRate : 0)
                              ).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}

              {sampleItems.length > 0 && (
                <div className="bg-card rounded-xl border border-border p-6 shadow-luxury space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-accent" />
                      <h2 className="font-display font-bold text-foreground text-base">
                        Sample Cart ({sampleItems.length})
                      </h2>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-accent/10 text-accent">
                      Complimentary Material Samples
                    </span>
                  </div>
                  <div className="divide-y divide-border">
                    {sampleItems.map((sample) => (
                      <div
                        key={sample.id || sample.product?.id}
                        className="py-3 first:pt-0 last:pb-0 flex items-center gap-4"
                      >
                        <div className="w-16 h-16 rounded-lg bg-secondary shrink-0 overflow-hidden">
                          <img
                            src={resolveProductImage(sample.product)}
                            alt={sample.product?.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <Link
                            to={`/products/${sample.product?.id}`}
                            className="font-display font-bold text-sm text-foreground hover:text-accent transition-colors block truncate"
                          >
                            {sample.product?.websiteDisplayName || sample.product?.name}
                          </Link>
                          <p className="text-xs text-muted-foreground font-body">
                            {sample.product?.category}
                            {sample.variantLabel ? ` · ${sample.variantLabel}` : ""}
                          </p>
                        </div>
                        <button
                          onClick={() => removeFromSampleCart(sample.id || sample.product?.id)}
                          className="p-2 text-muted-foreground hover:text-destructive transition-colors"
                          aria-label="Remove sample item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Order Summary */}
            {items.length > 0 ? (
            <div className="bg-card rounded-xl border border-border p-6 shadow-luxury h-fit sticky top-28">
              <h3 className="font-display font-bold text-foreground text-lg mb-4">
                Order Summary
              </h3>

              <div className="space-y-3 mb-6">
                {items.map((item) => {
                  const { price: unitPrice, unit, currency } = formatProductPrice(item.product);
                  return (
                    <div
                      key={item.product.id}
                      className="flex justify-between text-sm font-body"
                    >
                      <span className="text-muted-foreground">
                        {item.product.name} ({item.area} {unit})
                      </span>
                      <span className="text-foreground">
                        {currency} {(unitPrice * item.area).toLocaleString()}
                      </span>
                    </div>
                  );
                })}
                {items.some((i) => i.includeInstallation) && (
                  <div className="flex justify-between text-sm font-body">
                    <span className="text-muted-foreground">Installation</span>
                    <span className="text-foreground">
                      AED{" "}
                      {items
                        .filter((i) => i.includeInstallation)
                        .reduce(
                          (sum, i) => sum + i.area * (i.product.installationPrice ?? 25),
                          0
                        )
                        .toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              <div className="border-t border-border pt-4 mb-6">
                <div className="flex justify-between font-display font-bold text-lg text-foreground">
                  <span>Total</span>
                  <span>AED {totalPrice.toLocaleString()}</span>
                </div>
                <p className="text-xs text-muted-foreground font-body mt-1">
                  VAT inclusive · Prices verified at checkout
                </p>
              </div>

              <button
                disabled={hasUnavailableItems || checkingOut}
                onClick={handleProceedToCheckout}
                className="w-full gradient-accent text-accent-foreground py-3.5 rounded-lg font-body font-bold hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {checkingOut ? "Verifying Availability..." : "Proceed to Checkout"}
              </button>
            </div>
            ) : (
            <div className="bg-card rounded-xl border border-border p-6 shadow-luxury h-fit sticky top-28 space-y-4">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-accent" />
                <h3 className="font-display font-bold text-foreground text-lg">
                  Sample Summary
                </h3>
              </div>
              <p className="text-sm text-muted-foreground font-body">
                {sampleItems.length} product {sampleItems.length === 1 ? "sample" : "samples"} selected for physical inspection.
              </p>
              <Link
                to="/calculator"
                className="w-full gradient-accent text-accent-foreground py-3 rounded-lg font-body font-bold text-center block hover:opacity-90 transition-opacity"
              >
                Schedule Sample Delivery
              </Link>
            </div>
            )}
          </div>
        )}

        {step === "details" && (
          <div className="max-w-2xl mx-auto">
            <form onSubmit={handlePlaceOrder} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-body font-medium text-foreground mb-1.5">
                    Full Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-3 rounded-lg border border-border bg-card font-body text-foreground focus:ring-2 focus:ring-accent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-body font-medium text-foreground mb-1.5">
                    Phone *
                  </label>
                  <input
                    required
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-4 py-3 rounded-lg border border-border bg-card font-body text-foreground focus:ring-2 focus:ring-accent outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-body font-medium text-foreground mb-1.5">
                  Email *
                </label>
                <input
                  required
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border border-border bg-card font-body text-foreground focus:ring-2 focus:ring-accent outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-body font-medium text-foreground mb-1.5">
                  Delivery Address *
                </label>
                <textarea
                  required
                  rows={3}
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border border-border bg-card font-body text-foreground focus:ring-2 focus:ring-accent outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-body font-medium text-foreground mb-1.5">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-4 py-3 rounded-lg border border-border bg-card font-body text-foreground focus:ring-2 focus:ring-accent outline-none resize-none"
                  placeholder="Installation scheduling preferences, access instructions, etc."
                />
              </div>

              <div className="bg-secondary rounded-xl p-6">
                <h3 className="font-display font-bold text-foreground mb-3">
                  Order Total: AED {totalPrice.toLocaleString()}
                </h3>
                <p className="text-sm text-muted-foreground font-body">
                  Final prices and stock are verified against our live catalog upon submission.
                </p>
              </div>

              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => setStep("cart")}
                  className="flex-1 border border-border text-foreground py-3.5 rounded-lg font-body font-bold hover:bg-secondary transition-colors"
                >
                  Back to Cart
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 gradient-accent text-accent-foreground py-3.5 rounded-lg font-body font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <CreditCard className="w-5 h-5" />
                  {submitting ? "Placing Order..." : "Place Order"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
};

export default Cart;
