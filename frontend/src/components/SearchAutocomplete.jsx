import { useState, useRef, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, ArrowRight, Clock } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useProductsQuery, resolveProductImage, formatProductPrice } from "@/hooks/useCatalog";
import { formatSqmDisplayPrice } from "@/lib/pricing";

const MAX_SUGGESTIONS = 6;
const RECENT_KEY = "ff_recent_searches";
const MAX_RECENT = 5;

function getRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveRecent(query) {
  const list = getRecent().filter((q) => q.toLowerCase() !== query.toLowerCase());
  list.unshift(query);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT)));
}

function clearRecent() {
  localStorage.removeItem(RECENT_KEY);
}

const SearchAutocomplete = ({
  value,
  onChange,
  onSubmit,
  placeholder = "Search products...",
  autoFocus = false,
  className = "",
  inputClassName = "",
  showClear = true,
}) => {
  const [focused, setFocused] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState(getRecent());
  const wrapperRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(value && value.length >= 2 ? value.trim() : "");
    }, 200);
    return () => clearTimeout(t);
  }, [value]);

  const { data: searchResults } = useProductsQuery(
    { search: debouncedQuery, limit: MAX_SUGGESTIONS },
    { enabled: Boolean(debouncedQuery) }
  );

  const suggestions = useMemo(() => {
    if (!debouncedQuery) return [];
    const list = Array.isArray(searchResults) ? searchResults : searchResults?.products || [];
    return list.slice(0, MAX_SUGGESTIONS).map((p) => {
      const { price, unit, currency } = formatSqmDisplayPrice(formatProductPrice(p));
      return {
        id: p.id,
        name: p.websiteDisplayName || p.name,
        type: p.category || p.type,
        price,
        unit,
        currency,
        image: resolveProductImage(p),
      };
    });
  }, [searchResults, debouncedQuery]);

  const showSuggestions = focused && value.length >= 2;
  const showRecent = focused && value.length < 2 && recentSearches.length > 0;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (productId) => {
    setFocused(false);
    if (value.trim()) saveRecent(value.trim());
    navigate(`/products/${productId}`);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (value.trim()) {
      saveRecent(value.trim());
      setRecentSearches(getRecent());
      setFocused(false);
      onSubmit(value.trim());
    }
  };

  const handleRecentClick = (query) => {
    onChange(query);
    setFocused(false);
    onSubmit(query);
  };

  const handleClearRecent = () => {
    clearRecent();
    setRecentSearches([]);
  };

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <form onSubmit={handleSubmit}>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            autoFocus={autoFocus}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => {
              setFocused(true);
              setRecentSearches(getRecent());
            }}
            placeholder={placeholder}
            className={
              inputClassName ||
              "w-full pl-10 pr-10 py-2.5 rounded-xl border border-border bg-card text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-accent/30 focus:border-accent outline-none transition-all"
            }
          />
          {showClear && value && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </form>

      <AnimatePresence>
        {(showSuggestions || showRecent) && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 right-0 top-full mt-1 z-50 bg-card border border-border rounded-xl shadow-lg overflow-hidden"
          >
            {showRecent && (
              <>
                <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Recent Searches
                  </p>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleClearRecent}
                    className="text-[10px] font-medium text-accent hover:underline"
                  >
                    Clear all
                  </button>
                </div>
                {recentSearches.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleRecentClick(q)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted/60 transition-colors text-left"
                  >
                    <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="text-sm text-foreground">{q}</span>
                  </button>
                ))}
              </>
            )}

            {showSuggestions && (
              <>
                {suggestions.length > 0 ? (
                  <>
                    <p className="px-3 pt-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Products
                    </p>
                    {suggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelect(item.id)}
                        className="w-full flex items-center gap-3 px-3 py-2 hover:bg-muted/60 transition-colors text-left"
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-9 h-9 rounded-lg object-cover shrink-0 border border-border"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{item.name}</p>
                          <p className="text-[11px] text-muted-foreground capitalize">{item.type}</p>
                        </div>
                        <span className="text-xs font-semibold text-accent shrink-0">
                          {item.currency} {item.price}/{item.unit}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (value.trim()) saveRecent(value.trim());
                        setRecentSearches(getRecent());
                        setFocused(false);
                        onSubmit(value.trim());
                      }}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 border-t border-border text-xs font-semibold text-accent hover:bg-muted/40 transition-colors"
                    >
                      View all results <ArrowRight className="w-3 h-3" />
                    </button>
                  </>
                ) : (
                  <div className="px-3 py-4 text-center">
                    <p className="text-sm text-muted-foreground">No products found</p>
                    <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                      Try a different search term
                    </p>
                  </div>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SearchAutocomplete;
