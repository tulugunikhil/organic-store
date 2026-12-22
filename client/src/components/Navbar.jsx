import { useContext } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { AuthContext } from "../context/AuthContext";
import { CartContext } from "../context/CartContext";
import { getCartCount } from "../utils/checkout";

export default function Navbar() {
  const { user, logout } = useContext(AuthContext);
  const { cart } = useContext(CartContext);
  const reduceMotion = useReducedMotion();
  const cartCount = getCartCount(cart);

  return (
    <nav className="topbar">
      <div className="topbar-inner">
        <div className="brand-block">
          <span className="brand-mark">🌿</span>
          <div>
            <p style={{ margin: 0, fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.2em", color: "#2e7d32", textTransform: "uppercase" }}>PureHarvest</p>
            <h1>Marketplace</h1>
          </div>
        </div>
        <div className="topbar-actions">
          <Link to="/checkout" className="badge-pill" style={{ textDecoration: "none" }}>
            Cart{" "}
            <motion.span
              key={cartCount}
              className="cart-count"
              initial={reduceMotion ? false : { scale: 0.65, y: -3 }}
              animate={{ scale: 1, y: 0 }}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 18 }}
            >
              {cartCount}
            </motion.span>
          </Link>
          {user ? (
            <>
              <Link to="/user" className="badge-pill" style={{ textDecoration: "none" }}>
                {user.email}
              </Link>
              <button onClick={logout} className="secondary-btn">
                Logout
              </button>
            </>
          ) : (
            <Link to="/auth" className="secondary-btn" style={{ textDecoration: "none" }}>
              Login / Register
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
