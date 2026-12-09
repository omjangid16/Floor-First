import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useCategoriesQuery, TYPE_IMAGES } from "@/hooks/useCatalog";

const CategoryShowcase = () => {
  const { data } = useCategoriesQuery();
  const categories = (data?.categories || []).slice(0, 8);

  return (
    <section className="py-16 lg:py-24 bg-background">
      <div className="container-luxury">
        <div className="flex items-end justify-between mb-10">
          <div>
            <p className="text-accent font-body text-sm font-semibold mb-1 uppercase tracking-wider">
              Browse by
            </p>
            <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground">
              Flooring Types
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
          {categories.map((type, i) => (
            <motion.div
              key={type.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
            >
              <Link
                to={`/products?type=${type.id}`}
                className="group block bg-card rounded-xl overflow-hidden shadow-luxury hover-lift border border-border"
              >
                <div className="relative h-36 md:h-44 overflow-hidden">
                  <img
                    src={type.image || TYPE_IMAGES[type.id] || TYPE_IMAGES.tile}
                    alt={type.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-primary/60 to-transparent" />
                  {type.badge && (
                    <span className="absolute bottom-2 left-2 text-[10px] font-body font-bold text-primary-foreground/80 tracking-wider uppercase">
                      {type.badge}
                    </span>
                  )}
                </div>
                <div className="p-3 md:p-4">
                  <h3 className="font-display font-bold text-foreground text-sm md:text-base group-hover:text-accent transition-colors">
                    {type.name}
                  </h3>
                  <p className="text-[11px] text-muted-foreground font-body mt-0.5 line-clamp-1">
                    {type.description}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {(type.subcategories || []).slice(0, 3).map((sub) => (
                      <span
                        key={sub.slug}
                        className="text-[10px] bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full font-body"
                      >
                        {sub.name}
                      </span>
                    ))}
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default CategoryShowcase;
