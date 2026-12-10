import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ShoppingCart, Star, ArrowRight } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { usePopularProductsQuery, resolveProductImage, formatProductPrice } from "@/hooks/useCatalog";
import { formatSqmDisplayPrice } from "@/lib/pricing";

const BestSellers = () => {
  const { addToCart } = useCart();
  const { data: bestSellers = [] } = usePopularProductsQuery(8);

  return (
    <section className="py-16 lg:py-24 bg-secondary/50">
      <div className="container-luxury">
        <div className="flex items-end justify-between mb-10">
          <div>
            <p className="text-accent font-body text-sm font-semibold mb-1 uppercase tracking-wider">
              Trending Now
            </p>
            <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground">
              Best Sellers
            </h2>
          </div>
          <Link
            to="/products"
            className="hidden md:inline-flex items-center gap-2 text-accent font-body font-semibold text-sm hover:gap-3 transition-all"
          >
            View All <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {bestSellers.map((product, i) => {
            const { price, unit, currency } = formatSqmDisplayPrice(formatProductPrice(product));
            const unavailable = !product.inStock || product.availabilityStatus === "Out of Stock";

            return (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="bg-card rounded-xl border border-border overflow-hidden shadow-luxury hover-lift group"
              >
                <Link to={`/products/${product.id}`} className="block">
                  <div className="relative h-40 md:h-48 overflow-hidden">
                    <img
                      src={resolveProductImage(product)}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    {(product.badge || product.isPopular) && (
                      <span className="absolute top-2 left-2 gradient-accent text-accent-foreground text-[10px] font-body font-bold px-2.5 py-1 rounded-full">
                        {product.badge || "Popular"}
                      </span>
                    )}
                  </div>
                </Link>
                <div className="p-3 md:p-4">
                  <Link to={`/products/${product.id}`}>
                    <h4 className="font-display font-bold text-foreground text-sm leading-tight group-hover:text-accent transition-colors line-clamp-2">
                      {product.websiteDisplayName || product.name}
                    </h4>
                  </Link>
                  <p className="text-[11px] text-muted-foreground font-body mt-1">
                    {product.material || product.category}
                  </p>
                  <div className="flex items-center gap-1 mt-1.5">
                    {[...Array(5)].map((_, idx) => (
                      <Star
                        key={idx}
                        className={`w-3 h-3 ${idx < Math.round((product.durabilityScore || 8) / 2)
                            ? "fill-accent text-accent"
                            : "text-muted-foreground/30"
                          }`}
                      />
                    ))}
                    <span className="text-[10px] text-muted-foreground font-body ml-1">
                      ({product.rating || 4.8})
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <span className="font-display font-bold text-foreground text-sm md:text-base">
                      {currency} {price.toLocaleString()}
                      <span className="text-xs text-muted-foreground font-body font-normal">
                        /{unit}
                      </span>
                    </span>
                    <button
                      disabled={unavailable}
                      onClick={() => addToCart(product, 50, false)}
                      className="p-2 rounded-lg gradient-accent text-accent-foreground hover:opacity-90 transition-opacity disabled:opacity-40"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="text-center mt-8 md:hidden">
          <Link
            to="/products"
            className="inline-flex items-center gap-2 gradient-accent text-accent-foreground px-6 py-3 rounded-lg font-body font-semibold text-sm"
          >
            View All Products <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
};

export default BestSellers;
