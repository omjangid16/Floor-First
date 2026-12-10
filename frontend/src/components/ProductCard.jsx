import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ShoppingCart, Star, Eye } from "lucide-react";
import { resolveProductImage, formatProductPrice } from "@/hooks/useCatalog";
import { formatSqmDisplayPrice } from "@/lib/pricing";

const CardLink = ({ to, previewMode, className = "", children }) =>
  previewMode || !to ? (
    <div className={className}>{children}</div>
  ) : (
    <Link to={to} className={className}>
      {children}
    </Link>
  );

const ProductCard = ({
  product,
  index = 0,
  onQuickView,
  onAddToCart,
  previewMode = false,
}) => {
  const { price, mrp, unit, currency } = formatSqmDisplayPrice({
    ...formatProductPrice(product),
    mrp: product?.mrp,
  });
  const unavailable =
    product?.inStock === false ||
    product?.availabilityStatus === "Out of Stock" ||
    product?.availabilityStatus === "Discontinued" ||
    product?.status === "Discontinued" ||
    Boolean(product?.isDiscontinued);

  const displayName =
    product?.websiteDisplayName ||
    product?.name ||
    (previewMode ? "Untitled Product" : "");
  const summaryText = product?.shortDescription || product?.description || "";
  const productHref = product?.id ? `/products/${product.id}` : "";

  return (
    <motion.div
      initial={previewMode ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: previewMode ? 0 : Math.min(index * 0.02, 0.2), duration: 0.3 }}
      className="group bg-card rounded-2xl overflow-hidden shadow-luxury hover-lift border border-border"
    >
      <CardLink to={productHref} previewMode={previewMode} className="block">
        <div className="relative aspect-[4/3] overflow-hidden">
          <img
            src={resolveProductImage(product)}
            alt={displayName || "Product"}
            className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${unavailable ? "opacity-75 grayscale-[30%]" : ""
              }`}
          />
          {product?.badge && (
            <span className="absolute top-2 left-2 gradient-accent text-accent-foreground text-[9px] sm:text-[10px] font-bold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full uppercase tracking-wider shadow-md">
              {product.badge}
            </span>
          )}
          {product?.discountPercent > 0 && (
            <span className="absolute top-2 right-2 bg-emerald-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow">
              -{product.discountPercent}%
            </span>
          )}
          {unavailable && (
            <span className="absolute bottom-2 left-2 bg-red-600/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
              {product?.availabilityStatus || "Out of Stock"}
            </span>
          )}
          {onQuickView && !previewMode && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickView(product);
              }}
              className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/10 transition-colors duration-300 flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer"
            >
              <div className="bg-card/90 backdrop-blur-sm rounded-full px-3 py-1.5 flex items-center gap-1.5 shadow-lg">
                <Eye className="w-3 h-3 text-foreground" />
                <span className="text-[10px] font-semibold text-foreground">Quick View</span>
              </div>
            </button>
          )}
        </div>
      </CardLink>

      <div className="p-3 sm:p-4">
        {product?.category && (
          <p className="text-[9px] sm:text-[10px] text-accent font-bold uppercase tracking-[0.15em] mb-1">
            {product.category}
          </p>
        )}

        <CardLink to={productHref} previewMode={previewMode}>
          <h3 className="text-xs sm:text-sm font-bold text-foreground group-hover:text-accent transition-colors line-clamp-2 leading-snug mb-1.5 sm:mb-2">
            {displayName}
          </h3>
        </CardLink>

        {summaryText && (
          <p className="hidden sm:block text-[11px] text-muted-foreground line-clamp-2 mb-2.5 leading-relaxed">
            {summaryText}
          </p>
        )}

        <div className="flex items-center gap-1 mb-2 sm:mb-3">
          <div className="flex gap-0.5">
            {Array.from({ length: 5 }).map((_, j) => (
              <Star
                key={j}
                className={`w-2.5 sm:w-3 h-2.5 sm:h-3 ${j < Math.round((product?.durabilityScore || 8) / 2)
                    ? "text-accent fill-accent"
                    : "text-border"
                  }`}
              />
            ))}
          </div>
          <span className="text-[9px] text-muted-foreground ml-0.5">
            {product?.durabilityScore || 8}/10
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <span className="text-sm sm:text-base font-bold text-foreground">
              {currency} {price.toLocaleString()}
            </span>
            <span className="text-[9px] sm:text-[10px] text-muted-foreground">/{unit}</span>
            {mrp > price && (
              <span className="block text-[10px] text-muted-foreground line-through">
                {currency} {mrp.toLocaleString()}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={unavailable || previewMode}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!previewMode) onAddToCart?.(product);
            }}
            aria-label="Add to cart"
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-opacity shadow-sm ${unavailable || previewMode
                ? "bg-muted text-muted-foreground cursor-not-allowed"
                : "gradient-accent text-accent-foreground hover:opacity-90"
              }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default ProductCard;
