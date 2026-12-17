const crypto = require("node:crypto");
const { randomInt } = require("node:crypto");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const Order = require("../models/Order");
const OtpChallenge = require("../models/OtpChallenge");
const User = require("../models/User");
const getJwtSecret = require("../config/jwtSecret");
const { hashPassword, verifyPassword } = require("../utils/password");

const demoUsers = [];
const developmentOtps = new Map();
const MAX_OTP_ATTEMPTS = 5;

const mailTransport = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    })
  : null;

const isDemoAuthEnabled = () =>
  process.env.NODE_ENV !== "production" && process.env.DEMO_AUTH_ENABLED === "true";

const authStorageAvailable = () => User.db.readyState === 1 || isDemoAuthEnabled();

const ensureAuthStorage = (res) => {
  if (authStorageAvailable()) return true;
  res.status(503).json({ message: "Authentication service is unavailable. Please try again later." });
  return false;
};

const sanitizeUser = (user, latestOrder) => ({
  id: user._id || user.id,
  name: user.name,
  email: user.email,
  phone: user.phone || latestOrder?.account?.phone || "",
  role: user.role || "buyer",
  gstNumber: user.gstNumber || "",
  latestDelivery: latestOrder
    ? {
        name: latestOrder.delivery?.name || "",
        address: latestOrder.delivery?.address || "",
        pincode: latestOrder.delivery?.pincode || "",
      }
    : null,
});

const normalizeIdentifier = (identifier) => {
  const value = String(identifier || "").trim();
  return value.includes("@") ? value.toLowerCase() : value.replace(/\D/g, "");
};

const findUserByIdentifier = async (identifier) => {
  const value = String(identifier || "").trim();
  const normalizedIdentifier = normalizeIdentifier(value);
  if (!value || !normalizedIdentifier) return null;

  if (User.db.readyState === 1) {
    if (value.includes("@")) {
      const escapedEmail = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return User.findOne({ email: new RegExp(`^${escapedEmail}$`, "i") }).select("+password");
    }

    const users = await User.find({ phone: { $exists: true, $ne: "" } }).select("+password");
    return users.find((user) => normalizeIdentifier(user.phone) === normalizedIdentifier) || null;
  }

  if (!isDemoAuthEnabled()) return null;
  return demoUsers.find((user) =>
    value.includes("@")
      ? normalizeIdentifier(user.email) === normalizedIdentifier
      : normalizeIdentifier(user.phone) === normalizedIdentifier
  ) || null;
};

const createUserRecord = async (data) => {
  const userData = { ...data, password: await hashPassword(data.password) };

  if (User.db.readyState === 1) return User.create(userData);
  if (!isDemoAuthEnabled()) throw new Error("Authentication storage is unavailable.");

  const demoUser = {
    id: `demo-${crypto.randomUUID()}`,
    ...userData,
  };
  demoUsers.push(demoUser);
  return demoUser;
};

const configuredDemoAccount = ({ email, password }) => {
  if (!isDemoAuthEnabled()) return null;
  const accounts = [
    {
      email: process.env.DEMO_ADMIN_EMAIL,
      password: process.env.DEMO_ADMIN_PASSWORD,
      name: "Admin",
      role: "admin",
    },
    {
      email: process.env.DEMO_SELLER_EMAIL,
      password: process.env.DEMO_SELLER_PASSWORD,
      name: "Seller",
      role: "seller",
    },
  ];

  return accounts.find((account) =>
    account.email &&
    account.password &&
    normalizeIdentifier(account.email) === normalizeIdentifier(email) &&
    account.password === password
  ) || null;
};

const findOrCreateLoginUser = async ({ email, password, role, gstNumber }) => {
  if (typeof password !== "string" || !password) return null;
  let user = await findUserByIdentifier(email);

  if (user) {
    const result = await verifyPassword(password, user.password);
    if (!result.valid) return null;
    if (result.needsRehash) {
      user.password = await hashPassword(password);
      if (user.save) await user.save();
    }
  } else {
    const demoAccount = configuredDemoAccount({ email, password });
    if (!demoAccount || (role && role !== demoAccount.role)) return null;
    user = await createUserRecord({
      name: demoAccount.name,
      email: demoAccount.email.toLowerCase(),
      password,
      role: demoAccount.role,
      gstNumber: demoAccount.role === "seller" ? (gstNumber || "") : "",
    });
  }

  if (role && user.role !== role) return null;

  if (user.role === "seller" && gstNumber) {
    if (user.gstNumber && user.gstNumber.toUpperCase() !== gstNumber.toUpperCase()) return null;
    if (!user.gstNumber) {
      user.gstNumber = gstNumber;
      if (user.save) await user.save();
    }
  }

  return user;
};

const sendOtpEmail = async (email, otp) => {
  if (!mailTransport) return false;

  await mailTransport.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: "Your PureHarvest login code",
    text: `Your PureHarvest login code is ${otp}. It expires in 10 minutes.`,
  });
  return true;
};

const otpKeyFor = (role, identifier) => `${role}:${normalizeIdentifier(identifier)}`;

const hashOtp = (key, otp) =>
  crypto.createHmac("sha256", getJwtSecret()).update(`${key}:${otp}`).digest("hex");

const storeOtp = async (key, otp) => {
  const challenge = {
    codeHash: hashOtp(key, otp),
    attempts: 0,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  };

  if (User.db.readyState === 1) {
    await OtpChallenge.findOneAndUpdate({ key }, challenge, { upsert: true, new: true });
  } else {
    developmentOtps.set(key, challenge);
  }
};

const verifyOtp = async (key, otp) => {
  const challenge = User.db.readyState === 1
    ? await OtpChallenge.findOne({ key, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_OTP_ATTEMPTS } })
    : developmentOtps.get(key);
  if (!challenge || challenge.expiresAt <= new Date()) return false;

  const expectedHash = Buffer.from(challenge.codeHash, "hex");
  const candidateHash = Buffer.from(hashOtp(key, String(otp)), "hex");
  if (expectedHash.length !== candidateHash.length || !crypto.timingSafeEqual(expectedHash, candidateHash)) {
    if (User.db.readyState === 1) {
      const attempts = challenge.attempts + 1;
      if (attempts >= MAX_OTP_ATTEMPTS) {
        await OtpChallenge.deleteOne({ _id: challenge._id });
      } else {
        await OtpChallenge.updateOne({ _id: challenge._id }, { $inc: { attempts: 1 } });
      }
    } else if (challenge.attempts + 1 >= MAX_OTP_ATTEMPTS) {
      developmentOtps.delete(key);
    } else {
      challenge.attempts += 1;
    }
    return false;
  }

  if (User.db.readyState === 1) {
    const consumed = await OtpChallenge.findOneAndDelete({
      _id: challenge._id,
      codeHash: challenge.codeHash,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: MAX_OTP_ATTEMPTS },
    });
    return Boolean(consumed);
  }

  developmentOtps.delete(key);
  return true;
};

const createTokenResponse = (user) => ({
  token: jwt.sign(
    { id: user._id || user.id, email: user.email, role: user.role },
    getJwtSecret(),
    { expiresIn: "7d" }
  ),
  user: sanitizeUser(user),
});

const handleError = (res, label, error) => {
  console.error(`${label}:`, error);
  res.status(500).json({ message: "Authentication request failed." });
};

exports.register = async (req, res) => {
  if (!ensureAuthStorage(res)) return;

  try {
    const { name, email, phone, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email and password are required." });
    }
    if (role && role !== "buyer") {
      return res.status(403).json({ message: "Public registration is limited to buyer accounts." });
    }
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      return res.status(400).json({ message: "Password must be between 8 and 128 characters." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await findUserByIdentifier(normalizedEmail);
    if (existingUser) return res.status(409).json({ message: "User already exists." });

    const existingPhoneUser = phone ? await findUserByIdentifier(phone) : null;
    if (existingPhoneUser) return res.status(409).json({ message: "Phone number is already registered." });

    const user = await createUserRecord({
      name: name.trim(),
      email: normalizedEmail,
      phone: phone || "",
      password,
      role: "buyer",
      gstNumber: "",
    });

    res.status(201).json(createTokenResponse(user));
  } catch (error) {
    handleError(res, "User registration failed", error);
  }
};

exports.login = async (req, res) => {
  if (!ensureAuthStorage(res)) return;

  try {
    const { email, password, role, gstNumber } = req.body;
    const user = await findOrCreateLoginUser({ email, password, role, gstNumber });
    if (!user) return res.status(401).json({ message: "Invalid credentials." });
    res.json(createTokenResponse(user));
  } catch (error) {
    handleError(res, "User login failed", error);
  }
};

const requestOtp = async ({ identifier, password, role, gstNumber }, res) => {
  if (!identifier || !password) {
    return res.status(400).json({ message: "Email or mobile number and password are required." });
  }
  if (!mailTransport && !isDemoAuthEnabled()) {
    return res.status(503).json({ message: "Email-based login is unavailable until SMTP is configured." });
  }

  const user = await findOrCreateLoginUser({ email: identifier, password, role, gstNumber });
  if (!user || user.role !== role) return res.status(401).json({ message: "Invalid credentials." });

  const otp = String(randomInt(100000, 1000000));
  const key = otpKeyFor(role, identifier);
  await storeOtp(key, otp);
  const sent = await sendOtpEmail(user.email, otp);

  res.json({
    message: sent ? "OTP sent to your registered email address." : "Development OTP generated.",
    identifier,
    delivery: sent ? "email" : "development",
    ...(!sent && isDemoAuthEnabled() ? { developmentOtp: otp } : {}),
  });
};

exports.requestSellerOtp = async (req, res) => {
  if (!ensureAuthStorage(res)) return;
  try {
    const { email, password, gstNumber } = req.body;
    if (!email || !password || !gstNumber) {
      return res.status(400).json({ message: "Seller email, password, and GST number are required." });
    }
    return await requestOtp({ identifier: email, password, role: "seller", gstNumber }, res);
  } catch (error) {
    handleError(res, "Seller OTP request failed", error);
  }
};

exports.verifySellerOtp = async (req, res) => {
  if (!ensureAuthStorage(res)) return;
  try {
    const { email, otp } = req.body;
    const key = otpKeyFor("seller", email);
    if (!email || !await verifyOtp(key, otp)) {
      return res.status(401).json({ message: "Invalid or expired OTP." });
    }

    const user = await findUserByIdentifier(email);
    if (!user || user.role !== "seller") return res.status(401).json({ message: "Seller account not found." });
    return res.json(createTokenResponse(user));
  } catch (error) {
    handleError(res, "Seller OTP verification failed", error);
  }
};

exports.requestBuyerOtp = async (req, res) => {
  if (!ensureAuthStorage(res)) return;
  try {
    const identifier = req.body.identifier || req.body.email;
    return await requestOtp({ identifier, password: req.body.password, role: "buyer" }, res);
  } catch (error) {
    handleError(res, "Buyer OTP request failed", error);
  }
};

exports.verifyBuyerOtp = async (req, res) => {
  if (!ensureAuthStorage(res)) return;
  try {
    const identifier = req.body.identifier || req.body.email;
    const key = otpKeyFor("buyer", identifier);
    if (!identifier || !await verifyOtp(key, req.body.otp)) {
      return res.status(401).json({ message: "Invalid or expired OTP." });
    }

    const user = await findUserByIdentifier(identifier);
    if (!user || user.role !== "buyer") return res.status(401).json({ message: "Buyer account not found." });
    return res.json(createTokenResponse(user));
  } catch (error) {
    handleError(res, "Buyer OTP verification failed", error);
  }
};

exports.getUsers = async (req, res) => {
  try {
    if (User.db.readyState !== 1 || Order.db.readyState !== 1) {
      return res.status(503).json({ message: "Customer data is unavailable. Please try again later." });
    }

    const [users, orders] = await Promise.all([
      User.find().select("-password").sort({ createdAt: -1 }),
      Order.find().select("userId account.phone delivery.name delivery.address delivery.pincode createdAt").sort({ createdAt: -1 }),
    ]);
    const latestOrders = new Map();
    for (const order of orders) {
      if (!latestOrders.has(String(order.userId))) latestOrders.set(String(order.userId), order);
    }

    res.json(users.map((user) => sanitizeUser(user, latestOrders.get(String(user._id)))));
  } catch (error) {
    handleError(res, "User directory request failed", error);
  }
};
