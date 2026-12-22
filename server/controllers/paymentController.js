const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const { completePrepaidOrder, sanitizeOrder } = require("./orderController");
const { verifyRazorpaySignature } = require("../utils/razorpay");

const isDemoPaymentEnabled = () =>
  process.env.NODE_ENV !== "production" && process.env.PAYMENT_DEMO_ENABLED !== "false";

const getGatewayCredentials = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw Object.assign(new Error("Razorpay test/live credentials are not configured."), { status: 503 });
  }
  return { keyId, keySecret };
};

const requestRazorpay = async (path, method, body) => {
  const { keyId, keySecret } = getGatewayCredentials();
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Razorpay request failed:", data.error?.code || response.status);
    throw Object.assign(new Error("The payment provider could not complete this request."), { status: 502 });
  }
  return data;
};

const findOwnedOrder = async (orderId, userId) => {
  if (!mongoose.isValidObjectId(orderId)) return null;
  return Order.findOne({ _id: orderId, userId: String(userId) });
};

exports.createPaymentOrder = async (req, res) => {
  try {
    if (Order.db.readyState !== 1) {
      return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
    }

    const { orderId } = req.body;
    const order = await findOwnedOrder(orderId, req.user.id);
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.payment.method === "Cash on Delivery") {
      return res.status(400).json({ message: "Cash on Delivery orders do not need a payment gateway order." });
    }
    if (order.status !== "Awaiting payment" || !order.paymentExpiresAt || order.paymentExpiresAt <= new Date()) {
      return res.status(409).json({ message: "This order is not currently available for payment." });
    }

    const { keyId } = getGatewayCredentials();
    const savedGatewayOrderId = order.razorpayOrderId || order.payment.razorpayOrderId;
    if (savedGatewayOrderId) {
      if (savedGatewayOrderId.startsWith("creating:")) {
        return res.status(409).json({ message: "Secure checkout is already being prepared. Please retry in a moment." });
      }
      return res.json({
        keyId,
        orderId: savedGatewayOrderId,
        amount: Math.round(order.total * 100),
        currency: "INR",
        localOrderId: String(order._id),
      });
    }

    const creationToken = `creating:${crypto.randomUUID()}`;
    const claimedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        userId: String(req.user.id),
        status: "Awaiting payment",
        paymentExpiresAt: { $gt: new Date() },
        razorpayOrderId: "",
      },
      {
        $set: {
          razorpayOrderId: creationToken,
          "payment.razorpayOrderId": creationToken,
        },
      },
      { returnDocument: "after" }
    );
    if (!claimedOrder) {
      return res.status(409).json({ message: "Secure checkout is already being prepared. Please retry in a moment." });
    }

    let gatewayOrder;
    try {
      gatewayOrder = await requestRazorpay("/orders", "POST", {
        amount: Math.round(order.total * 100),
        currency: "INR",
        receipt: String(order._id),
        notes: { pureharvestOrderId: String(order._id) },
      });
    } catch (error) {
      await Order.updateOne(
        { _id: order._id, razorpayOrderId: creationToken },
        { $set: { razorpayOrderId: "", "payment.razorpayOrderId": "" } }
      );
      throw error;
    }
    if (!gatewayOrder.id || gatewayOrder.amount !== Math.round(order.total * 100) || gatewayOrder.currency !== "INR") {
      await Order.updateOne(
        { _id: order._id, razorpayOrderId: creationToken },
        { $set: { razorpayOrderId: "", "payment.razorpayOrderId": "" } }
      );
      return res.status(502).json({ message: "The payment provider returned an invalid order." });
    }

    const updated = await Order.findOneAndUpdate(
      { _id: order._id, userId: String(req.user.id), status: "Awaiting payment", razorpayOrderId: creationToken },
      {
        $set: {
          razorpayOrderId: gatewayOrder.id,
          "payment.razorpayOrderId": gatewayOrder.id,
        },
      },
      { returnDocument: "after" }
    );
    if (!updated) {
      const current = await findOwnedOrder(orderId, req.user.id);
      if (!current?.razorpayOrderId) {
        return res.status(409).json({ message: "The order changed while payment was being prepared. Please retry." });
      }
      return res.json({
        keyId,
        orderId: current.razorpayOrderId,
        amount: Math.round(current.total * 100),
        currency: "INR",
        localOrderId: String(current._id),
      });
    }

    res.json({
      keyId,
      orderId: gatewayOrder.id,
      amount: gatewayOrder.amount,
      currency: gatewayOrder.currency,
      localOrderId: String(order._id),
    });
  } catch (error) {
    if (error.status !== 503 && error.status !== 502) {
      console.error("Razorpay order creation failed:", error.message);
    }
    res.status(error.status || 502).json({ message: error.message || "Could not start payment." });
  }
};

exports.verifyPayment = async (req, res) => {
  try {
    if (Order.db.readyState !== 1) {
      return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
    }
    const {
      orderId,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
    } = req.body;
    const order = await findOwnedOrder(orderId, req.user.id);
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.razorpayOrderId !== razorpayOrderId) {
      return res.status(400).json({ message: "Payment does not match this order." });
    }

    const { keySecret } = getGatewayCredentials();
    if (!verifyRazorpaySignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
      secret: keySecret,
    })) {
      return res.status(400).json({ message: "Payment signature is invalid." });
    }

    if (order.status === "Placed" && order.paymentStatus === "Paid"
      && order.razorpayPaymentId === razorpayPaymentId) {
      return res.json(sanitizeOrder(order));
    }

    const payment = await requestRazorpay(`/payments/${encodeURIComponent(razorpayPaymentId)}`, "GET");
    const expectedAmount = Math.round(order.total * 100);
    if (payment.order_id !== razorpayOrderId || payment.amount !== expectedAmount
      || payment.currency !== "INR" || payment.status !== "captured") {
      return res.status(409).json({ message: "Payment is not captured for the expected order amount." });
    }

    try {
      const updated = await completePrepaidOrder({
        orderId: order._id,
        userId: req.user.id,
        paymentUpdate: {
          razorpayPaymentId,
          "payment.razorpayPaymentId": razorpayPaymentId,
          "payment.status": "Paid",
        },
      });
      res.json(updated);
    } catch (error) {
      if (error.status !== 409) throw error;
      try {
        await requestRazorpay(`/payments/${encodeURIComponent(razorpayPaymentId)}/refund`, "POST", {});
      } catch (refundError) {
        console.error("Late Razorpay payment refund failed:", refundError.message);
        return res.status(503).json({
          message: "Payment arrived after the stock reservation expired and automatic refund failed. Contact support with your payment ID.",
        });
      }
      return res.status(409).json({ message: "The stock reservation expired. A refund has been initiated." });
    }
  } catch (error) {
    res.status(error.status || 502).json({ message: error.message || "Could not verify payment." });
  }
};

exports.confirmDemoPayment = async (req, res) => {
  if (!isDemoPaymentEnabled()) {
    return res.status(403).json({ message: "The payment simulator is disabled outside non-production environments." });
  }
  if (Order.db.readyState !== 1) {
    return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
  }

  try {
    const order = await findOwnedOrder(req.body.orderId, req.user.id);
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.payment.method === "Cash on Delivery") {
      return res.status(400).json({ message: "Cash on Delivery orders do not need simulated payment." });
    }
    const updated = await completePrepaidOrder({ orderId: order._id, userId: req.user.id });
    res.json(updated);
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || "Could not confirm demo payment." });
  }
};
