const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { verifyRazorpaySignature } = require("../utils/razorpay");

test("verifies Razorpay HMAC signatures and rejects tampered or malformed signatures", () => {
  const orderId = "order_test_123";
  const paymentId = "pay_test_456";
  const secret = "test-secret";
  const signature = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");

  assert.equal(verifyRazorpaySignature({ orderId, paymentId, signature, secret }), true);
  assert.equal(verifyRazorpaySignature({ orderId, paymentId: "pay_tampered", signature, secret }), false);
  assert.equal(verifyRazorpaySignature({ orderId, paymentId, signature: "not-a-signature", secret }), false);
});
