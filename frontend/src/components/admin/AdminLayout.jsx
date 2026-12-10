import { useState } from "react";
import { Link, NavLink, Outlet, matchPath, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  ArrowUpDown,
  FolderTree,
  Boxes,
  FileSpreadsheet,
  Download,
  History,
  ClipboardList,
  Settings,
  Plus,
  Menu,
  X,
  ExternalLink,
  LogOut,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import floorFirstLogo from "@/assets/floorfirst_logo_final.svg";

const SIDEBAR_STORAGE_KEY = "ff_admin_sidebar_collapsed";

const navItems = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/products", label: "Products", icon: Package },
  { to: "/admin/sort-products", label: "Product Sorting", icon: ArrowUpDown },
  { to: "/admin/categories", label: "Flooring Type", icon: FolderTree },
  { to: "/admin/inventory", label: "Inventory", icon: Boxes },
  { to: "/admin/import", label: "Excel Import", icon: FileSpreadsheet },
  { to: "/admin/export", label: "Excel Export", icon: Download },
  { to: "/admin/import-history", label: "Import History", icon: History },
  { to: "/admin/audit-logs", label: "Audit Logs", icon: ClipboardList },
  { to: "/admin/website-settings", label: "Website Settings", icon: Settings },
];

const routeTitles = {
  "/admin": "Dashboard Overview",
  "/admin/products": "Product Catalog",
  "/admin/products/new": "Add New Product",
  "/admin/sort-products": "Product Sorting",
  "/admin/categories": "Flooring Type",
  "/admin/inventory": "Inventory Control",
  "/admin/import": "Excel Bulk Import",
  "/admin/export": "Excel Export",
  "/admin/import-history": "Import History",
  "/admin/audit-logs": "Change Audit Logs",
  "/admin/website-settings": "Website Settings",
};

const SidebarTooltip = ({ enabled, label, children }) => {
  if (!enabled) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" className="text-xs font-medium">
        {label}
      </TooltipContent>
    </Tooltip>
  );
};

const AdminLayout = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore storage access errors
      }
      return next;
    });
  };

  const currentTitle = (() => {
    if (location.pathname.includes("/admin/products/") && location.pathname.endsWith("/edit")) {
      return "Edit Product";
    }
    return routeTitles[location.pathname] || "Admin Workspace";
  })();

  const handleSignOut = async () => {
    await signOut();
    navigate("/sign-in");
  };

  const SidebarContent = ({ onNavigate, collapsed = false, onToggleCollapse }) => (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground">
      {/* Brand Header & Collapse Toggle */}
      <div
        className={`h-16 flex items-center justify-between border-b border-sidebar-border shrink-0 ${
          collapsed ? "px-2.5 gap-1" : "px-4 gap-2"
        }`}
      >
        <SidebarTooltip enabled={collapsed} label="Floor-First Admin">
          <Link
            to="/admin"
            onClick={onNavigate}
            aria-label="Floor-First Product Admin"
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="w-8 h-8 rounded-lg bg-sidebar-primary flex items-center justify-center text-sidebar-primary-foreground font-bold text-sm shrink-0">
              FF
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight text-white leading-none truncate">
                  Floor-First
                </p>
                <p className="text-[10px] text-sidebar-foreground/60 mt-0.5 uppercase tracking-wider truncate">
                  Product Admin
                </p>
              </div>
            )}
          </Link>
        </SidebarTooltip>

        {onToggleCollapse && (
          <SidebarTooltip
            enabled={collapsed}
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-sidebar-foreground/80 hover:text-white hover:bg-sidebar-accent transition-colors shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
          </SidebarTooltip>
        )}

        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close admin navigation"
            className="lg:hidden p-1.5 rounded-lg text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Quick Action */}
      <div className={collapsed ? "p-3" : "p-4"}>
        <SidebarTooltip enabled={collapsed} label="Add New Product">
          <Link
            to="/admin/products/new"
            onClick={onNavigate}
            aria-label="Add New Product"
            className={`w-full flex items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity shadow-sm ${
              collapsed ? "py-2.5 px-2" : "gap-2 py-2.5 px-3"
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Add New Product</span>}
          </Link>
        </SidebarTooltip>
      </div>

      {/* Navigation */}
      <nav className={`flex-1 space-y-1 overflow-y-auto ${collapsed ? "px-2.5" : "px-3"}`}>
        {navItems.map((item) => {
          const isActive = Boolean(
            matchPath({ path: item.to, end: Boolean(item.end) }, location.pathname)
          );
          return (
            <SidebarTooltip key={item.to} enabled={collapsed} label={item.label}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex items-center rounded-xl text-[13px] font-medium transition-colors ${
                  collapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
                } ${
                  isActive
                    ? "bg-sidebar-accent text-white shadow-sm"
                    : "text-sidebar-foreground/75 hover:text-white hover:bg-sidebar-accent/50"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-sidebar-primary"
                  />
                )}
                <item.icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            </SidebarTooltip>
          );
        })}
      </nav>

      {/* Bottom Footer Links */}
      <div className={`border-t border-sidebar-border space-y-1 ${collapsed ? "p-2" : "p-3"}`}>
        <SidebarTooltip enabled={collapsed} label="View Live Storefront">
          <Link
            to="/"
            onClick={onNavigate}
            aria-label="View Live Storefront"
            className={`flex items-center rounded-xl text-xs font-medium text-sidebar-foreground/80 hover:text-white hover:bg-sidebar-accent/60 transition-colors ${
              collapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2.5"
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">View Live Storefront</span>}
          </Link>
        </SidebarTooltip>
        <SidebarTooltip enabled={collapsed} label="Sign Out">
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign Out"
            className={`w-full flex items-center rounded-xl text-xs font-medium text-red-300 hover:text-red-200 hover:bg-red-500/10 transition-colors text-left ${
              collapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2.5"
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">Sign Out</span>}
          </button>
        </SidebarTooltip>
      </div>
    </div>
  );

  return (
    <TooltipProvider delayDuration={150}>
      <div className="min-h-screen bg-background flex">
        {/* Desktop Sidebar */}
        <aside
          data-collapsed={sidebarCollapsed ? "true" : "false"}
          className={`hidden lg:block shrink-0 border-r border-border sticky top-0 h-screen transition-[width] duration-200 ease-out overflow-hidden ${
            sidebarCollapsed ? "w-20" : "w-64"
          }`}
        >
          <SidebarContent collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebar} />
        </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            <SidebarContent onNavigate={() => setMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Admin Navbar */}
        <header className="sticky top-0 z-30 h-16 bg-card border-b border-border px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-border hover:bg-muted text-foreground"
              aria-label="Open admin navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Link to="/admin" className="hover:text-foreground">
                  Admin
                </Link>
                <ChevronRight className="w-3 h-3" />
                <span className="truncate text-foreground font-medium">{currentTitle}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-foreground truncate leading-tight">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <img
              src={floorFirstLogo}
              alt="Floor First"
              className="hidden sm:block h-6 w-auto opacity-80"
            />
            <div className="hidden md:flex items-center gap-2 pl-3 border-l border-border">
              <div className="w-8 h-8 rounded-full bg-accent/15 text-accent flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold text-foreground leading-none">
                  {user?.fullName || "Administrator"}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{user?.email}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
    </TooltipProvider>
  );
};

export default AdminLayout;
