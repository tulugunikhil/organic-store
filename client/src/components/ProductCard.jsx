import { useContext, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CartContext } from "../context/CartContext";
import { getProductImage } from "../utils/productImage";

export default function ProductCard({ product, reveal = false, onQuickView }) {
  const { addToCart } = useContext(CartContext);
  const [feedback, setFeedback] = useState("");
  const reduceMotion = useReducedMotion();

  const handleAddToCart = () => {
    addToCart(product);
    setFeedback("Product added successfully to the cart");
    window.setTimeout(() => setFeedback(""), 1800);
  };

  return (
    <motion.article
      className={reveal ? "product-card reveal-on-scroll" : "product-card"}
      whileHover={reduceMotion ? undefined : { y: -7, rotateX: 2, rotateY: -2 }}
      transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 22 }}
      style={{ transformPerspective: 900 }}
    >
      {feedback && <div className="cart-toast">{feedback}</div>}
      <span className="category-badge">{product.category || "Harvest"}</span>
      {onQuickView && (
        <button
          type="button"
          className="quick-view-trigger"
          onClick={() => onQuickView(product)}
          aria-label={`Quick view ${product.name}`}
        >
          Quick view
        </button>
      )}
      <div className="product-image-wrap">
        <img
          className="product-card-image"
          src={getProductImage(product)}
          alt={product.name}
          loading="lazy"
          decoding="async"
        />
      </div>
      <h3 className="product-name">{product.name}</h3>
      <p className="product-desc">{product.description}</p>

      <div className="product-footer">
        <span className="product-price">
          {new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 0,
          }).format(Number(product.price))}
        </span>
        <button onClick={handleAddToCart} className="primary-btn">
          Add to cart
        </button>
      </div>
    </motion.article>
  );
}
