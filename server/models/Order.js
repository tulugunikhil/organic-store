const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    userEmail: { type: String, required: true },
    account: {
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, default: "" },
    },
    items: [
      {
        productId: String,
        name: { type: String, required: true },
        price: { type: Number, required: true },
        mrp: { type: Number, default: null },
        savings: { type: Number, default: 0 },
        image: { type: String, default: "" },
        quantity: { type: Number, default: 1 },
        reservationId: { type: String, default: "" },
      },
    ],
    delivery: {
      name: { type: String, required: true },
      address: { type: String, required: true },
      pincode: { type: String, required: true },
      phone: { type: String, default: "" },
      house: { type: String, default: "" },
      street: { type: String, default: "" },
      landmark: { type: String, default: "" },
      city: { type: String, default: "" },
      state: { type: String, default: "" },
      type: { type: String, default: "Home" },
      location: {
        latitude: { type: Number },
        longitude: { type: Number },
      },
    },
    payment: {
      method: { type: String, required: true },
      cardLast4: { type: String, default: "" },
      upiId: { type: String, default: "" },
      status: { type: String, default: "Pending" },
      razorpayOrderId: { type: String, default: "" },
      razorpayPaymentId: { type: String, default: "" },
    },
    shippingAddress: {
      name: { type: String, default: "" },
      phone: { type: String, default: "" },
      pincode: { type: String, default: "" },
      house: { type: String, default: "" },
      street: { type: String, default: "" },
      landmark: { type: String, default: "" },
      city: { type: String, default: "" },
      state: { type: String, default: "" },
      type: { type: String, default: "Home" },
      location: {
        latitude: { type: Number },
        longitude: { type: Number },
      },
    },
    paymentMethod: { type: String, default: "" },
    paymentStatus: { type: String, default: "Pending" },
    razorpayOrderId: { type: String, default: "" },
    razorpayPaymentId: { type: String, default: "" },
    orderStatus: { type: String, default: "" },
    couponCode: { type: String, default: "" },
    couponDiscount: { type: Number, default: 0 },
    itemSavings: { type: Number, default: 0 },
    taxableSubtotal: { type: Number, default: 0 },
    gstAmount: { type: Number, default: 0 },
    codFee: { type: Number, default: 0 },
    subtotal: { type: Number, required: true },
    deliveryFee: { type: Number, required: true },
    total: { type: Number, required: true },
    status: { type: String, default: "Queued" },
    paymentExpiresAt: { type: Date, default: null },
    reservationsClearedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
