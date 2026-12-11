import { useEffect, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { flooringTypes } from "@/data/products";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/hooks/useWishlist";
import { useToast } from "@/hooks/use-toast";
import {
  useProductQuery,
  useProductsQuery,
  formatProductPrice,
} from "@/hooks/useCatalog";
import ProductDetailView from "@/components/ProductDetailView";
import ProductCard from "@/components/ProductCard";

const ProductDetail = () => {
  const { id } = useParams();
  const { addToCart, addToSampleCart } = useCart();
  const { user } = useAuth();
  const { isSaved, toggle: toggleWishlist } = useWishlist();
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data: product, isLoading, isError } = useProductQuery(id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  const { data: relatedData } = useProductsQuery(
    { type: product?.type || "", limit: 8 },
    { enabled: Boolean(product?.type) }
  );
  const { data: fallbackRelatedData } = useProductsQuery(
    { limit: 8 },
    { enabled: Boolean(product?.id) }
  );

  const related = useMemo(() => {
    const primary = Array.isArray(relatedData) ? relatedData : relatedData?.products || [];
    const fallback = Array.isArray(fallbackRelatedData)
      ? fallbackRelatedData
      : fallbackRelatedData?.products || [];
    const seen = new Set([product?.id]);
    const merged = [];
    for (const item of [...primary, ...fallback]) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= 4) break;
    }
    return merged;
  }, [relatedData, fallbackRelatedData, product?.id]);

  if (isLoading) {
    return (
      <main className="min-h-screen bg-background container-luxury py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 h-[420px] rounded-2xl bg-card border border-border animate-pulse" />
          <div className="lg:col-span-5 h-[420px] rounded-2xl bg-card border border-border animate-pulse" />
        </div>
      </main>
    );
  }

  if (isError || !product) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center px-4">
          <h1 className="text-3xl font-bold mb-2">Product Not Found</h1>
          <p className="text-sm text-muted-foreground mb-5">
            This product may have been hidden or removed from the catalog.
          </p>
          <Link to="/products" className="text-accent font-medium hover:underline">
            ← Back to Products
          </Link>
        </div>
      </main>
    );
  }

  const floorType = flooringTypes.find((t) => t.id === product.type);
  const savedInWishlist = isSaved(product.id);

  const handleAddToCart = (prod, area = 20, includeInstallation = false) => {
    const { unit: targetUnit } = formatProductPrice(prod);
    addToCart(prod, area, includeInstallation);
    toast({
      title: "Added to Cart",
      description: `${prod.name} (${area} ${targetUnit}) added to your cart.`,
    });
  };

  const handleAddSample = (prod, variantLabel = "") => {
    addToSampleCart(prod, variantLabel);
    toast({
      title: "Sample Added to Cart",
      description: `${prod.websiteDisplayName || prod.name}${variantLabel ? ` (${variantLabel})` : ""} sample added to your sample cart.`,
    });
  };

  const handleBuyNow = (prod, area, includeInstallation) => {
    addToCart(prod, area, includeInstallation);
    navigate("/cart");
  };

  const handleWishlistClick = async () => {
    if (!user) {
      toast({
        title: "Sign in required",
        description: "Sign in to save products to your wishlist.",
      });
      return;
    }
    const nowSaved = await toggleWishlist(product.id);
    toast({
      title: nowSaved ? "Saved to Wishlist" : "Removed from Wishlist",
      description: product.name,
    });
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    toast({ title: "Link copied" });
  };

  return (
    <main className="min-h-screen bg-background pb-28">
      {/* Breadcrumb */}
      <div className="container-luxury pt-4 pb-2">
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Link to="/" className="hover:text-foreground transition-colors">
            Home
          </Link>
          <ChevronRight className="w-3 h-3" />
          <Link to="/products" className="hover:text-foreground transition-colors">
            Products
          </Link>
          {floorType && (
            <>
              <ChevronRight className="w-3 h-3" />
              <Link
                to={`/products?type=${floorType.id}`}
                className="hover:text-foreground transition-colors"
              >
                {floorType.name}
              </Link>
            </>
          )}
          <ChevronRight className="w-3 h-3" />
          <span className="text-foreground font-medium truncate max-w-[160px]">{product.name}</span>
        </div>
      </div>

      <div className="container-luxury">
        <ProductDetailView
          key={product.id}
          product={product}
          savedInWishlist={savedInWishlist}
          onToggleWishlist={handleWishlistClick}
          onCopyLink={handleCopyLink}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          onAddSample={handleAddSample}
        />

        {/* Related Products */}
        {related.length > 0 && (
          <div className="mt-16">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-foreground">You May Also Like</h2>
              <Link
                to={product.type ? `/products?type=${product.type}` : "/products"}
                className="text-xs text-accent font-medium hover:underline flex items-center gap-1"
              >
                View All <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
              {related.map((p, idx) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  index={idx}
                  onAddToCart={(prod) => handleAddToCart(prod, 20, false)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
};

export default ProductDetail;
