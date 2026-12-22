import { useContext, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AuthContext } from "../context/AuthContext";
import { CartContext } from "../context/CartContext";
import AddressManager from "../components/checkout/AddressManager";
import CheckoutStepper from "../components/checkout/CheckoutStepper";
import CheckoutSummary from "../components/checkout/CheckoutSummary";
import OrderConfirmation from "../components/checkout/OrderConfirmation";
import PaymentMethodSelector from "../components/checkout/PaymentMethodSelector";
import {
  emptyAddress,
  formatAddress,
  getApiMessage,
  getCartItemId,
  toCheckoutItems,
} from "../utils/checkout";
import { openRazorpayCheckout } from "../utils/razorpayCheckout";

const demoPaymentsAvailable = import.meta.env.DEV
  && import.meta.env.VITE_PAYMENT_DEMO_ENABLED !== "false";

export default function Checkout() {
  const { cart, removeFromCart, updateQuantity, clearCart } = useContext(CartContext);
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const [addresses, setAddresses] = useState([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("Card");
  const [paymentDetails, setPaymentDetails] = useState({});
  const [demoEnabled, setDemoEnabled] = useState(demoPaymentsAvailable);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [order, setOrder] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  const cartItems = useMemo(() => toCheckoutItems(cart), [cart]);
  const pincode = deliveryAddress?.pincode || "";
  const orderIsWaiting = order && ["Queued", "Awaiting payment"].includes(order.status);

  useEffect(() => {
    if (!user?.token) {
      setAddresses([]);
      setDeliveryAddress(null);
      setAddressesLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setAddressesLoading(true);
    fetch("/api/users/addresses", {
      headers: { Authorization: `Bearer ${user.token}` },
      signal: controller.signal,
    })
      .then((response) => getApiMessage(response, "Could not load saved addresses."))
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("Saved address response was invalid.");
        setAddresses(data);
        const preferred = data.find((address) => address.isDefault) || data[0];
        if (preferred) setDeliveryAddress((current) => current || preferred);
      })
      .catch((loadError) => {
        if (loadError.name !== "AbortError") setError(loadError.message || "Could not load saved addresses.");
      })
      .finally(() => setAddressesLoading(false));
    return () => controller.abort();
  }, [user?.token]);

  useEffect(() => {
    if (!user?.token || cartItems.length === 0 || !/^\d{6}$/.test(pincode)) {
      setQuote(null);
      setQuoteLoading(false);
      setQuoteError("");
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setQuoteLoading(true);
      setQuoteError("");
      try {
        const response = await fetch("/api/orders/quote", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${user.token}`,
          },
          body: JSON.stringify({
            items: cartItems,
            pincode,
            paymentMethod,
            couponCode: appliedCoupon,
          }),
          signal: controller.signal,
        });
        const data = await getApiMessage(response, "Could not calculate the order total.");
        setQuote(data);
      } catch (quoteFetchError) {
        if (quoteFetchError.name !== "AbortError") {
          setQuote(null);
          setQuoteError(quoteFetchError.message || "Could not calculate the order total.");
        }
      } finally {
        if (!controller.signal.aborted) setQuoteLoading(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [user?.token, cartItems, pincode, paymentMethod, appliedCoupon]);

  useEffect(() => {
    if (!user?.token || !order?.id || !["Queued", "Awaiting payment"].includes(order.status)) return undefined;
    let active = true;
    const refreshOrder = async () => {
      try {
        const response = await fetch(`/api/orders/${order.id}`, {
          headers: { Authorization: `Bearer ${user.token}` },
        });
        const data = await getApiMessage(response, "Could not refresh order status.");
        if (!active) return;
        if (data.status === "Placed") {
          setOrder(data);
          clearCart();
          setStep(3);
        } else {
          setOrder(data);
        }
      } catch (refreshError) {
        if (active) setError(refreshError.message || "Could not refresh order status.");
      }
    };
    const timer = window.setInterval(refreshOrder, 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [order?.id, order?.status, user?.token, clearCart]);

  useEffect(() => {
    if (!order?.paymentExpiresAt || order.status !== "Awaiting payment") return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [order?.paymentExpiresAt, order?.status]);

  const saveAddress = async (address, addressId) => {
    const response = await fetch(addressId
      ? `/api/users/addresses/${addressId}`
      : "/api/users/addresses", {
      method: addressId ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.token}`,
      },
      body: JSON.stringify(address),
    });
    const savedAddress = await getApiMessage(response, "Could not save this address.");
    setAddresses((current) => addressId
      ? current.map((item) => item._id === addressId ? savedAddress : item)
      : [...current, savedAddress]);
    return savedAddress;
  };

  const deleteAddress = async (addressId) => {
    if (!window.confirm("Delete this saved delivery address?")) return;
    setError("");
    try {
      const response = await fetch(`/api/users/addresses/${addressId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${user.token}` },
      });
      await getApiMessage(response, "Could not delete this address.");
      const remaining = addresses.filter((address) => address._id !== addressId);
      setAddresses(remaining);
      if (deliveryAddress?._id === addressId) {
        setDeliveryAddress(remaining.find((address) => address.isDefault) || remaining[0] || null);
      }
    } catch (deleteError) {
      setError(deleteError.message || "Could not delete this address.");
    }
  };

  const setDefaultAddress = async (addressId) => {
    setError("");
    try {
      const response = await fetch(`/api/users/addresses/${addressId}/default`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${user.token}` },
      });
      const preferred = await getApiMessage(response, "Could not set the default address.");
      setAddresses((current) => current.map((address) => ({
        ...address,
        isDefault: address._id === preferred._id,
      })));
    } catch (defaultError) {
      setError(defaultError.message || "Could not set the default address.");
    }
  };

  const finishOrder = (placedOrder) => {
    setOrder(placedOrder);
    clearCart();
    setError("");
    setStep(3);
  };

  const startPayment = async (pendingOrder) => {
    if (!user?.token || pendingOrder?.status !== "Awaiting payment") return;
    setPaying(true);
    setError("");
    try {
      if (demoEnabled) {
        const response = await fetch("/api/payment/demo-confirm", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${user.token}`,
          },
          body: JSON.stringify({ orderId: pendingOrder.id }),
        });
        const placedOrder = await getApiMessage(response, "Demo payment could not be completed.");
        finishOrder(placedOrder);
        return;
      }

      await openRazorpayCheckout({
        orderId: pendingOrder.id,
        token: user.token,
        prefill: {
          name: deliveryAddress?.name || user.name || "",
          email: user.email || "",
          contact: deliveryAddress?.phone || user.phone || "",
          ...(paymentMethod === "UPI" && paymentDetails.upiId ? { vpa: paymentDetails.upiId } : {}),
        },
        onVerified: finishOrder,
        onError: setError,
        onFinish: () => setPaying(false),
      });
    } catch (paymentError) {
      setError(paymentError.message || "Could not start payment.");
      setPaying(false);
    }
  };

  const placeOrder = async () => {
    setError("");
    if (!user?.token) {
      setError("Sign in to place your order.");
      return;
    }
    if (!deliveryAddress) {
      setError("Add or choose a delivery address first.");
      setStep(1);
      return;
    }
    if (!quote || quoteLoading || !quote.isServiceable) {
      setError(quoteError || "Check that delivery is available for this PIN code.");
      return;
    }
    if (paymentMethod === "Cash on Delivery" && !quote.codEligible) {
      setError("Cash on Delivery is not available for this PIN code or order total.");
      return;
    }
    if (paymentMethod === "UPI" && paymentDetails.upiId
      && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(paymentDetails.upiId.trim())) {
      setError("Enter a valid UPI ID or clear it to choose UPI in the payment gateway.");
      return;
    }

    setSubmitting(true);
    try {
      const address = {
        ...deliveryAddress,
        address: formatAddress(deliveryAddress),
      };
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          account: { name: user.name, email: user.email, phone: user.phone },
          items: cartItems,
          delivery: address,
          paymentMethod,
          couponCode: appliedCoupon,
        }),
      });
      const createdOrder = await getApiMessage(response, "Could not place your order.");
      setOrder(createdOrder);

      if (createdOrder.status === "Placed") {
        finishOrder(createdOrder);
      } else if (createdOrder.status === "Awaiting payment") {
        await startPayment(createdOrder);
      }
    } catch (orderError) {
      setError(orderError.message || "Could not place your order.");
    } finally {
      setSubmitting(false);
    }
  };

  const applyCoupon = (event) => {
    event.preventDefault();
    if (!couponInput.trim()) {
      setQuoteError("Enter a coupon code first.");
      return;
    }
    setAppliedCoupon(couponInput.trim().toUpperCase());
    setQuoteError("");
  };

  const clearCoupon = () => {
    setAppliedCoupon("");
    setCouponInput("");
    setQuoteError("");
  };

  const nextStep = () => {
    setError("");
    if (step === 0) {
      if (!cart.length) return setError("Add at least one product before continuing.");
      setStep(1);
    } else if (step === 1) {
      if (!user?.token) return setError("Sign in to use saved delivery addresses and place an order.");
      if (!deliveryAddress) return setError("Choose or add a delivery address.");
      setStep(2);
    }
  };

  const changeCartQuantity = (id, quantity) => {
    if (quantity <= 0) removeFromCart(id);
    else updateQuantity(id, quantity);
  };

  const estimatedSeconds = order?.paymentExpiresAt
    ? Math.max(0, Math.ceil((new Date(order.paymentExpiresAt).getTime() - now) / 1000))
    : 0;

  return (
    <div className="storefront-shell checkout-shell">
      <nav className="topbar checkout-topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand-block checkout-brand">
            <span className="brand-mark" aria-hidden="true">🌿</span>
            <div>
              <p className="checkout-brand-kicker">PureHarvest</p>
              <h1>Secure checkout</h1>
            </div>
          </Link>
          <Link to="/" className="secondary-btn checkout-back-link">← Continue shopping</Link>
        </div>
      </nav>

      <main className="storefront-main checkout-main">
        <div className="checkout-page-heading">
          <div>
            <span className="checkout-eyebrow">A LITTLE CLOSER TO FRESH</span>
            <h1>Complete your order</h1>
            <p>Thoughtful ingredients, on their way to you.</p>
          </div>
          {user?.email && <span className="checkout-signed-in">Signed in as <strong>{user.email}</strong></span>}
        </div>

        <CheckoutStepper activeStep={step} />

        {error && <div className="checkout-global-error" role="alert">{error}</div>}

        {step === 3 && order ? (
          <OrderConfirmation order={order} onContinueShopping={() => navigate("/")} />
        ) : cart.length === 0 && !orderIsWaiting ? (
          <section className="checkout-empty cart-card">
            <span aria-hidden="true">🧺</span>
            <h2>Your basket is taking a breather</h2>
            <p>Add a few fresh favourites and come back when you’re ready.</p>
            <Link to="/" className="primary-btn">Explore the harvest</Link>
          </section>
        ) : (
          <div className="checkout-layout">
            <div className="checkout-flow-column">
              <AnimatePresence mode="wait" initial={false}>
                <motion.section
                  key={step}
                  className="checkout-flow-card cart-card"
                  initial={reduceMotion ? false : { opacity: 0, x: 16, y: 8 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: -12, y: -4 }}
                  transition={{ duration: reduceMotion ? 0 : 0.24, ease: "easeOut" }}
                >
                  {step === 0 && (
                    <div className="checkout-step-panel">
                      <span className="checkout-eyebrow">STEP 1 · YOUR BASKET</span>
                      <h2 className="checkout-section-title">Review your fresh picks</h2>
                      <p className="checkout-step-description">Adjust quantities here, apply a coupon, then choose where to deliver.</p>
                      <div className="checkout-cart-review">
                        {cart.map((item) => (
                          <div className="checkout-review-row" key={getCartItemId(item)}>
                            <span className="checkout-review-check" aria-hidden="true">✓</span>
                            <div><strong>{item.name}</strong><small>{item.category || "Fresh from our store"}</small></div>
                            <strong>{item.quantity || 1} × ₹{Number(item.price || 0).toLocaleString("en-IN")}</strong>
                          </div>
                        ))}
                      </div>
                      <div className="checkout-step-actions">
                        <Link to="/" className="checkout-text-button">＋ Add more products</Link>
                        <button type="button" className="primary-btn" onClick={nextStep}>Continue to delivery <span aria-hidden="true">→</span></button>
                      </div>
                    </div>
                  )}

                  {step === 1 && (
                    <div className="checkout-step-panel">
                      {!user?.token ? (
                        <div className="checkout-login-required">
                          <span aria-hidden="true">🔐</span>
                          <h2 className="checkout-section-title">Sign in to continue</h2>
                          <p>Saved addresses and order tracking are linked to your account.</p>
                          <Link to="/auth" className="primary-btn">Sign in / create account</Link>
                        </div>
                      ) : (
                        <>
                          <AddressManager
                            token={user.token}
                            addresses={addresses}
                            selectedAddress={deliveryAddress}
                            onSelectAddress={setDeliveryAddress}
                            onSaveAddress={saveAddress}
                            onDeleteAddress={deleteAddress}
                            onSetDefault={setDefaultAddress}
                            loading={addressesLoading}
                          />
                          <div className="checkout-step-actions">
                            <button type="button" className="secondary-btn" onClick={() => setStep(0)}>← Back to cart</button>
                            <button type="button" className="primary-btn" onClick={nextStep} disabled={!deliveryAddress}>Continue to payment <span aria-hidden="true">→</span></button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {step === 2 && (
                    <div className="checkout-step-panel">
                      {!user?.token ? (
                        <div className="checkout-login-required">
                          <h2 className="checkout-section-title">Sign in to pay securely</h2>
                          <Link to="/auth" className="primary-btn">Sign in / create account</Link>
                        </div>
                      ) : (
                        <>
                          <div className="checkout-delivery-chip">
                            <span aria-hidden="true">⌖</span>
                            <span><small>Delivering to</small><strong>{deliveryAddress?.name} · {deliveryAddress?.city}, {deliveryAddress?.pincode}</strong></span>
                            <button type="button" onClick={() => setStep(1)}>Change</button>
                          </div>
                          <PaymentMethodSelector
                            paymentMethod={paymentMethod}
                            setPaymentMethod={(method) => {
                              setPaymentMethod(method);
                              setError("");
                            }}
                            paymentDetails={paymentDetails}
                            setPaymentDetails={setPaymentDetails}
                            demoEnabled={demoPaymentsAvailable ? demoEnabled : null}
                            setDemoEnabled={setDemoEnabled}
                            codEligible={Boolean(quote?.codEligible)}
                          />
                          {order && (
                            <div className={`checkout-order-state is-${order.status.toLowerCase().replace(/\s+/g, "-")}`} role="status" aria-live="polite">
                              <strong>{order.status === "Queued" ? "Reserving your fresh picks…" : order.status === "Awaiting payment" ? "Your items are reserved" : order.status}</strong>
                              {order.status === "Queued" && <p>Your order is in the inventory queue. We’ll open payment as soon as stock is reserved.</p>}
                              {order.status === "Awaiting payment" && (
                                <>
                                  <p>Complete payment within {Math.floor(estimatedSeconds / 60)}:{String(estimatedSeconds % 60).padStart(2, "0")}.</p>
                                  <button type="button" className="primary-btn" onClick={() => startPayment(order)} disabled={paying || estimatedSeconds === 0}>
                                    {paying ? "Opening secure checkout…" : demoEnabled ? "Complete sandbox payment" : "Pay securely"}
                                  </button>
                                </>
                              )}
                              {order.status === "Expired" && <p>This reservation expired. Your cart is unchanged; place a new order to try again.</p>}
                            </div>
                          )}
                          <div className="checkout-step-actions">
                            <button type="button" className="secondary-btn" onClick={() => setStep(1)}>← Back to address</button>
                            {!order && (
                              <button type="button" className="primary-btn" onClick={placeOrder} disabled={submitting || quoteLoading || !quote?.isServiceable}>
                                {submitting ? "Preparing your order…" : paymentMethod === "Cash on Delivery" ? "Place cash-on-delivery order" : "Place order & continue to payment"}
                              </button>
                            )}
                            {order?.status === "Expired" && (
                              <button type="button" className="primary-btn" onClick={() => { setOrder(null); setError(""); }}>Try checkout again</button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </motion.section>
              </AnimatePresence>
            </div>

            <CheckoutSummary
              cart={cart}
              quote={quote}
              quoteLoading={quoteLoading}
              quoteError={quoteError}
              couponInput={couponInput}
              setCouponInput={setCouponInput}
              appliedCoupon={appliedCoupon}
              onApplyCoupon={applyCoupon}
              onClearCoupon={clearCoupon}
              onChangeQuantity={changeCartQuantity}
              canEditCart={step === 0}
            />
          </div>
        )}

        {step === 3 && <p className="checkout-aftercare">Questions about your order? Visit your <Link to="/user">profile and order history</Link>.</p>}
      </main>
    </div>
  );
}
