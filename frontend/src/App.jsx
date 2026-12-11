import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { CartProvider } from "@/contexts/CartContext";
import { AuthProvider } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import MobileHeader from "@/components/MobileHeader";
import Index from "./pages/Index";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import Cart from "./pages/Cart";
import About from "./pages/About";
import Services from "./pages/Services";
import Inspiration from "./pages/Inspiration";
import InspirationDetail from "./pages/InspirationDetail";
import Calculator from "./pages/Calculator";
import CategoryCalculator from "./pages/CategoryCalculator";
import OurWorks from "./pages/OurWorks";
import ProjectDetail from "./pages/ProjectDetail";
import GetQuote from "./pages/GetQuote";
import HelpCenter from "./pages/HelpCenter";
import Resources from "./pages/Resources";
import Contact from "./pages/Contact";
import Welcome from "./pages/Welcome";
import SignIn from "./pages/SignIn";
import SignUp from "./pages/SignUp";
import OtpVerification from "./pages/OtpVerification";
import ForgotPassword from "./pages/ForgotPassword";
import CategoryPage from "./pages/CategoryPage";
import CategoryModule from "./pages/CategoryModule";
import Profile from "./pages/Profile";
import MyAccount from "./pages/profile/MyAccount";
import MyOrders from "./pages/profile/MyOrders";
import Wishlist from "./pages/profile/Wishlist";
import Addresses from "./pages/profile/Addresses";
import ProfileSettings from "./pages/profile/ProfileSettings";
import NotFound from "./pages/NotFound";
import AdminRoute from "@/components/admin/AdminRoute";
import AdminLayout from "@/components/admin/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminProducts from "./pages/admin/AdminProducts";
import AdminProductSort from "./pages/admin/AdminProductSort";
import AdminProductForm from "./pages/admin/AdminProductForm";
import AdminCategories from "./pages/admin/AdminCategories";
import AdminInventory from "./pages/admin/AdminInventory";
import AdminImport from "./pages/admin/AdminImport";
import AdminExport from "./pages/admin/AdminExport";
import AdminImportHistory from "./pages/admin/AdminImportHistory";
import AdminAuditLogs from "./pages/admin/AdminAuditLogs";
import AdminWebsiteSettings from "./pages/admin/AdminWebsiteSettings";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const authRoutes = ["/welcome", "/sign-in", "/sign-up", "/otp-verification", "/forgot-password"];

const AppLayout = () => {
  const location = useLocation();
  const isAuth = authRoutes.includes(location.pathname);
  const isAdmin = location.pathname.startsWith("/admin");
  const isProfile = location.pathname.startsWith("/profile");
  const hideChrome = isAuth || isAdmin;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);

  return (
    <>
      {!hideChrome && <Navbar />}
      {!hideChrome && !isProfile && <MobileHeader />}
      <div className={!hideChrome ? "pb-16 lg:pb-0" : ""}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/category/:categoryId" element={<CategoryPage />} />
          <Route path="/categories" element={<CategoryModule />} />
          <Route path="/products" element={<Products />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/about" element={<About />} />
          <Route path="/services" element={<Services />} />
          <Route path="/inspiration" element={<Inspiration />} />
          <Route path="/inspiration/:id" element={<InspirationDetail />} />
          <Route path="/calculator" element={<Calculator />} />
          <Route path="/calculator/:categoryId" element={<CategoryCalculator />} />
          <Route path="/our-works" element={<OurWorks />} />
          <Route path="/our-works/:id" element={<ProjectDetail />} />
          <Route path="/get-quote" element={<GetQuote />} />
          <Route path="/help-center" element={<HelpCenter />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/sign-in" element={<SignIn />} />
          <Route path="/sign-up" element={<SignUp />} />
          <Route path="/otp-verification" element={<OtpVerification />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/account" element={<MyAccount />} />
          <Route path="/profile/orders" element={<MyOrders />} />
          <Route path="/profile/wishlist" element={<Wishlist />} />
          <Route path="/profile/addresses" element={<Addresses />} />
          <Route path="/profile/settings" element={<ProfileSettings />} />

          {/* Admin Product Management Dashboard */}
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminLayout />
              </AdminRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="sort-products" element={<AdminProductSort />} />
            <Route path="products/new" element={<AdminProductForm />} />
            <Route path="products/:id/edit" element={<AdminProductForm />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="inventory" element={<AdminInventory />} />
            <Route path="import" element={<AdminImport />} />
            <Route path="export" element={<AdminExport />} />
            <Route path="import-history" element={<AdminImportHistory />} />
            <Route path="audit-logs" element={<AdminAuditLogs />} />
            <Route path="website-settings" element={<AdminWebsiteSettings />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
      {!hideChrome && (
        <div className="hidden lg:block">
          <Footer />
        </div>
      )}
      {!hideChrome && !location.pathname.startsWith("/calculator/") && <MobileBottomNav />}
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <CartProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AppLayout />
          </BrowserRouter>
        </CartProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
