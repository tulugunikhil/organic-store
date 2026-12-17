const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Product = require("../models/Product");
const OrderQueueLock = require("../models/OrderQueueLock");

const PAYMENT_WINDOW_MS = 2 * 60 * 1000;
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
    quantity: item.quantity,
  })),
  delivery: order.delivery,
  payment: order.payment,
  subtotal: order.subtotal,
  deliveryFee: order.deliveryFee,
  total: order.total,
  status: order.status,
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
    { $set: { status: "Expiring", "payment.status": "Expired" } }
  );

  const expiringOrders = await Order.find({ status: "Expiring" });
  for (const order of expiringOrders) {
    await changeReservedStock(order, true);
    await Order.updateOne({ _id: order._id, status: "Expiring" }, { $set: { status: "Expired" } });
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

exports.createOrder = async (req, res) => {
  try {
    if (Order.db.readyState !== 1) {
      return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
    }

    const { account, items, delivery, payment, subtotal, deliveryFee, total } = req.body;
    if (!/^\d{6}$/.test(delivery?.pincode || "")) {
      return res.status(400).json({ message: "A valid six-digit PIN code is required." });
    }
    if (!account?.name || !account?.email || !Array.isArray(items) || items.length === 0 || !delivery?.name || !delivery?.address || !payment?.method) {
      return res.status(400).json({ message: "Account, items, delivery, and payment details are required." });
    }

    const normalizedItems = [];
    for (const item of items) {
      const productId = String(item.productId || item._id || "");
      const quantity = Number(item.quantity || 1);
      const price = Number(item.price);
      if (!String(item.name || "").trim() || !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: "Each order item must have a name, valid price, and whole-number quantity." });
      }
      if (hasInventoryRecord(productId) && !(await Product.exists({ _id: productId }))) {
        return res.status(400).json({ message: "A product in your cart is no longer available. Refresh the store and try again." });
      }
      normalizedItems.push({
        productId,
        name: String(item.name).trim(),
        price,
        quantity,
      });
    }

    const latitude = Number(delivery.location?.latitude);
    const longitude = Number(delivery.location?.longitude);
    const location = Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : undefined;
    const order = await Order.create({
      userId: String(req.user.id),
      userEmail: req.user.email || account.email,
      account: {
        name: account.name,
        email: account.email,
        phone: account.phone || "",
      },
      items: normalizedItems,
      delivery: {
        name: delivery.name,
        address: delivery.address,
        pincode: delivery.pincode,
        ...(location && { location }),
      },
      payment: {
        method: payment.method,
        cardLast4: payment.cardLast4 || "",
        upiId: payment.upiId || "",
        status: "Pending",
      },
      subtotal: Number(subtotal || 0),
      deliveryFee: Number(deliveryFee || 0),
      total: Number(total || 0),
      status: "Queued",
    });
    order.items.forEach((item) => {
      item.reservationId = `${order._id}:${item._id}`;
    });
    await order.save();

    await processWaitingOrders();
    const updatedOrder = await Order.findById(order._id);
    res.status(201).json(sanitizeOrder(updatedOrder));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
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
  try {
    if (Order.db.readyState !== 1) {
      return res.status(503).json({ message: "Order storage is unavailable. Please try again later." });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Order not found." });
    }

    await processWaitingOrders();
    const now = new Date();
    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: String(req.user.id),
        status: "Awaiting payment",
        paymentExpiresAt: { $gt: now },
      },
      { $set: { status: "Placed", "payment.status": "Paid" } },
      { returnDocument: "after" }
    );
    if (!order) {
      return res.status(409).json({ message: "This reservation is no longer available for payment." });
    }

    await changeReservedStock(order, false);
    await Order.updateOne(
      { _id: order._id, status: "Placed", reservationsClearedAt: null },
      { $set: { reservationsClearedAt: new Date() } }
    );
    await processWaitingOrders();
    res.json(sanitizeOrder(order));
  } catch (error) {
    res.status(500).json({ message: error.message });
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
