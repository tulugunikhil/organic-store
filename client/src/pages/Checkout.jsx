import { useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CartContext } from "../context/CartContext";
import { AuthContext } from "../context/AuthContext";

export default function Checkout() {
  const { cart, removeFromCart } = useContext(CartContext);
  const { user } = useContext(AuthContext);
  const [form, setForm] = useState({
    name: "",
    address: "",
    pincode: "",
    location: null,
    card: "",
    upi: "",
    paymentMethod: "Card",
  });
  const [submitted, setSubmitted] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [currentOrder, setCurrentOrder] = useState(null);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");

  useEffect(() => {
    if (!orderId || !user?.token || !["Queued", "Awaiting payment"].includes(currentOrder?.status)) return undefined;

    let active = true;
    const refreshOrder = async () => {
      try {
        const response = await fetch(`/api/orders/${orderId}`, {
          headers: { Authorization: `Bearer ${user.token}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not refresh order status.");
        if (active) setCurrentOrder(data);
      } catch (refreshError) {
        if (active) setError(refreshError.message || "Could not refresh order status.");
      }
    };

    const timer = window.setInterval(refreshOrder, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [orderId, user?.token, currentOrder?.status]);

  useEffect(() => {
    if (!currentOrder?.paymentExpiresAt) {
      setSecondsRemaining(0);
      return undefined;
    }

    const updateTimeRemaining = () => {
      setSecondsRemaining(Math.max(0, Math.ceil((new Date(currentOrder.paymentExpiresAt).getTime() - Date.now()) / 1000)));
    };
    updateTimeRemaining();
    const timer = window.setInterval(updateTimeRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [currentOrder?.paymentExpiresAt]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setLocationMessage("Location is unavailable in this browser. Enter your address and PIN code manually.");
      return;
    }

    setLocating(true);
    setLocationMessage("Finding your location...");
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const location = { latitude: coords.latitude, longitude: coords.longitude };
      setForm((current) => ({ ...current, location }));

      try {
        const query = new URLSearchParams({
          format: "jsonv2",
          lat: String(coords.latitude),
          lon: String(coords.longitude),
          addressdetails: "1",
          zoom: "18",
        });
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${query}`);
        if (!response.ok) throw new Error("Address lookup failed");

        const result = await response.json();
        const parts = result.address || {};
        const street = [parts.house_number, parts.road].filter(Boolean).join(" ");
        const locality = parts.neighbourhood || parts.suburb || parts.village || parts.town || parts.city_district;
        const city = parts.city || parts.town || parts.city_district || parts.county;
        const address = [...new Set([street, locality, city, parts.state].filter(Boolean))].join(", ");
        const pincode = String(parts.postcode || "").replace(/\D/g, "").slice(0, 6);

        setForm((current) => ({
          ...current,
          address: address || result.display_name || current.address,
          pincode: pincode || current.pincode,
        }));
        setLocationMessage(pincode ? "Address and PIN code found. Check the details before ordering." : "Address found. Enter your six-digit PIN code to continue.");
      } catch {
        setLocationMessage("Location captured, but the address lookup failed. Enter your address and PIN code manually.");
      } finally {
        setLocating(false);
      }
    }, (geoError) => {
      setLocationMessage(geoError.code === geoError.PERMISSION_DENIED
        ? "Location permission was denied. Enter your address and PIN code manually."
        : "Could not find your location. Enter your address and PIN code manually.");
      setLocating(false);
    }, { enableHighAccuracy: true, timeout: 15000 });
  };

  const subtotal = useMemo(() => {
    return cart.reduce((total, item) => total + Number(item.price || 0), 0);
  }, [cart]);

  const deliveryFee = cart.length > 0 ? 399 : 0;
  const total = subtotal + deliveryFee;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!user?.token) {
      setError(user ? "Your sign-in session needs refreshing. Please sign in again before placing your order." : "Please log in before placing an order.");
      return;
    }

    try {
      setLoading(true);
      const digits = form.card.replace(/\D/g, "");
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
        body: JSON.stringify({
          account: { name: user.name || form.name, email: user.email, phone: user.phone || "" },
          items: cart,
          delivery: { name: form.name, address: form.address, pincode: form.pincode, location: form.location },
          payment: { method: form.paymentMethod, cardLast4: digits.slice(-4), upiId: form.paymentMethod === "UPI" ? form.upi : "" },
          subtotal,
          deliveryFee,
          total,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not place order");
      setOrderId(data.id);
      setCurrentOrder(data);
      setSubmitted(true);
    } catch (err) {
      setError(err.message || "Could not place order");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (!user?.token || !orderId) return;

    try {
      setConfirmingPayment(true);
      setError("");
      const response = await fetch(`/api/orders/${orderId}/pay`, {
        method: "POST",
        headers: { Authorization: `Bearer ${user.token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not confirm payment.");
      setCurrentOrder(data);
    } catch (paymentError) {
      setError(paymentError.message || "Could not confirm payment.");
    } finally {
      setConfirmingPayment(false);
    }
  };

  return (
    <div className="storefront-shell">
      <nav className="topbar">
        <div className="topbar-inner">
          <div className="brand-block">
            <span className="brand-mark">🌿</span>
            <div>
              <p style={{ margin: 0, fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.2em", color: "#2e7d32", textTransform: "uppercase" }}>PureHarvest</p>
              <h1>Checkout</h1>
            </div>
          </div>
          <Link to="/" className="secondary-btn" style={{ textDecoration: "none" }}>
            Back to shop
          </Link>
        </div>
      </nav>

      <main className="storefront-main">
        <div className="content-grid" style={{ gridTemplateColumns: "1.1fr 0.9fr" }}>
          <section className="cart-card" style={{ padding: "24px" }}>
            <h2 className="section-title">Delivery details</h2>
            <p className="section-subtitle">We’ll bring your organic order to your doorstep.</p>

            {error && <div style={{ marginTop: "14px", background: "#fde8e8", color: "#b91c1c", borderRadius: "12px", padding: "10px 12px" }}>{error}</div>}

            <form onSubmit={handleSubmit} style={{ marginTop: "18px" }}>
              <label style={{ display: "block", marginBottom: "10px" }}>
                <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>Name</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                />
              </label>

              <label style={{ display: "block", marginBottom: "10px" }}>
                <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>Address</span>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                />
              </label>

              <button type="button" className="secondary-btn" onClick={handleUseLocation} disabled={locating} style={{ marginBottom: "8px" }}>
                {locating ? "Finding location..." : "Use my location"}
              </button>
              {locationMessage && <p role="status" style={{ margin: "0 0 12px", color: "#516159", fontSize: "0.86rem" }}>{locationMessage}</p>}
              <label style={{ display: "block", marginBottom: "14px" }}>
                <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>PIN code</span>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, "") })}
                  placeholder="6-digit PIN code"
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                />
              </label>
              <p style={{ margin: "-6px 0 14px", color: "#5f6b61", fontSize: "0.78rem" }}>
                Your coordinates are shared with <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> only when you request location lookup.
              </p>

              <div style={{ marginBottom: "14px" }}>
                <span style={{ display: "block", marginBottom: "8px", fontWeight: 700 }}>Payment method</span>
                <p style={{ margin: "0 0 8px", color: "#5f6b61", fontSize: "0.82rem" }}>
                  Online payment confirmation is simulated for this demo; no card or UPI payment is processed.
                </p>
                <div style={{ display: "grid", gap: "8px" }}>
                  {[
                    "Card",
                    "UPI",
                    "Cash on Delivery",
                  ].map((method) => (
                    <label key={method} style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 10px", border: "1px solid #e7ddc7", borderRadius: "10px", background: form.paymentMethod === method ? "#edf8eb" : "#fffaf1" }}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={form.paymentMethod === method}
                        onChange={() => setForm({ ...form, paymentMethod: method })}
                      />
                      <span>{method}</span>
                    </label>
                  ))}
                </div>
              </div>

              {form.paymentMethod === "Card" && (
                <label style={{ display: "block", marginBottom: "10px" }}>
                  <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>Card number</span>
                  <input
                    required
                    value={form.card}
                    onChange={(e) => setForm({ ...form, card: e.target.value })}
                    placeholder="XXXX XXXX XXXX 1234"
                    style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                  />
                </label>
              )}

              {form.paymentMethod === "UPI" && (
                <label style={{ display: "block", marginBottom: "10px" }}>
                  <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>UPI ID</span>
                  <input
                    required
                    value={form.upi}
                    onChange={(e) => setForm({ ...form, upi: e.target.value })}
                    placeholder="yourname@upi"
                    style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                  />
                </label>
              )}

              <button className="primary-btn" type="submit" disabled={loading || submitted} style={{ width: "100%", marginTop: "6px" }}>
                {loading ? "Saving order..." : submitted ? "Order submitted" : "Place order"}
              </button>
            </form>

            {submitted && (
              <div role="status" style={{ marginTop: "16px", background: "#edf8eb", borderRadius: "14px", padding: "12px", color: "#246b35" }}>
                <strong>Thanks, {form.name || "friend"}! Order {orderId}.</strong>
                {currentOrder?.status === "Queued" && (
                  <p style={{ margin: "8px 0 0" }}>You’re in the product queue. Your 2-minute payment window starts when stock is reserved.</p>
                )}
                {currentOrder?.status === "Awaiting payment" && (
                  <div style={{ marginTop: "8px" }}>
                    <p style={{ margin: "0 0 8px" }}>
                      Stock is reserved. Complete payment within {Math.floor(secondsRemaining / 60)}:{String(secondsRemaining % 60).padStart(2, "0")} or this reservation will expire and pass to the next customer.
                    </p>
                    <button className="primary-btn" type="button" onClick={handleConfirmPayment} disabled={confirmingPayment || secondsRemaining === 0}>
                      {confirmingPayment ? "Confirming..." : "Complete demo payment"}
                    </button>
                  </div>
                )}
                {currentOrder?.status === "Expired" && (
                  <p style={{ margin: "8px 0 0" }}>The payment window expired and the reserved stock was offered to the next customer in the queue.</p>
                )}
                {currentOrder?.status === "Placed" && (
                  <p style={{ margin: "8px 0 0" }}>
                    {currentOrder.payment.status === "Paid" ? "Payment confirmed." : "Order placed. Payment is due on delivery."}
                  </p>
                )}
              </div>
            )}
          </section>

          <aside className="cart-card" style={{ padding: "24px" }}>
            <h3 className="section-title">Order summary</h3>
            <p className="section-subtitle">Review your basket before payment.</p>

            {cart.length === 0 ? (
              <div className="cart-empty" style={{ marginTop: "14px" }}>Your cart is empty.</div>
            ) : (
              <div style={{ marginTop: "14px" }}>
                {cart.map((item) => (
                  <div key={item._id || item.name} className="cart-item" style={{ flexDirection: "column", alignItems: "flex-start" }}>
                    <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className="cart-item-name">{item.name}</span>
                      <button onClick={() => removeFromCart(item._id || item.name)} className="remove-btn">
                        Remove
                      </button>
                    </div>
                    <span className="cart-item-price">
                      {new Intl.NumberFormat("en-IN", {
                        style: "currency",
                        currency: "INR",
                        maximumFractionDigits: 0,
                      }).format(Number(item.price))}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: "18px", borderTop: "1px solid #eee2c8", paddingTop: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                <span>Subtotal</span>
                <strong>
                  {new Intl.NumberFormat("en-IN", {
                    style: "currency",
                    currency: "INR",
                    maximumFractionDigits: 0,
                  }).format(subtotal)}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                <span>Delivery</span>
                <strong>
                  {new Intl.NumberFormat("en-IN", {
                    style: "currency",
                    currency: "INR",
                    maximumFractionDigits: 0,
                  }).format(deliveryFee)}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.05rem", fontWeight: 800 }}>
                <span>Total</span>
                <strong>
                  {new Intl.NumberFormat("en-IN", {
                    style: "currency",
                    currency: "INR",
                    maximumFractionDigits: 0,
                  }).format(total)}
                </strong>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
