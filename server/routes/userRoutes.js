const express = require("express");
const { rateLimit } = require("express-rate-limit");
const authMiddleware = require("../middleware/authMiddleware");
const {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  reverseGeocode,
} = require("../controllers/userController");

const router = express.Router();
const geocodeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many location lookups. Please wait before trying again." },
});

router.use(authMiddleware);
router.get("/addresses", getAddresses);
router.post("/addresses", createAddress);
router.get("/addresses/reverse-geocode", geocodeLimiter, reverseGeocode);
router.patch("/addresses/:addressId/default", setDefaultAddress);
router.put("/addresses/:addressId", updateAddress);
router.delete("/addresses/:addressId", deleteAddress);

module.exports = router;
