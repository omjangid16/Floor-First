import { useParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Calculator, ArrowRight } from "lucide-react";
import { useCategoriesQuery, TYPE_IMAGES } from "@/hooks/useCatalog";
import { formatSqmDisplayPrice } from "@/lib/pricing";

const CategoryPage = () => {
  const { categoryId } = useParams();
  const isAll = categoryId === "all";
  const { data, isLoading } = useCategoriesQuery();

  const allCategories = data?.categories || [];
  const filteredCategories = isAll
    ? allCategories
    : allCategories.filter((c) => c.id === categoryId || c.slug === categoryId);

  const activeCategory = filteredCategories[0];
  const pageTitle = isAll ? "All Flooring Categories" : activeCategory?.name || "Category";
  const heroImage =
    activeCategory?.image || (categoryId ? TYPE_IMAGES[categoryId] : undefined);
  const description = activeCategory?.description;

  return (
    <main className="bg-background min-h-screen">
      {/* Mobile Header */}
      <div className="lg:hidden">
        {!isAll && heroImage && (
          <div className="relative h-48 overflow-hidden">
            <img src={heroImage} alt={pageTitle} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-foreground/70 via-foreground/20 to-transparent" />
            <button
              onClick={() => window.history.back()}
              className="absolute top-4 left-4 w-9 h-9 rounded-xl bg-card/80 backdrop-blur-sm flex items-center justify-center"
            >
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <div className="absolute bottom-0 left-0 right-0 p-5">
              <h1 className="text-2xl font-bold text-card">{pageTitle}</h1>
              {description && <p className="text-xs text-card/80 mt-1 line-clamp-2">{description}</p>}
            </div>
          </div>
        )}
        {(isAll || !heroImage) && (
          <div className="px-4 pt-4 pb-2">
            <div className="flex items-center gap-3 mb-4">
              <Link to="/" className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                <ArrowLeft className="w-5 h-5 text-foreground" />
              </Link>
              <h1 className="text-lg font-bold text-foreground">{pageTitle}</h1>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Header */}
      <div className="hidden lg:block max-w-7xl mx-auto px-8 xl:px-12">
        {!isAll && heroImage && (
          <div className="relative rounded-2xl overflow-hidden h-64 mt-6 mb-6">
            <img src={heroImage} alt={pageTitle} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-foreground/60 via-foreground/10 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-8">
              <div className="flex items-center gap-2 text-card/70 text-sm mb-2">
                <Link to="/" className="hover:text-card transition-colors">
                  Home
                </Link>
                <span>/</span>
                <span className="text-card font-medium">{pageTitle}</span>
              </div>
              <h1 className="text-4xl font-bold text-card tracking-tight">{pageTitle}</h1>
              {description && <p className="text-sm text-card/80 mt-2 max-w-xl">{description}</p>}
            </div>
          </div>
        )}
        {(isAll || !heroImage) && (
          <div className="pt-8 pb-4">
            <div className="flex items-center gap-3 mb-2">
              <Link to="/" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                Home
              </Link>
              <span className="text-muted-foreground">/</span>
              <span className="text-sm font-medium text-foreground">{pageTitle}</span>
            </div>
            <h1 className="text-3xl font-bold text-foreground tracking-tight">{pageTitle}</h1>
          </div>
        )}
      </div>

      {/* Calculator CTA */}
      {!isAll && activeCategory && (
        <div className="px-4 lg:max-w-7xl lg:mx-auto lg:px-8 xl:px-12 mb-4 mt-4 lg:mt-0">
          <Link
            to={`/calculator/${categoryId}`}
            className="flex items-center justify-between bg-accent/5 border border-accent/20 rounded-xl px-4 py-3 hover:bg-accent/10 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-accent/15 flex items-center justify-center">
                <Calculator className="w-4 h-4 text-accent" />
              </div>
              <div>
                <p className="text-sm font-bold text-foreground">Calculate Cost</p>
                <p className="text-[10px] text-muted-foreground">
                  Get instant estimate for {activeCategory.name}
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-accent" />
          </Link>
        </div>
      )}

      {/* Content */}
      <div className="px-4 lg:max-w-7xl lg:mx-auto lg:px-8 xl:px-12 pb-8">
        {isLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-44 rounded-xl bg-card border border-border animate-pulse" />
            ))}
          </div>
        ) : (
          filteredCategories.map((cat) => (
            <div key={cat.id} className={isAll ? "mb-8" : ""}>
              {isAll && (
                <div className="flex items-end justify-between mt-6 mb-3">
                  <h2 className="text-base lg:text-xl font-bold text-foreground">{cat.name}</h2>
                  <Link to={`/category/${cat.id}`} className="text-xs text-accent font-semibold">
                    View All
                  </Link>
                </div>
              )}
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 lg:gap-4">
                {(cat.subcategories || []).map((sub, i) => {
                  const displayPrice = sub.minProductPrice || sub.startingPrice;
                  return (
                    <motion.div
                      key={sub.slug}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.03 }}
                    >
                      <Link
                        to={`/products?type=${cat.id}&sub=${sub.slug}`}
                        className="group block rounded-xl overflow-hidden bg-card border border-border hover:border-accent/30 hover:shadow-md transition-all"
                      >
                        <div className="relative h-28 lg:h-36 overflow-hidden">
                          <img
                            src={sub.image || cat.image || TYPE_IMAGES[cat.id] || TYPE_IMAGES.tile}
                            alt={sub.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                        <div className="p-3">
                          <p className="text-xs lg:text-sm font-semibold text-foreground group-hover:text-accent transition-colors">
                            {sub.name}
                          </p>
                          {sub.benefitText && (
                            <p className="text-[10px] text-muted-foreground mt-0.5">{sub.benefitText}</p>
                          )}
                          {displayPrice > 0 && (() => {
                            const { price, unit, currency } = formatSqmDisplayPrice({ price: displayPrice, unit: "sqft", currency: "AED" });
                            return (
                              <p className="text-[10px] font-semibold text-accent mt-1">
                                From {currency} {price.toLocaleString()}/{unit}
                              </p>
                            );
                          })()}
                        </div>
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </main>
  );
};

export default CategoryPage;
