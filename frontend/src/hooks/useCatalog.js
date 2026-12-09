import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api";
import typeTile from "@/assets/type-tile.jpg";
import typeStone from "@/assets/type-stone.jpg";
import typeWood from "@/assets/type-wood.jpg";
import typeVinyl from "@/assets/type-vinyl.jpg";
import typeResin from "@/assets/type-resin.jpg";
import typeCarpet from "@/assets/type-carpet.jpg";
import typeOutdoor from "@/assets/type-outdoor.jpg";
import typeRubber from "@/assets/type-rubber.jpg";
import productDetailVinyl from "@/assets/product-detail-vinyl.jpg";
import productDetailTile from "@/assets/product-detail-tile.jpg";
import productDetailWood from "@/assets/product-detail-wood.jpg";
import productDetailStone from "@/assets/product-detail-stone.jpg";
import productDetailCarpet from "@/assets/product-detail-carpet.jpg";
import productDetailOutdoor from "@/assets/product-detail-outdoor.jpg";
import productDetailResin from "@/assets/product-detail-resin.jpg";
import productDetailRubber from "@/assets/product-detail-rubber.jpg";

export const TYPE_IMAGES = {
  tile: typeTile,
  stone: typeStone,
  wood: typeWood,
  vinyl: typeVinyl,
  resin: typeResin,
  carpet: typeCarpet,
  outdoor: typeOutdoor,
  rubber: typeRubber,
  concrete: typeStone,
};

export const DETAIL_IMAGES = {
  tile: productDetailTile,
  stone: productDetailStone,
  wood: productDetailWood,
  vinyl: productDetailVinyl,
  resin: productDetailResin,
  carpet: productDetailCarpet,
  outdoor: productDetailOutdoor,
  rubber: productDetailRubber,
  concrete: productDetailStone,
};

export const resolveProductImage = (product, variant = "card") => {
  const customUrl =
    product?.thumbnail ||
    product?.image ||
    (Array.isArray(product?.images) && product.images[0]?.url) ||
    (Array.isArray(product?.gallery) && product.gallery[0]);

  if (customUrl) return customUrl;
  const map = variant === "detail" ? DETAIL_IMAGES : TYPE_IMAGES;
  return map[product?.type] || map.tile;
};

export const formatProductPrice = (product) => {
  const price = product?.sellingPrice ?? product?.pricePerSqft ?? 0;
  const unit = product?.pricingUnit || "sqft";
  const currency = product?.currency || "AED";
  return { price, unit, currency };
};

export const buildQueryString = (params = {}) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      qs.set(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : "";
};

export const invalidateCatalogQueries = async (queryClient) => {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["products"] }),
    queryClient.invalidateQueries({ queryKey: ["product"] }),
    queryClient.invalidateQueries({ queryKey: ["popular-products"] }),
    queryClient.invalidateQueries({ queryKey: ["featured-products"] }),
    queryClient.invalidateQueries({ queryKey: ["categories"] }),
    queryClient.invalidateQueries({ queryKey: ["admin-products"] }),
    queryClient.invalidateQueries({ queryKey: ["admin-product"] }),
    queryClient.invalidateQueries({ queryKey: ["admin-stats"] }),
    queryClient.invalidateQueries({ queryKey: ["admin-categories"] }),
  ]);
};

export const useProductsQuery = (params = {}, options = {}) => {
  return useQuery({
    queryKey: ["products", params],
    queryFn: () => api.get(`/products${buildQueryString(params)}`),
    staleTime: 30000,
    ...options,
  });
};

export const usePopularProductsQuery = (limit = 8) => {
  return useQuery({
    queryKey: ["popular-products", limit],
    queryFn: () => api.get(`/products/popular?limit=${limit}`),
    staleTime: 30000,
  });
};

export const useFeaturedProductsQuery = (limit = 8) => {
  return useQuery({
    queryKey: ["featured-products", limit],
    queryFn: () => api.get(`/products/featured?limit=${limit}`),
    staleTime: 30000,
  });
};

export const useProductQuery = (idOrSlug) => {
  return useQuery({
    queryKey: ["product", idOrSlug],
    queryFn: () => api.get(`/products/${encodeURIComponent(idOrSlug)}`),
    enabled: Boolean(idOrSlug),
    staleTime: 30000,
  });
};

export const useCategoriesQuery = () => {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get("/categories"),
    staleTime: 60000,
  });
};
