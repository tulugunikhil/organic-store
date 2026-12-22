import { formatMoney, getCartItemId } from "../../utils/checkout";

export default function CheckoutSummary({
  cart,
  quote,
  quoteLoading,
  quoteError,
  couponInput,
  setCouponInput,
  appliedCoupon,
  onApplyCoupon,
  onClearCoupon,
  onChangeQuantity,
  canEditCart,
}) {
  const fallbackSubtotal = cart.reduce(
    (sum, item) => sum + Number(item.price || 0) * Math.max(1, Number(item.quantity) || 1),
    0
  );
  const subtotal = quote?.subtotal ?? fallbackSubtotal;
  const rows = quote?.items || cart.map((item) => ({
    ...item,
    productId: getCartItemId(item),
    quantity: Math.max(1, Number(item.quantity) || 1),
    lineTotal: Number(item.price || 0) * Math.max(1, Number(item.quantity) || 1),
    savings: 0,
  }));

  return (
    <aside className="checkout-summary cart-card" aria-label="Order summary">
      <div className="checkout-summary-heading">
        <div>
          <span className="checkout-eyebrow">YOUR HARVEST</span>
          <h2 className="checkout-section-title">Order summary</h2>
        </div>
        <span className="checkout-item-count">
          {cart.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0)} items
        </span>
      </div>

      <div className="checkout-summary-items">
        {rows.length ? rows.map((item) => (
          <div className="checkout-summary-item" key={item.productId || item._id || item.name}>
            <div className="checkout-summary-thumb" aria-hidden="true">
              {item.image ? <img src={item.image} alt="" /> : <span>🌿</span>}
            </div>
            <div className="checkout-summary-product">
              <strong>{item.name}</strong>
              <span>{formatMoney(item.price)} · {item.quantity} unit{item.quantity === 1 ? "" : "s"}</span>
              {item.savings > 0 && <small>You save {formatMoney(item.savings)}</small>}
              {canEditCart && (
                <div className="checkout-quantity" aria-label={`Quantity for ${item.name}`}>
                  <button
                    type="button"
                    aria-label={`Decrease ${item.name} quantity`}
                    onClick={() => onChangeQuantity(item.productId || item._id || item.name, item.quantity - 1)}
                  >−</button>
                  <span>{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Increase ${item.name} quantity`}
                    onClick={() => onChangeQuantity(item.productId || item._id || item.name, item.quantity + 1)}
                  >+</button>
                </div>
              )}
            </div>
            <strong className="checkout-line-total">{formatMoney(item.lineTotal)}</strong>
          </div>
        )) : (
          <p className="checkout-summary-empty">Your cart is waiting for something fresh.</p>
        )}
      </div>

      <form className="checkout-coupon" onSubmit={onApplyCoupon}>
        <label htmlFor="checkout-coupon">Coupon code</label>
        <div className="checkout-coupon-row">
          <input
            id="checkout-coupon"
            value={couponInput}
            onChange={(event) => setCouponInput(event.target.value.toUpperCase())}
            placeholder="Try HARVEST10"
            autoComplete="off"
            disabled={Boolean(appliedCoupon)}
          />
          {appliedCoupon ? (
            <button type="button" className="checkout-coupon-apply" onClick={onClearCoupon}>Remove</button>
          ) : (
            <button type="submit" className="checkout-coupon-apply">Apply</button>
          )}
        </div>
        {appliedCoupon && <span className="checkout-coupon-success">✓ {appliedCoupon} applied</span>}
      </form>

      {quoteError && <p className="checkout-inline-error" role="alert">{quoteError}</p>}

      <div className="checkout-totals" aria-live="polite">
        <div><span>Items subtotal</span><strong>{formatMoney(subtotal)}</strong></div>
        {(quote?.itemSavings > 0) && <div className="checkout-saving"><span>Product savings</span><strong>−{formatMoney(quote.itemSavings)}</strong></div>}
        {(quote?.couponDiscount > 0) && <div className="checkout-saving"><span>Coupon discount</span><strong>−{formatMoney(quote.couponDiscount)}</strong></div>}
        <div><span>GST</span><strong>{quote ? formatMoney(quote.gstAmount) : "Add PIN to calculate"}</strong></div>
        <div>
          <span>Delivery</span>
          <strong>{quote ? (quote.deliveryFee === 0 ? "Free" : formatMoney(quote.deliveryFee)) : "Add PIN to calculate"}</strong>
        </div>
        {quote?.codFee > 0 && <div><span>Cash handling</span><strong>{formatMoney(quote.codFee)}</strong></div>}
        {quote && (
          <div className="checkout-grand-total">
            <span>Total <small>incl. applicable charges</small></span>
            <strong>{formatMoney(quote.total)}</strong>
          </div>
        )}
        {quoteLoading && <span className="checkout-quote-status" role="status">Updating your total…</span>}
        {quote?.isServiceable === false && <span className="checkout-inline-error" role="alert">Delivery is not available for this PIN code.</span>}
        {quote?.isServiceable && (
          <span className="checkout-serviceable">✓ Delivery available to this PIN code</span>
        )}
        {quote?.isServiceable && subtotal < quote.freeDeliveryThreshold && (
          <span className="checkout-delivery-hint">Free delivery over {formatMoney(quote.freeDeliveryThreshold)}</span>
        )}
      </div>
      <p className="checkout-secure-note"><span aria-hidden="true">🔒</span> Secure checkout · Prices confirmed by the store</p>
    </aside>
  );
}
