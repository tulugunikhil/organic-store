import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { isValidUpiId } from "../../utils/checkout";

const methods = [
  { id: "UPI", icon: "⌁", title: "UPI", subtitle: "GPay · PhonePe · Paytm · BHIM" },
  { id: "Card", icon: "▣", title: "Credit / debit card", subtitle: "Visa · Mastercard · RuPay" },
  { id: "Net Banking", icon: "▤", title: "Net banking", subtitle: "Choose your bank securely" },
  { id: "Wallet", icon: "◉", title: "Wallets", subtitle: "Paytm · PhonePe · Amazon Pay" },
  { id: "Cash on Delivery", icon: "⌂", title: "Cash on Delivery", subtitle: "Pay at your doorstep" },
];

const banks = ["HDFC Bank", "ICICI Bank", "State Bank of India", "Axis Bank", "Kotak Mahindra Bank", "Other bank"];
const wallets = ["Paytm", "PhonePe", "Amazon Pay"];
const upiProviders = ["GPay", "PhonePe", "Paytm", "BHIM"];

export default function PaymentMethodSelector({
  paymentMethod,
  setPaymentMethod,
  paymentDetails,
  setPaymentDetails,
  demoEnabled,
  setDemoEnabled,
  codEligible,
}) {
  const reduceMotion = useReducedMotion();
  const [upiVerified, setUpiVerified] = useState(false);
  const upiId = paymentDetails.upiId || "";
  const upiValid = !upiId || isValidUpiId(upiId);

  const updateDetails = (next) => setPaymentDetails((current) => ({ ...current, ...next }));

  return (
    <section className="checkout-payment" aria-labelledby="checkout-payment-heading">
      <div className="checkout-card-heading">
        <span className="checkout-eyebrow">STEP 3 · PAYMENT</span>
        <h2 id="checkout-payment-heading" className="checkout-section-title">Choose how to pay</h2>
        <p>Payment details are handled by your selected payment provider.</p>
      </div>

      <div className="checkout-payment-options" role="radiogroup" aria-label="Payment method">
        {methods.map((method) => {
          const selected = paymentMethod === method.id;
          const disabled = method.id === "Cash on Delivery" && !codEligible;
          return (
            <label
              className={`checkout-payment-option${selected ? " is-selected" : ""}${disabled ? " is-disabled" : ""}`}
              key={method.id}
            >
              <input
                type="radio"
                name="checkout-payment-method"
                value={method.id}
                checked={selected}
                disabled={disabled}
                onChange={() => setPaymentMethod(method.id)}
              />
              <span className="checkout-payment-icon" aria-hidden="true">{method.icon}</span>
              <span className="checkout-payment-copy"><strong>{method.title}</strong><small>{disabled ? "Not available for this order" : method.subtitle}</small></span>
              <span className="checkout-payment-radio" aria-hidden="true">{selected ? "●" : "○"}</span>
            </label>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={paymentMethod}
          className="checkout-method-panel"
          initial={reduceMotion ? false : { opacity: 0, height: 0, y: 8 }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, height: 0, y: -5 }}
          transition={{ duration: reduceMotion ? 0 : 0.22 }}
        >
          {paymentMethod === "UPI" && (
            <div className="checkout-method-content">
              <p className="checkout-method-title">Pay with any UPI app</p>
              <div className="checkout-provider-pills" aria-label="UPI app">
                {upiProviders.map((provider) => (
                  <button
                    type="button"
                    key={provider}
                    className={paymentDetails.upiProvider === provider ? "is-selected" : ""}
                    aria-pressed={paymentDetails.upiProvider === provider}
                    onClick={() => updateDetails({ upiProvider: provider })}
                  >{provider}</button>
                ))}
              </div>
              <label className="checkout-field">
                <span>UPI ID <small>(optional, for provider prefill)</small></span>
                <input
                  inputMode="email"
                  autoComplete="off"
                  aria-invalid={Boolean(upiId) && !upiValid}
                  value={upiId}
                  onChange={(event) => {
                    updateDetails({ upiId: event.target.value });
                    setUpiVerified(false);
                  }}
                  placeholder="name@bank"
                />
              </label>
              {upiId && !upiValid && <span className="checkout-field-error">Enter a UPI ID in name@handle format.</span>}
              {upiId && upiValid && (
                <button
                  type="button"
                  className="checkout-text-button"
                  onClick={() => setUpiVerified(true)}
                >{upiVerified ? "✓ UPI ID format verified" : "Verify UPI ID format"}</button>
              )}
              <p className="checkout-security-copy">Your UPI ID is only used to prefill the secure gateway and is not saved with your order. The gateway confirms the actual payment.</p>
            </div>
          )}

          {paymentMethod === "Card" && (
            <div className="checkout-method-content">
              <div className="checkout-card-preview" aria-hidden="true">
                <span className="checkout-card-chip">▦</span>
                <span className="checkout-card-dots">•••• &nbsp;•••• &nbsp;•••• &nbsp;••••</span>
                <span className="checkout-card-brands">VISA&nbsp;&nbsp; MC&nbsp;&nbsp; RuPay</span>
              </div>
              <p className="checkout-method-title">Secure card checkout</p>
              <p className="checkout-security-copy">Card number, expiry, and CVV are entered only in Razorpay’s hosted checkout. PureHarvest never receives or stores them.</p>
            </div>
          )}

          {paymentMethod === "Net Banking" && (
            <div className="checkout-method-content">
              <label className="checkout-field">
                <span>Select your bank</span>
                <select value={paymentDetails.bank || ""} onChange={(event) => updateDetails({ bank: event.target.value })}>
                  <option value="">Choose a bank</option>
                  {banks.map((bank) => <option key={bank} value={bank}>{bank}</option>)}
                </select>
              </label>
              <p className="checkout-security-copy">You’ll be redirected to your bank by the secure payment gateway.</p>
            </div>
          )}

          {paymentMethod === "Wallet" && (
            <div className="checkout-method-content">
              <span className="checkout-field-label">Choose a wallet</span>
              <div className="checkout-provider-pills">
                {wallets.map((wallet) => (
                  <button
                    type="button"
                    key={wallet}
                    className={paymentDetails.wallet === wallet ? "is-selected" : ""}
                    aria-pressed={paymentDetails.wallet === wallet}
                    onClick={() => updateDetails({ wallet })}
                  >{wallet}</button>
                ))}
              </div>
              <p className="checkout-security-copy">Available wallets depend on your payment provider and account.</p>
            </div>
          )}

          {paymentMethod === "Cash on Delivery" && (
            <div className="checkout-cod-note">
              <span aria-hidden="true">📦</span>
              <div><strong>Pay when your order arrives</strong><p>Cash handling charge, if applicable, is shown in your order total.</p></div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {demoEnabled !== null && paymentMethod !== "Cash on Delivery" && (
        <label className="checkout-demo-toggle">
          <input type="checkbox" checked={demoEnabled} onChange={(event) => setDemoEnabled(event.target.checked)} />
          <span><strong>Sandbox payment simulator</strong><small>Development only — never marks a production payment as paid.</small></span>
          <span className={`checkout-toggle-track${demoEnabled ? " is-on" : ""}`} aria-hidden="true"><i /></span>
        </label>
      )}
    </section>
  );
}
