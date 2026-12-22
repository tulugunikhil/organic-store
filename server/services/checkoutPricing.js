const DEFAULT_DELIVERY_FEE = 49;
const DEFAULT_FREE_DELIVERY_THRESHOLD = 999;
const DEFAULT_COD_FEE = 25;
const DEFAULT_GST_RATE = 5;

const numericSetting = (name, fallback) => {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

const configuredPins = (name) =>
  String(process.env[name] || "")
    .split(",")
    .map((pin) => pin.trim())
    .filter(Boolean);

const createCheckoutError = (status, message) => Object.assign(new Error(message), { status });

const calculateCheckoutQuote = ({ products, items, pincode, paymentMethod, couponCode }) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw createCheckoutError(400, "Add at least one product before checkout.");
  }
  if (!/^\d{6}$/.test(String(pincode || ""))) {
    throw createCheckoutError(400, "Enter a valid six-digit PIN code.");
  }

  const productById = new Map(products.map((product) => [String(product._id), product]));
  const quantities = new Map();
  for (const item of items) {
    const productId = String(item.productId || item._id || "");
    const quantity = Number(item.quantity || 1);
    if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw createCheckoutError(400, "Cart items must include a valid product and a quantity from 1 to 99.");
    }
    const combinedQuantity = (quantities.get(productId) || 0) + quantity;
    if (combinedQuantity > 99) {
      throw createCheckoutError(400, "Each product can have a maximum quantity of 99.");
    }
    quantities.set(productId, combinedQuantity);
  }

  const quoteItems = [];
  for (const [productId, quantity] of quantities) {
    const product = productById.get(productId);
    if (!product) {
      throw createCheckoutError(400, "A product in your cart is no longer available. Refresh the store and try again.");
    }

    const price = Number(product.price);
    const listedMrp = Number(product.mrp);
    if (!Number.isFinite(price) || price < 0) {
      throw createCheckoutError(400, "A product in your cart has an invalid price.");
    }

    const mrp = Number.isFinite(listedMrp) && listedMrp >= price ? listedMrp : price;
    quoteItems.push({
      productId,
      name: product.name,
      image: product.image || "",
      quantity,
      price,
      mrp,
      savings: Math.round((mrp - price) * quantity),
      lineTotal: Math.round(price * quantity),
      gstRate: product.gstRate === null || product.gstRate === undefined
        ? numericSetting("GST_RATE_PERCENT", DEFAULT_GST_RATE)
        : Number(product.gstRate),
    });
  }

  const subtotal = quoteItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const itemSavings = quoteItems.reduce((sum, item) => sum + item.savings, 0);
  const normalizedCoupon = String(couponCode || "").trim().toUpperCase();
  const configuredCoupon = String(process.env.CHECKOUT_COUPON_CODE || "HARVEST10").trim().toUpperCase();
  const couponPercent = numericSetting("CHECKOUT_COUPON_PERCENT", 10);
  const couponCap = numericSetting("CHECKOUT_COUPON_MAX_DISCOUNT", 250);
  if (normalizedCoupon && normalizedCoupon !== configuredCoupon) {
    throw createCheckoutError(400, "That coupon code is not valid.");
  }
  const couponDiscount = normalizedCoupon
    ? Math.min(Math.round(subtotal * couponPercent / 100), couponCap)
    : 0;
  const taxableSubtotal = Math.max(0, subtotal - couponDiscount);
  const gstAmount = quoteItems.reduce((sum, item) => {
    const allocation = subtotal ? (item.lineTotal / subtotal) * couponDiscount : 0;
    const taxableLine = Math.max(0, item.lineTotal - allocation);
    const rate = Number.isFinite(item.gstRate) && item.gstRate >= 0 && item.gstRate <= 28
      ? item.gstRate
      : numericSetting("GST_RATE_PERCENT", DEFAULT_GST_RATE);
    return sum + Math.round(taxableLine * rate / 100);
  }, 0);

  const deliveryPins = configuredPins("DELIVERY_SERVICEABLE_PINCODES");
  const blockedCodPins = configuredPins("COD_BLOCKED_PINCODES");
  const isServiceable = deliveryPins.length === 0 || deliveryPins.includes(String(pincode));
  const deliveryFee = isServiceable && taxableSubtotal < numericSetting("FREE_DELIVERY_THRESHOLD", DEFAULT_FREE_DELIVERY_THRESHOLD)
    ? numericSetting("DELIVERY_FEE", DEFAULT_DELIVERY_FEE)
    : 0;
  const totalBeforeCod = taxableSubtotal + gstAmount + deliveryFee;
  const codMaxTotal = numericSetting("COD_MAX_ORDER_TOTAL", 20000);
  const codEligible = isServiceable && !blockedCodPins.includes(String(pincode)) && totalBeforeCod <= codMaxTotal;
  const codFee = paymentMethod === "Cash on Delivery" && codEligible
    ? numericSetting("COD_FEE", DEFAULT_COD_FEE)
    : 0;

  return {
    items: quoteItems,
    subtotal,
    itemSavings,
    couponCode: normalizedCoupon,
    couponDiscount,
    taxableSubtotal,
    gstAmount,
    deliveryFee,
    codFee,
    total: Math.round(totalBeforeCod + codFee),
    currency: "INR",
    freeDeliveryThreshold: numericSetting("FREE_DELIVERY_THRESHOLD", DEFAULT_FREE_DELIVERY_THRESHOLD),
    isServiceable,
    codEligible,
  };
};

module.exports = { calculateCheckoutQuote, createCheckoutError };
