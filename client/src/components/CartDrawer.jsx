import { useContext } from "react";
import { Link } from "react-router-dom";
import { CartContext } from "../context/CartContext";
import { formatMoney, getCartCount, getCartItemId } from "../utils/checkout";

export default function CartDrawer() {
  const { cart, removeFromCart, updateQuantity } = useContext(CartContext);
  const cartCount = getCartCount(cart);

  return (
    <aside className="cart-card">
      <div className="cart-header">
        <div>
          <h2 className="cart-title">Your cart</h2>
          <p style={{ margin: "4px 0 0", color: "#5f6b61", fontSize: "0.92rem" }}>Fresh picks ready to checkout</p>
        </div>
        <span className="badge-pill">{cartCount} item{cartCount === 1 ? "" : "s"}</span>
      </div>

      {cart.length === 0 ? (
        <div className="cart-empty">Your cart is empty. Add a few fresh favorites.</div>
      ) : (
        <div>
          {cart.map((item) => (
            <div key={getCartItemId(item)} className="cart-item">
              <div>
                <span className="cart-item-name">{item.name}</span>
                <span className="cart-item-price">
                  {formatMoney(Number(item.price) * (Number(item.quantity) || 1))}
                </span>
                <div className="checkout-quantity" aria-label={`Quantity for ${item.name}`}>
                  <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => updateQuantity(getCartItemId(item), (Number(item.quantity) || 1) - 1)}>−</button>
                  <span>{item.quantity || 1}</span>
                  <button type="button" aria-label={`Increase ${item.name} quantity`} onClick={() => updateQuantity(getCartItemId(item), (Number(item.quantity) || 1) + 1)}>+</button>
                </div>
              </div>
              <button onClick={() => removeFromCart(getCartItemId(item))} className="remove-btn">
                Remove
              </button>
            </div>
          ))}
          <Link to="/checkout" className="primary-btn" style={{ display: "inline-block", marginTop: "12px", textDecoration: "none" }}>
            Proceed to checkout
          </Link>
        </div>
      )}
    </aside>
  );
}
