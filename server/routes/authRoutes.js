const express = require("express");
const { register, login, getUsers, requestSellerOtp, verifySellerOtp, requestBuyerOtp, verifyBuyerOtp } = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/requireAdmin");
const { rateLimit } = require("express-rate-limit");
const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many authentication attempts. Please try again later." },
});
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many OTP attempts. Please try again later." },
});

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/seller/request-otp", authLimiter, otpLimiter, requestSellerOtp);
router.post("/seller/verify-otp", otpLimiter, verifySellerOtp);
router.post("/buyer/request-otp", authLimiter, otpLimiter, requestBuyerOtp);
router.post("/buyer/verify-otp", otpLimiter, verifyBuyerOtp);
router.get("/users", authMiddleware, requireAdmin, getUsers);

module.exports = router;
