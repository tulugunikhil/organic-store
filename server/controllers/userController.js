const mongoose = require("mongoose");
const User = require("../models/User");

const isValidUserId = (id) => mongoose.isValidObjectId(id);
let nominatimQueue = Promise.resolve();
let lastNominatimRequestAt = 0;

const requireDatabase = (res) => {
  if (User.db.readyState === 1) return true;
  res.status(503).json({ message: "Address storage is unavailable. Please try again later." });
  return false;
};

const cleanText = (value, maxLength) => String(value || "").trim().slice(0, maxLength);

const normalizeAddress = (body) => {
  const latitude = Number(body.location?.latitude);
  const longitude = Number(body.location?.longitude);
  const location = Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
    && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
    ? { latitude, longitude }
    : undefined;

  return {
    name: cleanText(body.name, 80),
    phone: String(body.phone || "").replace(/\D/g, ""),
    pincode: String(body.pincode || "").replace(/\D/g, ""),
    house: cleanText(body.house, 120),
    street: cleanText(body.street, 160),
    landmark: cleanText(body.landmark, 120),
    city: cleanText(body.city, 80),
    state: cleanText(body.state, 80),
    type: ["Home", "Work", "Other"].includes(body.type) ? body.type : "Home",
    isDefault: Boolean(body.isDefault),
    ...(location && { location }),
  };
};

const validateAddress = (address) => {
  if (address.name.length < 2) return "Enter the recipient's full name.";
  if (!/^\d{10}$/.test(address.phone)) return "Enter a valid 10-digit mobile number.";
  if (!/^\d{6}$/.test(address.pincode)) return "Enter a valid six-digit PIN code.";
  if (!address.house || !address.street || !address.city || !address.state) {
    return "House/flat, street, city, and state are required.";
  }
  return "";
};

const unsetOtherDefaults = (user, exceptId) => {
  for (const address of user.addresses) {
    if (String(address._id) !== String(exceptId)) address.isDefault = false;
  }
};

exports.getAddresses = async (req, res) => {
  if (!requireDatabase(res)) return;
  if (!isValidUserId(req.user.id)) return res.status(404).json({ message: "User not found." });

  try {
    const user = await User.findById(req.user.id).select("addresses");
    if (!user) return res.status(404).json({ message: "User not found." });
    res.json(user.addresses || []);
  } catch (error) {
    res.status(500).json({ message: "Could not load saved addresses." });
  }
};

exports.createAddress = async (req, res) => {
  if (!requireDatabase(res)) return;
  if (!isValidUserId(req.user.id)) return res.status(404).json({ message: "User not found." });

  const address = normalizeAddress(req.body);
  const validationMessage = validateAddress(address);
  if (validationMessage) return res.status(400).json({ message: validationMessage });

  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found." });
    address.isDefault = address.isDefault || user.addresses.length === 0;
    if (address.isDefault) unsetOtherDefaults(user, "");
    user.addresses.push(address);
    await user.save();
    res.status(201).json(user.addresses[user.addresses.length - 1]);
  } catch (error) {
    res.status(400).json({ message: error.message || "Could not save this address." });
  }
};

exports.updateAddress = async (req, res) => {
  if (!requireDatabase(res)) return;
  if (!isValidUserId(req.user.id)) return res.status(404).json({ message: "User not found." });
  if (!mongoose.isValidObjectId(req.params.addressId)) return res.status(404).json({ message: "Address not found." });

  const address = normalizeAddress(req.body);
  const validationMessage = validateAddress(address);
  if (validationMessage) return res.status(400).json({ message: validationMessage });

  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found." });
    const savedAddress = user.addresses.id(req.params.addressId);
    if (!savedAddress) return res.status(404).json({ message: "Address not found." });

    Object.assign(savedAddress, address);
    if (address.isDefault) unsetOtherDefaults(user, savedAddress._id);
    await user.save();
    res.json(savedAddress);
  } catch (error) {
    res.status(400).json({ message: error.message || "Could not update this address." });
  }
};

exports.deleteAddress = async (req, res) => {
  if (!requireDatabase(res)) return;
  if (!isValidUserId(req.user.id)) return res.status(404).json({ message: "User not found." });
  if (!mongoose.isValidObjectId(req.params.addressId)) return res.status(404).json({ message: "Address not found." });

  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found." });
    const savedAddress = user.addresses.id(req.params.addressId);
    if (!savedAddress) return res.status(404).json({ message: "Address not found." });
    const wasDefault = savedAddress.isDefault;
    savedAddress.deleteOne();
    if (wasDefault && user.addresses.length) user.addresses[0].isDefault = true;
    await user.save();
    res.json({ message: "Address deleted." });
  } catch (error) {
    res.status(500).json({ message: "Could not delete this address." });
  }
};

exports.setDefaultAddress = async (req, res) => {
  if (!requireDatabase(res)) return;
  if (!isValidUserId(req.user.id)) return res.status(404).json({ message: "User not found." });
  if (!mongoose.isValidObjectId(req.params.addressId)) return res.status(404).json({ message: "Address not found." });

  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found." });
    const address = user.addresses.id(req.params.addressId);
    if (!address) return res.status(404).json({ message: "Address not found." });
    unsetOtherDefaults(user, address._id);
    address.isDefault = true;
    await user.save();
    res.json(address);
  } catch (error) {
    res.status(500).json({ message: "Could not update the default address." });
  }
};

const fetchNominatim = async (url, options) => {
  const run = async () => {
    const wait = Math.max(0, 1000 - (Date.now() - lastNominatimRequestAt));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastNominatimRequestAt = Date.now();
    return fetch(url, options);
  };

  const result = nominatimQueue.then(run, run);
  nominatimQueue = result.then(() => undefined, () => undefined);
  return result;
};

exports.reverseGeocode = async (req, res) => {
  const latitude = Number(req.query.lat);
  const longitude = Number(req.query.lon);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
    || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return res.status(400).json({ message: "Valid latitude and longitude are required." });
  }

  const endpoint = process.env.GEOCODING_API_URL || "https://nominatim.openstreetmap.org/reverse";
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    addressdetails: "1",
    zoom: "18",
  }).toString();
  const headers = {
    "User-Agent": `PureHarvest/1.0${process.env.GEOCODING_CONTACT ? ` (${process.env.GEOCODING_CONTACT})` : ""}`,
    "Accept-Language": "en",
  };
  if (process.env.GEOCODING_API_KEY) {
    headers.Authorization = `Bearer ${process.env.GEOCODING_API_KEY}`;
  }

  try {
    const response = endpoint.includes("nominatim.openstreetmap.org")
      ? await fetchNominatim(url, { headers, signal: AbortSignal.timeout(8000) })
      : await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Geocoder returned ${response.status}`);
    const result = await response.json();
    const parts = result.address || {};
    res.json({
      house: parts.house_number || "",
      street: parts.road || parts.pedestrian || parts.path || "",
      landmark: parts.neighbourhood || parts.suburb || "",
      city: parts.city || parts.town || parts.village || parts.city_district || parts.county || "",
      state: parts.state || "",
      pincode: String(parts.postcode || "").replace(/\D/g, "").slice(0, 6),
      displayName: result.display_name || "",
    });
  } catch (error) {
    console.warn("Reverse geocoding failed:", error.message);
    res.status(502).json({ message: "Address lookup is temporarily unavailable. Enter your address manually." });
  }
};
