const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateCheckoutQuote } = require("../services/checkoutPricing");

const withCheckoutSettings = (settings, callback) => {
  const previous = {};
  for (const [name, value] of Object.entries(settings)) {
    previous[name] = process.env[name];
    process.env[name] = value;
  }
  try {
    return callback();
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
};

const product = {
  _id: "507f1f77bcf86cd799439011",
  name: "Organic lentils",
  price: 100,
  mrp: 130,
  gstRate: 5,
};

test("quotes quantity, product savings, coupon, GST, delivery, and COD fees from catalog prices", () =>
  withCheckoutSettings({
    CHECKOUT_COUPON_CODE: "HARVEST10",
    CHECKOUT_COUPON_PERCENT: "10",
    CHECKOUT_COUPON_MAX_DISCOUNT: "250",
    FREE_DELIVERY_THRESHOLD: "999",
    DELIVERY_FEE: "49",
    COD_FEE: "25",
    COD_MAX_ORDER_TOTAL: "20000",
    DELIVERY_SERVICEABLE_PINCODES: "",
    COD_BLOCKED_PINCODES: "",
  }, () => {
    const quote = calculateCheckoutQuote({
      products: [product],
      items: [
        { productId: product._id, quantity: 1 },
        { productId: product._id, quantity: 1 },
      ],
      pincode: "560001",
      paymentMethod: "Cash on Delivery",
      couponCode: "harvest10",
    });

    assert.equal(quote.items[0].quantity, 2);
    assert.equal(quote.subtotal, 200);
    assert.equal(quote.itemSavings, 60);
    assert.equal(quote.couponDiscount, 20);
    assert.equal(quote.gstAmount, 9);
    assert.equal(quote.deliveryFee, 49);
    assert.equal(quote.codFee, 25);
    assert.equal(quote.total, 263);
    assert.equal(quote.isServiceable, true);
    assert.equal(quote.codEligible, true);
  }));

test("rejects unknown coupons and unserviceable PIN codes", () =>
  withCheckoutSettings({
    CHECKOUT_COUPON_CODE: "HARVEST10",
    DELIVERY_SERVICEABLE_PINCODES: "110001,400001",
  }, () => {
    assert.throws(() => calculateCheckoutQuote({
      products: [product],
      items: [{ productId: product._id, quantity: 1 }],
      pincode: "110001",
      paymentMethod: "Card",
      couponCode: "NOTREAL",
    }), /coupon code is not valid/i);

    const quote = calculateCheckoutQuote({
      products: [product],
      items: [{ productId: product._id, quantity: 1 }],
      pincode: "560001",
      paymentMethod: "Card",
    });
    assert.equal(quote.isServiceable, false);
  }));

test("uses trusted fallback catalog entries without accepting client-supplied prices", () => {
  const fallback = { _id: "sample-1", name: "Rice", price: 599 };
  const quote = calculateCheckoutQuote({
    products: [fallback],
    items: [{ productId: fallback._id, name: "Forged", price: 1, quantity: 1 }],
    pincode: "560001",
    paymentMethod: "UPI",
  });
  assert.equal(quote.items[0].name, "Rice");
  assert.equal(quote.items[0].price, 599);
});
