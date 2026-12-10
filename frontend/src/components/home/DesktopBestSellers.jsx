import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ShoppingCart, Star, ArrowRight } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { usePopularProductsQuery, resolveProductImage, formatProductPrice } from "@/hooks/useCatalog";
import { formatSqmDisplayPrice } from "@/lib/pricing";

const DesktopBestSellers = () => {
  const { addToCart } = useCart();
  const { data: bestSellers = [], isLoading } = usePopularProductsQuery(8);

  return (
    <section className="py-10 bg-card">
      <div className="max-w-[1280px] mx-auto px-6 xl:px-8">
        <div className="flex items-end justify-between mb-6">
          <h2 className="text-2xl font-bold text-foreground tracking-tight">Best Sellers</h2>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline transition-colors"
          >
            View All <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-72 rounded-xl bg-muted animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-4">
            {bestSellers.map((product, i) => {
              const { price, unit, currency } = formatSqmDisplayPrice(formatProductPrice(product));
              const unavailable = !product.inStock || product.availabilityStatus === "Out of Stock";

              return (
                <motion.div
                  key={product.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.04 }}
                  className="bg-background rounded-xl border border-border overflow-hidden group hover:shadow-luxury transition-shadow"
                >
                  <Link to={`/products/${product.id}`} className="block">
                    <div className="relative h-44 overflow-hidden">
                      <img
                        src={resolveProductImage(product)}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      {(product.badge || product.isPopular) && (
                        <span className="absolute top-3 left-3 bg-accent text-accent-foreground text-[10px] font-bold px-2.5 py-1 rounded-full">
                          {product.badge || "Popular"}
                        </span>
                      )}
                    </div>
                  </Link>
                  <div className="p-4">
                    <Link to={`/products/${product.id}`}>
                      <h4 className="text-sm font-semibold text-foreground leading-snug group-hover:text-accent transition-colors line-clamp-2">
                        {product.websiteDisplayName || product.name}
                      </h4>
                    </Link>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {product.material || product.category}
                    </p>
                    <div className="flex items-center gap-0.5 mt-2">
                      {[...Array(5)].map((_, idx) => (
                        <Star
                          key={idx}
                          className={`w-3 h-3 ${idx < Math.round((product.durabilityScore || 8) / 2)
                              ? "fill-accent text-accent"
                              : "text-border"
                            }`}
                        />
                      ))}
                      <span className="text-[10px] text-muted-foreground ml-1">
                        ({product.rating || 4.8})
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
                      <div>
                        <span className="text-base font-bold text-foreground">
                          {currency} {price.toLocaleString()}
                          <span className="text-[11px] text-muted-foreground font-normal">
                            /{unit}
                          </span>
                        </span>
                      </div>
                      <button
                        disabled={unavailable}
                        onClick={() => addToCart(product, 50, false)}
                        className="w-8 h-8 rounded-lg bg-accent text-accent-foreground flex items-center justify-center hover:opacity-90 transition-opacity disabled:opacity-40"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default DesktopBestSellers;
