import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import Storefront from "./pages/Storefront";
import Dashboard from "./pages/Dashboard";
import Checkout from "./pages/Checkout";
import AuthPage from "./pages/AuthPage";
import UserPage from "./pages/UserPage";
import SellerPage from "./pages/SellerPage";
import DebugPage from "./pages/DebugPage";
import CategoryPage from "./pages/CategoryPage";
import AdminLoginPage from "./pages/AdminLoginPage";
import SellerLoginPage from "./pages/SellerLoginPage";
import PasswordResetPage from "./pages/PasswordResetPage";

function CanonicalUrl() {
  const { pathname } = useLocation();

  useEffect(() => {
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = new URL(pathname, window.location.origin).href;
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <CanonicalUrl />
          <Routes>
            <Route path="/" element={<Storefront />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/category/:categoryName" element={<CategoryPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/auth/reset-password" element={<PasswordResetPage />} />
            <Route path="/auth/seller" element={<SellerLoginPage />} />
            <Route path="/auth/admin" element={<AdminLoginPage />} />
            <Route path="/user" element={<UserPage />} />
            <Route path="/seller" element={<SellerPage />} />
            <Route path="/debug" element={<DebugPage />} />
          </Routes>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  );
}
