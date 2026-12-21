import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";

const wishlist = ["Fresh Basil", "Honeycrisp Apples", "Wildflower Honey"];

export default function UserPage() {
  const { user } = useContext(AuthContext);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [payingOrderId, setPayingOrderId] = useState("");
  const [paymentError, setPaymentError] = useState("");

  useEffect(() => {
    if (!user?.token) {
      setOrdersLoading(false);
      return;
    }

    let active = true;
    const loadOrders = async () => {
      try {
        const response = await fetch("/api/orders/mine", { headers: { Authorization: `Bearer ${user.token}` } });
        if (!response.ok) throw new Error("Could not load orders.");
        const data = await response.json();
        if (active) {
          setOrders(Array.isArray(data) ? data : []);
          setOrdersError("");
        }
      } catch (error) {
        if (active) setOrdersError(error.message || "Could not load orders.");
      } finally {
        if (active) setOrdersLoading(false);
      }
    };

    loadOrders();
    const timer = window.setInterval(loadOrders, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user?.token]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleConfirmPayment = async (orderId) => {
    if (!user?.token) return;

    try {
      setPaymentError("");
      setPayingOrderId(orderId);
      const response = await fetch(`/api/orders/${orderId}/pay`, {
        method: "POST",
        headers: { Authorization: `Bearer ${user.token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not confirm payment.");
      setOrders((current) => current.map((order) => order.id === orderId ? data : order));
    } catch (error) {
      setPaymentError(error.message || "Could not confirm payment.");
    } finally {
      setPayingOrderId("");
    }
  };

  if (!user) {
    return (
      <div className="storefront-shell">
        <nav className="topbar">
          <div className="topbar-inner">
            <div className="brand-block">
              <span className="brand-mark">🌿</span>
              <div>
                <p style={{ margin: 0, fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.2em", color: "#2e7d32", textTransform: "uppercase" }}>PureHarvest</p>
                <h1>Profile</h1>
              </div>
            </div>
            <Link to="/auth" className="secondary-btn" style={{ textDecoration: "none" }}>
              Login
            </Link>
          </div>
        </nav>
        <main className="storefront-main">
          <div className="cart-card" style={{ maxWidth: 560, margin: "0 auto", padding: "24px" }}>
            <h2 className="section-title">Please sign in</h2>
            <p className="section-subtitle">Your profile details will appear here after login.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="storefront-shell">
      <nav className="topbar">
        <div className="topbar-inner">
          <div className="brand-block">
            <span className="brand-mark">🌿</span>
            <div>
              <p style={{ margin: 0, fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.2em", color: "#2e7d32", textTransform: "uppercase" }}>PureHarvest</p>
              <h1>Profile</h1>
            </div>
          </div>
          <Link to="/" className="secondary-btn" style={{ textDecoration: "none" }}>
            Back to shop
          </Link>
        </div>
      </nav>

      <main className="storefront-main">
        <section className="cart-card" style={{ padding: "24px", marginBottom: "18px" }}>
          <h2 className="section-title">{user.name || user.email}</h2>
          <p className="section-subtitle">Email: {user.email}</p>
          <p className="section-subtitle">Phone: {user.phone || "Not provided"}</p>
        </section>

        <div className="content-grid" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
          <section className="cart-card" style={{ padding: "20px" }}>
            <h3 className="section-title">Orders</h3>
            {ordersError && <p role="alert" style={{ color: "#b91c1c" }}>{ordersError}</p>}
            {paymentError && <p role="alert" style={{ color: "#b91c1c" }}>{paymentError}</p>}
            <div style={{ marginTop: "10px" }}>
              {ordersLoading && <p className="section-subtitle">Loading orders...</p>}
              {!ordersLoading && orders.length === 0 && <p className="section-subtitle">No saved orders yet.</p>}
              {orders.map((order) => (
                <div key={order.id} className="cart-item" style={{ display: "block" }}>
                  <strong>{order.id}</strong>
                  <div className="cart-item-price">{order.items?.map((item) => `${item.name} x${item.quantity}`).join(", ")}</div>
                  <div className="cart-item-price">Status: {order.status} | Total: ₹{order.total}</div>
                  {order.status === "Queued" && (
                    <div className="cart-item-price">Waiting for stock. Your 2-minute payment window starts when the reservation is ready.</div>
                  )}
                  {order.status === "Awaiting payment" && (
                    <div style={{ marginTop: "8px" }}>
                      <div className="cart-item-price">
                        Payment time remaining: {Math.floor(Math.max(0, Math.ceil((new Date(order.paymentExpiresAt).getTime() - now) / 1000)) / 60)}:{String(Math.max(0, Math.ceil((new Date(order.paymentExpiresAt).getTime() - now) / 1000)) % 60).padStart(2, "0")}
                      </div>
                      <button className="primary-btn" type="button" onClick={() => handleConfirmPayment(order.id)} disabled={payingOrderId === order.id || new Date(order.paymentExpiresAt).getTime() <= now}>
                        {payingOrderId === order.id ? "Confirming..." : "Complete demo payment"}
                      </button>
                    </div>
                  )}
                  {order.status === "Expired" && <div className="cart-item-price">Payment time expired; stock was offered to the next customer.</div>}
                </div>
              ))}
            </div>
          </section>

          <section className="cart-card" style={{ padding: "20px" }}>
            <h3 className="section-title">Wishlist</h3>
            <div style={{ marginTop: "10px" }}>
              {wishlist.map((item) => (
                <div key={item} className="cart-item">
                  <span className="cart-item-name">{item}</span>
                  <span className="cart-item-price">Saved</span>
                </div>
              ))}
            </div>
          </section>

          <section className="cart-card" style={{ padding: "20px" }}>
            <h3 className="section-title">Payment & address</h3>
            <div style={{ marginTop: "10px" }}>
              {orders[0] ? (
                <>
                  <div className="cart-item" style={{ display: "block" }}>
                    <strong>Latest payment</strong>
                    <div className="cart-item-price">{orders[0].payment.method} ({orders[0].payment.status})</div>
                  </div>
                  <div className="cart-item" style={{ display: "block" }}>
                    <strong>Latest address</strong>
                    <div className="cart-item-price">{orders[0].delivery.address}</div>
                  </div>
                </>
              ) : <p className="section-subtitle">Payment and address details appear after your first order.</p>}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
