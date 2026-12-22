import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { formatAddress, formatMoney } from "../../utils/checkout";

const estimateDelivery = (createdAt) => {
  const start = createdAt ? new Date(createdAt) : new Date();
  start.setDate(start.getDate() + 4);
  return start.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export default function OrderConfirmation({ order, onContinueShopping }) {
  const reduceMotion = useReducedMotion();
  const address = order.shippingAddress || order.delivery || {};

  return (
    <motion.section
      className="checkout-confirmation cart-card"
      initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.42, ease: "easeOut" }}
      aria-labelledby="checkout-confirmation-title"
    >
      <div className="checkout-celebration" aria-hidden="true">
        <span className="checkout-celebration-ring" />
        <motion.span
          className="checkout-celebration-leaf"
          animate={reduceMotion ? undefined : { rotate: [0, -8, 8, 0], y: [0, -5, 0] }}
          transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
        >🌿</motion.span>
        <span className="checkout-confetti checkout-confetti-one">✦</span>
        <span className="checkout-confetti checkout-confetti-two">✧</span>
        <span className="checkout-confetti checkout-confetti-three">✦</span>
      </div>
      <span className="checkout-eyebrow">FRESH FROM OUR FARM TO YOUR DOOR</span>
      <h2 id="checkout-confirmation-title">Your order is confirmed!</h2>
      <p className="checkout-confirmation-copy">Thank you, {order.account?.name || address.name || "friend"}. We’re preparing your harvest.</p>

      <div className="checkout-confirmation-meta">
        <div><span>Order ID</span><strong>{order.id}</strong></div>
        <div><span>Estimated delivery</span><strong>{estimateDelivery(order.createdAt)}</strong></div>
        <div><span>Payment</span><strong>{order.paymentMethod || order.payment?.method} · {order.paymentStatus || order.payment?.status}</strong></div>
        <div><span>Order total</span><strong>{formatMoney(order.total)}</strong></div>
      </div>

      <div className="checkout-invoice">
        <h3>Delivery address</h3>
        <strong>{address.name}</strong>
        {address.phone && <span>{address.phone}</span>}
        <p>{formatAddress(address) || address.address}</p>
        <h3>Items</h3>
        {(order.items || []).map((item) => (
          <div className="checkout-invoice-row" key={item.productId || item.name}>
            <span>{item.name} × {item.quantity}</span>
            <strong>{formatMoney(item.price * item.quantity)}</strong>
          </div>
        ))}
        <div className="checkout-invoice-row checkout-invoice-total"><span>Total</span><strong>{formatMoney(order.total)}</strong></div>
      </div>

      <div className="checkout-confirmation-actions">
        <Link to="/user" className="secondary-btn">Track order</Link>
        <button type="button" className="primary-btn" onClick={onContinueShopping}>Continue shopping</button>
        <button type="button" className="checkout-print-button" onClick={() => window.print()}>Print / save invoice</button>
      </div>
    </motion.section>
  );
}
