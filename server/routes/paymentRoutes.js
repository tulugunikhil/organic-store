const express = require("express");
const { rateLimit } = require("express-rate-limit");
const authMiddleware = require("../middleware/authMiddleware");
const { createPaymentOrder, verifyPayment, confirmDemoPayment } = require("../controllers/paymentController");

const router = express.Router();
const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many payment attempts. Please try again later." },
});

router.use(authMiddleware, paymentLimiter);
router.post("/create-order", createPaymentOrder);
router.post("/verify", verifyPayment);
router.post("/demo-confirm", confirmDemoPayment);

module.exports = router;
