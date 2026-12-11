import { Link } from "react-router-dom";
import { BookOpen, Calculator, Wrench, Sparkles, Compass, ArrowRight } from "lucide-react";

const resourceCards = [
  {
    title: "Flooring Size Reference",
    description:
      "Calculate accurate square meter coverage, box counts, and waste allowance for your rooms.",
    path: "/calculator",
    cta: "Open Size Calculator",
    icon: Calculator,
  },
  {
    title: "Maintenance & Care Tips",
    description:
      "Routine cleaning and long-term maintenance guidance for tile, stone, wood, vinyl, and resin floors.",
    path: "/services",
    cta: "Explore Care & Services",
    icon: Wrench,
  },
  {
    title: "Material Comparison",
    description:
      "Compare SPC, LVT, porcelain, marble, engineered wood, and industrial resin systems side by side.",
    path: "/calculator",
    cta: "Compare Materials",
    icon: Sparkles,
  },
  {
    title: "Blog & Visual Guides",
    description:
      "Browse layout patterns, room inspirations, and architectural flooring guides from completed projects.",
    path: "/inspiration",
    cta: "View Guides",
    icon: Compass,
  },
  {
    title: "Product Catalogue & Specs",
    description:
      "Filter all available finishes, dimensions, wear layers, and per-square-meter pricing across collections.",
    path: "/products",
    cta: "Browse Catalogue",
    icon: BookOpen,
  },
];

const Resources = () => {
  return (
    <main className="min-h-screen bg-background pb-20 lg:pb-12">
      <section className="gradient-walnut py-12 lg:py-16">
        <div className="container-luxury">
          <p className="text-primary-foreground/50 font-body text-sm mb-2">
            Flooring Guides &amp; Tools
          </p>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-display font-bold text-primary-foreground">
            Flooring Resources
          </h1>
          <p className="text-primary-foreground/60 font-body mt-3 max-w-xl">
            Planning guides, size calculators, material comparisons, and care tips for every flooring project.
          </p>
        </div>
      </section>

      <div className="container-luxury py-8 lg:py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {resourceCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.title}
                to={card.path}
                className="group bg-card rounded-2xl border border-border p-6 shadow-luxury hover-lift flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-accent/10 text-accent flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="font-display font-bold text-lg text-foreground group-hover:text-accent transition-colors">
                    {card.title}
                  </h2>
                  <p className="text-sm text-muted-foreground font-body leading-relaxed">
                    {card.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent">
                  {card.cta}
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </main>
  );
};

export default Resources;
