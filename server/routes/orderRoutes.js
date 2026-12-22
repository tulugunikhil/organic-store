const express = require("express");
const { createOrder, quoteOrder, getMyOrders, getOrder, confirmPayment, getAllOrders } = require("../controllers/orderController");
const authMiddleware = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/requireAdmin");

const router = express.Router();

router.post("/", authMiddleware, createOrder);
router.post("/quote", authMiddleware, quoteOrder);
router.get("/mine", authMiddleware, getMyOrders);
router.get("/:id", authMiddleware, getOrder);
router.post("/:id/pay", authMiddleware, confirmPayment);
router.get("/", authMiddleware, requireAdmin, getAllOrders);

module.exports = router;
