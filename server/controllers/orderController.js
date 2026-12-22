const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Product = require("../models/Product");
const OrderQueueLock = require("../models/OrderQueueLock");
const { fallbackProducts } = require("./productController");
const { calculateCheckoutQuote } = require("../services/checkoutPricing");

const PAYMENT_WINDOW_MS = Number(process.env.ORDER_PAYMENT_WINDOW_MINUTES || 10) * 60 * 1000;
const QUEUE_LOCK_MS = 60 * 1000;
let queueProcessing;

const sanitizeOrder = (order) => ({
  id: order._id || order.id,
  userId: order.userId,
  userEmail: order.userEmail,
  account: order.account,
  items: order.items.map((item) => ({
    productId: item.productId,
    name: item.name,
    price: item.price,
    mrp: item.mrp,
    savings: item.savings || 0,
    image: item.image || "",
    quantity: item.quantity,
  })),
  delivery: order.delivery,
  shippingAddress: order.shippingAddress || order.delivery,
  payment: order.payment,
  paymentMethod: order.paymentMethod || order.payment?.method,
  paymentStatus: order.paymentStatus || order.payment?.status,
  razorpayOrderId: order.razorpayOrderId || order.payment?.razorpayOrderId || "",
  razorpayPaymentId: order.razorpayPaymentId || order.payment?.razorpayPaymentId || "",
  subtotal: order.subtotal,
  deliveryFee: order.deliveryFee,
  itemSavings: order.itemSavings || 0,
  couponCode: order.couponCode || "",
  couponDiscount: order.couponDiscount || 0,
  taxableSubtotal: order.taxableSubtotal || order.subtotal,
  gstAmount: order.gstAmount || 0,
  codFee: order.codFee || 0,
  total: order.total,
  status: order.status || order.orderStatus,
  orderStatus: order.orderStatus || order.status,
  paymentExpiresAt: order.paymentExpiresAt || null,
  createdAt: order.createdAt || new Date().toISOString(),
});

const hasInventoryRecord = (productId) => /^[a-f\d]{24}$/i.test(productId || "");

const changeReservedStock = async (order, restoreStock) => {
  for (const item of order.items) {
    if (!item.reservationId || !hasInventoryRecord(item.productId)) continue;

    if (restoreStock) {
      await Product.updateOne(
        { _id: item.productId, "activeReservations.reservationId": item.reservationId },
        {
          $inc: { stock: Number(item.quantity || 1) },
          $pull: { activeReservations: { reservationId: item.reservationId } },
        }
      );
    } else {
      await Product.updateOne(
        { _id: item.productId, "activeReservations.reservationId": item.reservationId },
        { $pull: { activeReservations: { reservationId: item.reservationId } } }
      );
    }
  }
};

const reserveOrderStock = async (order) => {
  const reservedItems = [];

  for (const item of order.items) {
    if (!hasInventoryRecord(item.productId)) continue;

    const existingReservation = await Product.exists({
      _id: item.productId,
      "activeReservations.reservationId": item.reservationId,
    });
    if (existingReservation) {
      reservedItems.push(item);
      continue;
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: item.productId,
        stock: { $gte: Number(item.quantity || 1) },
        "activeReservations.reservationId": { $ne: item.reservationId },
      },
      {
        $inc: { stock: -Number(item.quantity || 1) },
        $push: {
          activeReservations: {
            reservationId: item.reservationId,
            quantity: Number(item.quantity || 1),
          },
        },
      },
      { new: true }
    );

    if (!product) {
      await changeReservedStock({ items: reservedItems }, true);
      return false;
    }
    reservedItems.push(item);
  }

  return true;
};

const expireOrders = async () => {
  const now = new Date();
  await Order.updateMany(
    { status: "Awaiting payment", paymentExpiresAt: { $lte: now } },
    { $set: { status: "Expiring", orderStatus: "Expiring", paymentStatus: "Expired", "payment.status": "Expired" } }
  );

  const expiringOrders = await Order.find({ status: "Expiring" });
  for (const order of expiringOrders) {
    await changeReservedStock(order, true);
    await Order.updateOne(
      { _id: order._id, status: "Expiring" },
      { $set: { status: "Expired", orderStatus: "Expired" } }
    );
  }
};

const clearCompletedReservations = async () => {
  const completedOrders = await Order.find({
    status: "Placed",
    reservationsClearedAt: null,
    $or: [{ "payment.method": "Cash on Delivery" }, { "payment.status": "Paid" }],
  });
  for (const order of completedOrders) {
    await changeReservedStock(order, false);
    await Order.updateOne(
      { _id: order._id, status: "Placed", reservationsClearedAt: null },
      { $set: { reservationsClearedAt: new Date() } }
    );
  }
};

const processQueueWithLock = async () => {
  if (Order.db.readyState !== 1) return;

  const token = crypto.randomBytes(16).toString("hex");
  let lock;
  try {
    lock = await OrderQueueLock.findOneAndUpdate(
      { _id: "payment-queue", expiresAt: { $lte: new Date() } },
      { $set: { token, expiresAt: new Date(Date.now() + QUEUE_LOCK_MS) } },
      { returnDocument: "after", upsert: true }
    );
  } catch (error) {
    if (error.code === 11000) return;
    throw error;
  }
  if (!lock || lock.token !== token) return;

  try {
    await expireOrders();
    await clearCompletedReservations();

    const queuedOrders = await Order.find({ status: "Queued" }).sort({ createdAt: 1, _id: 1 });
    const blockedProductIds = new Set();
    for (const order of queuedOrders) {
      const inventoryProductIds = order.items
        .map((item) => String(item.productId || ""))
        .filter(hasInventoryRecord);
      if (inventoryProductIds.some((productId) => blockedProductIds.has(productId))) {
        inventoryProductIds.forEach((productId) => blockedProductIds.add(productId));
        continue;
      }

      await OrderQueueLock.updateOne(
        { _id: "payment-queue", token },
        { $set: { expiresAt: new Date(Date.now() + QUEUE_LOCK_MS) } }
      );

      const reserved = await reserveOrderStock(order);
      if (!reserved) {
        inventoryProductIds.forEach((productId) => blockedProductIds.add(productId));
        continue;
      }

      const requiresPayment = order.payment.method !== "Cash on Delivery";
      const nextStatus = requiresPayment ? "Awaiting payment" : "Placed";
      const updatedOrder = await Order.findOneAndUpdate(
        { _id: order._id, status: "Queued" },
        {
          $set: {
            status: nextStatus,
            orderStatus: nextStatus,
            paymentExpiresAt: requiresPayment ? new Date(Date.now() + PAYMENT_WINDOW_MS) : null,
          },
        },
        { returnDocument: "after" }
      );

      if (!updatedOrder) {
        await changeReservedStock(order, true);
      } else if (!requiresPayment) {
        await changeReservedStock(updatedOrder, false);
        await Order.updateOne(
          { _id: updatedOrder._id, status: "Placed", reservationsClearedAt: null },
          { $set: { reservationsClearedAt: new Date() } }
        );
      }
    }
  } finally {
    await OrderQueueLock.updateOne(
      { _id: "payment-queue", token },
      { $set: { token: "", expiresAt: new Date(0) } }
    );
  }
};

const processWaitingOrders = async () => {
  if (queueProcessing) return queueProcessing;
  queueProcessing = processQueueWithLock().finally(() => {
    queueProcessing = null;
  });
  return queueProcessing;
};

exports.processWaitingOrders = processWaitingOrders;
exports.sanitizeOrder = sanitizeOrder;

const loadCartProducts = async (items) => {
  const ids = [...new Set(items.map((item) => String(item.productId || item._id || "")))];
  const mongoIds = ids.filter(hasInventoryRecord);
  const storedProducts = mongoIds.length ? await Product.find({ _id: { $in: mongoIds } }) : [];
  const storedIds = new Set(storedProducts.map((product) => String(product._id)));
  const fallbackIds = new Set(ids.filter((id) => !hasInventoryRecord(id)));
  const sampleProducts = fallbackProducts.filter((product) => fallbackIds.has(product._id));
  return [...storedProducts, ...sampleProducts].filter((product) => !hasInventoryRecord(String(product._id)) || storedIds.has(String(product._id)));
};

exports.quoteOrder = async (req, res) => {
  try {
    if (Order.db.readyState !== 1 || Product.db.readyState !== 1) {
      return res.status(503).json({ message: "Checkout is unavailable until product and order storage are connected." });
    }

    const items = req.body.items;
    const products = await loadCartProducts(items || []);
    const quote = calculateCheckoutQuote({
      products,
      items,
      pincode: req.body.pincode,
      paymentMethod: req.body.paymentMethod || "Card",
      couponCode: req.body.couponCode,
    });
    res.json(quote);
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || "Could not calculate checkout total." });
  }
};

exports.createOrder = async (req, res) => {
  try {
    if (Order.db.readyState !== 1 || Product.db.readyState !== 1) {
      return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
    }

    const { items, delivery } = req.body;
    const paymentMethod = String(req.body.paymentMethod || req.body.payment?.method || "Card");
    const allowedPaymentMethods = ["UPI", "Card", "Net Banking", "Wallet", "Cash on Delivery"];
    if (!allowedPaymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ message: "Select a supported payment method." });
    }
    if (!Array.isArray(items) || items.length === 0 || !delivery?.name) {
      return res.status(400).json({ message: "Cart items and a delivery contact are required." });
    }

    const products = await loadCartProducts(items);
    const quote = calculateCheckoutQuote({
      products,
      items,
      pincode: delivery.pincode,
      paymentMethod,
      couponCode: req.body.couponCode,
    });
    if (!quote.isServiceable) {
      return res.status(400).json({ message: "Delivery is not available for this PIN code." });
    }
    if (paymentMethod === "Cash on Delivery" && !quote.codEligible) {
      return res.status(400).json({ message: "Cash on Delivery is not available for this PIN code or order total." });
    }

    const normalizedAddress = {
      name: String(delivery.name).trim(),
      phone: String(delivery.phone || req.body.account?.phone || "").replace(/\D/g, "").slice(-10),
      pincode: String(delivery.pincode),
      house: String(delivery.house || "").trim(),
      street: String(delivery.street || "").trim(),
      landmark: String(delivery.landmark || "").trim(),
      city: String(delivery.city || "").trim(),
      state: String(delivery.state || "").trim(),
      type: ["Home", "Work", "Other"].includes(delivery.type) ? delivery.type : "Home",
    };
    const addressLine = String(delivery.address || [
      normalizedAddress.house,
      normalizedAddress.street,
      normalizedAddress.landmark,
      normalizedAddress.city,
      normalizedAddress.state,
      normalizedAddress.pincode,
    ].filter(Boolean).join(", ")).trim();
    if (!addressLine) return res.status(400).json({ message: "A delivery address is required." });

    const latitude = Number(delivery.location?.latitude);
    const longitude = Number(delivery.location?.longitude);
    const location = Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
      && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
      ? { latitude, longitude }
      : undefined;
    const accountName = String(req.body.account?.name || req.user.name || delivery.name).trim();
    const accountEmail = String(req.user.email || req.body.account?.email || "").trim().toLowerCase();
    if (!accountName || !accountEmail) {
      return res.status(400).json({ message: "A valid signed-in account is required to place this order." });
    }

    const order = await Order.create({
      userId: String(req.user.id),
      userEmail: accountEmail,
      account: {
        name: accountName,
        email: accountEmail,
        phone: normalizedAddress.phone,
      },
      items: quote.items.map((item) => ({
        productId: item.productId,
        name: item.name,
        price: item.price,
        mrp: item.mrp,
        savings: item.savings,
        image: item.image,
        quantity: item.quantity,
      })),
      delivery: {
        ...normalizedAddress,
        address: addressLine,
        pincode: delivery.pincode,
        ...(location && { location }),
      },
      shippingAddress: {
        ...normalizedAddress,
        ...(location && { location }),
      },
      payment: {
        method: paymentMethod,
        status: "Pending",
      },
      paymentMethod,
      paymentStatus: "Pending",
      subtotal: quote.subtotal,
      itemSavings: quote.itemSavings,
      couponCode: quote.couponCode,
      couponDiscount: quote.couponDiscount,
      taxableSubtotal: quote.taxableSubtotal,
      gstAmount: quote.gstAmount,
      deliveryFee: quote.deliveryFee,
      codFee: quote.codFee,
      total: quote.total,
      status: "Queued",
      orderStatus: "Queued",
    });
    order.items.forEach((item) => {
      item.reservationId = `${order._id}:${item._id}`;
    });
    await order.save();

    await processWaitingOrders();
    const updatedOrder = await Order.findById(order._id);
    res.status(201).json(sanitizeOrder(updatedOrder));
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || "Could not create the order." });
  }
};

exports.completePrepaidOrder = async ({ orderId, userId, paymentUpdate = {} }) => {
  await processWaitingOrders();
  const now = new Date();
  const order = await Order.findOneAndUpdate(
    {
      _id: orderId,
      userId: String(userId),
      status: "Awaiting payment",
      paymentExpiresAt: { $gt: now },
    },
    {
      $set: {
        status: "Placed",
        orderStatus: "Placed",
        paymentStatus: "Paid",
        "payment.status": "Paid",
        ...paymentUpdate,
      },
    },
    { returnDocument: "after" }
  );
  if (!order) {
    const alreadyPaid = await Order.findOne({
      _id: orderId,
      userId: String(userId),
      status: "Placed",
      paymentStatus: "Paid",
    });
    if (alreadyPaid) return sanitizeOrder(alreadyPaid);
    throw Object.assign(new Error("This reservation is no longer available for payment."), { status: 409 });
  }

  await changeReservedStock(order, false);
  await Order.updateOne(
    { _id: order._id, status: "Placed", reservationsClearedAt: null },
    { $set: { reservationsClearedAt: new Date() } }
  );
  await processWaitingOrders();
  return sanitizeOrder(await Order.findById(order._id));
};

exports.getMyOrders = async (req, res) => {
  try {
    if (Order.db.readyState !== 1) {
      return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
    }

    await processWaitingOrders();
    const orders = await Order.find({ userId: String(req.user.id) }).sort({ createdAt: -1 });
    res.json(orders.map(sanitizeOrder));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getOrder = async (req, res) => {
  try {
    if (Order.db.readyState !== 1) {
      return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Order not found." });
    }

    await processWaitingOrders();
    const order = await Order.findOne({ _id: req.params.id, userId: String(req.user.id) });
    if (!order) return res.status(404).json({ message: "Order not found." });
    res.json(sanitizeOrder(order));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.confirmPayment = async (req, res) => {
  if (process.env.NODE_ENV === "production" || process.env.PAYMENT_DEMO_ENABLED === "false") {
    return res.status(403).json({ message: "The payment simulator is disabled outside non-production environments." });
  }
  if (Order.db.readyState !== 1) {
    return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: "Order not found." });
  }

  try {
    const updated = await exports.completePrepaidOrder({
      orderId: req.params.id,
      userId: req.user.id,
    });
    res.json(updated);
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || "Could not confirm demo payment." });
  }
};

exports.getAllOrders = async (_req, res) => {
  try {
    if (Order.db.readyState !== 1) {
      return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
    }

    await processWaitingOrders();
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json(orders.map(sanitizeOrder));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
