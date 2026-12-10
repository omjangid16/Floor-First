import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, ShoppingCart } from "lucide-react";
import { usePopularProductsQuery, resolveProductImage, formatProductPrice } from "@/hooks/useCatalog";
import { formatSqmDisplayPrice } from "@/lib/pricing";

const AppHomeBestSellers = () => {
  const { data: popularProducts = [], isLoading } = usePopularProductsQuery(4);

  return (
    <div className="px-4 py-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-bold text-foreground">Best Sellers</h2>
        <Link to="/products" className="flex items-center gap-1 text-xs font-medium text-accent">
          View All <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 rounded-xl bg-card border border-border animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {popularProducts.map((item, i) => {
            const { price, unit, currency } = formatSqmDisplayPrice(formatProductPrice(item));
            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06 }}
              >
                <Link to={`/products/${item.id}`} className="block group">
                  <div className="bg-card rounded-xl border border-border overflow-hidden shadow-luxury hover:shadow-luxury-lg transition-shadow">
                    <div className="aspect-[4/3] overflow-hidden bg-muted">
                      <img
                        src={resolveProductImage(item)}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-3">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {item.websiteDisplayName || item.name}
                      </p>
                      <p className="text-xs text-accent font-bold mt-0.5">
                        {currency} {price.toLocaleString()}/{unit}
                      </p>
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <ShoppingCart className="w-3 h-3" />
                        View &amp; Order
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}

      <Link
        to="/products"
        className="block w-full mt-4 py-3 rounded-xl border border-border text-center text-sm font-semibold text-foreground hover:bg-muted transition-colors"
      >
        View All Products
      </Link>
    </div>
  );
};

export default AppHomeBestSellers;
