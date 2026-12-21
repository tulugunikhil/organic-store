const crypto = require("node:crypto");
const { randomInt } = require("node:crypto");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const { OAuth2Client } = require("google-auth-library");
const Order = require("../models/Order");
const OtpChallenge = require("../models/OtpChallenge");
const User = require("../models/User");
const getJwtSecret = require("../config/jwtSecret");
const { hashPassword, verifyPassword } = require("../utils/password");

const demoUsers = [];
const developmentOtps = new Map();
const demoLoginFailures = new Map();
const MAX_OTP_ATTEMPTS = 5;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_DURATION_MS = 30 * 60 * 1000;
const googleOAuthClient = new OAuth2Client();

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

const configuredDemoAccount = (email) => {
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
    normalizeIdentifier(account.email) === normalizeIdentifier(email)
  ) || null;
};

const recordDemoLoginFailure = async (email, account) => {
  const key = normalizeIdentifier(email);
  const current = demoLoginFailures.get(key);
  const now = new Date();
  if (current?.lockUntil && current.lockUntil > now) return;

  const attempts = current?.lockUntil && current.lockUntil <= now
    ? 1
    : (current?.attempts || 0) + 1;
  if (attempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
    const lockUntil = new Date(Date.now() + LOGIN_LOCK_DURATION_MS);
    demoLoginFailures.set(key, { attempts, lockUntil });
    await sendLoginLockNotification(account.email, lockUntil);
    return;
  }

  demoLoginFailures.set(key, { attempts, lockUntil: null });
};

const findOrCreateLoginUser = async ({ email, password, role, gstNumber }) => {
  if (typeof password !== "string" || !password) return null;
  let user = await findUserByIdentifier(email);

  if (user) {
    if (isLoginLocked(user)) throw createAccountLockedError(user.lockUntil);
    if (user.lockUntil && !await clearLoginFailures(user)) return null;

    const result = await verifyPassword(password, user.password);
    if (!result.valid) {
      const lockUntil = await recordFailedLogin(user);
      if (lockUntil) throw createAccountLockedError(lockUntil);
      return null;
    }
    if (result.needsRehash) {
      user.password = await hashPassword(password);
      if (user.save) await user.save();
    }
  } else {
    const demoAccount = configuredDemoAccount(email);
    if (!demoAccount || (role && role !== demoAccount.role)) return null;
    const loginFailure = demoLoginFailures.get(normalizeIdentifier(email));
    if (loginFailure?.lockUntil && loginFailure.lockUntil > new Date()) {
      throw createAccountLockedError(loginFailure.lockUntil);
    }
    if (demoAccount.password !== password) {
      await recordDemoLoginFailure(email, demoAccount);
      const updatedFailure = demoLoginFailures.get(normalizeIdentifier(email));
      if (updatedFailure?.lockUntil) throw createAccountLockedError(updatedFailure.lockUntil);
      return null;
    }
    demoLoginFailures.delete(normalizeIdentifier(email));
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

  if (!await clearLoginFailures(user)) return null;
  return user;
};

const sendOtpEmail = async (email, otp, purpose = "login") => {
  if (!mailTransport) return false;

  await mailTransport.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: purpose === "password-reset" ? "Reset your PureHarvest password" : "Your PureHarvest login code",
    text: purpose === "password-reset"
      ? `Your PureHarvest password reset code is ${otp}. It expires in 10 minutes.`
      : `Your PureHarvest login code is ${otp}. It expires in 10 minutes.`,
  });
  return true;
};

const sendLoginLockNotification = async (email, lockUntil) => {
  if (!mailTransport) {
    console.warn("Account lock notification was not sent because SMTP is not configured.");
    return false;
  }

  try {
    await mailTransport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: "Your PureHarvest account was temporarily locked",
      text: `Your account was locked for 30 minutes after five failed sign-in attempts. The lock expires at ${lockUntil.toISOString()}. If this wasn't you, reset your password immediately.`,
    });
    return true;
  } catch (error) {
    console.error("Account lock notification failed:", error.message);
    return false;
  }
};

const isLoginLocked = (user) => user.lockUntil && new Date(user.lockUntil) > new Date();

const clearLoginFailures = async (user) => {
  const now = new Date();
  if (user.save) {
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        $or: [
          { lockUntil: { $exists: false } },
          { lockUntil: null },
          { lockUntil: { $lte: now } },
        ],
      },
      { $set: { failedLoginAttempts: 0, lockUntil: null } },
      { new: true }
    ).select("failedLoginAttempts lockUntil");

    if (!updatedUser) return false;
  } else if (isLoginLocked(user)) {
    return false;
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  return true;
};

const recordFailedLogin = async (user) => {
  const now = new Date();
  if (!user.save) {
    if (isLoginLocked(user)) return user.lockUntil;
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOGIN_LOCK_DURATION_MS);
      await sendLoginLockNotification(user.email, user.lockUntil);
      return user.lockUntil;
    }
    return null;
  }

  const availableLock = {
    $or: [
      { lockUntil: { $exists: false } },
      { lockUntil: null },
      { lockUntil: { $lte: now } },
    ],
  };
  const updatedUser = await User.findOneAndUpdate(
    { _id: user._id, ...availableLock },
    { $inc: { failedLoginAttempts: 1 } },
    { new: true }
  ).select("failedLoginAttempts lockUntil");

  if (!updatedUser) {
    const currentUser = await User.findById(user._id).select("lockUntil");
    return isLoginLocked(currentUser || {}) ? currentUser.lockUntil : null;
  }
  user.failedLoginAttempts = updatedUser.failedLoginAttempts;
  if (updatedUser.failedLoginAttempts < MAX_FAILED_LOGIN_ATTEMPTS) return null;

  const lockUntil = new Date(Date.now() + LOGIN_LOCK_DURATION_MS);
  const lockedUser = await User.findOneAndUpdate(
    { _id: user._id, failedLoginAttempts: { $gte: MAX_FAILED_LOGIN_ATTEMPTS }, ...availableLock },
    { $set: { lockUntil } },
    { new: true }
  ).select("failedLoginAttempts lockUntil");

  if (lockedUser) {
    user.lockUntil = lockedUser.lockUntil;
    await sendLoginLockNotification(user.email, lockedUser.lockUntil);
    return lockedUser.lockUntil;
  }

  const currentUser = await User.findById(user._id).select("lockUntil");
  return isLoginLocked(currentUser || {}) ? currentUser.lockUntil : null;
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
  if (error.code === "ACCOUNT_LOCKED") {
    const minutesRemaining = Math.max(1, Math.ceil((new Date(error.lockUntil) - Date.now()) / 60000));
    return res.status(423).json({
      message: `Sign-in is paused for ${minutesRemaining} more minute(s) after too many failed attempts. Reset your password if this wasn't you.`,
    });
  }

  console.error(`${label}:`, error);
  res.status(500).json({ message: "Authentication request failed." });
};

const createAccountLockedError = (lockUntil) => {
  const error = new Error("Account sign-in is temporarily locked.");
  error.code = "ACCOUNT_LOCKED";
  error.lockUntil = lockUntil;
  return error;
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

exports.googleLogin = async (req, res) => {
  if (!ensureAuthStorage(res)) return;

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({ message: "Google sign-in is not configured." });
  }

  const { credential } = req.body;
  if (typeof credential !== "string" || !credential) {
    return res.status(400).json({ message: "A Google credential is required." });
  }

  let payload;
  try {
    const ticket = await googleOAuthClient.verifyIdToken({ idToken: credential, audience: clientId });
    payload = ticket.getPayload();
  } catch (error) {
    console.warn("Google credential verification failed:", error.message);
    return res.status(401).json({ message: "Google sign-in failed. Please try again." });
  }

  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    return res.status(401).json({ message: "Google sign-in requires a verified email address." });
  }

  try {
    const email = payload.email.trim().toLowerCase();
    let user = await findUserByIdentifier(email);

    if (user) {
      if (user.role !== "buyer") {
        return res.status(403).json({ message: "Google sign-in is available for buyer accounts only." });
      }
      if (isLoginLocked(user)) throw createAccountLockedError(user.lockUntil);
      if (!await clearLoginFailures(user)) {
        return res.status(423).json({ message: "This account is temporarily locked. Try again later." });
      }
    } else {
      user = await createUserRecord({
        name: String(payload.name || email.split("@")[0]).trim(),
        email,
        phone: "",
        password: crypto.randomBytes(32).toString("base64url"),
        role: "buyer",
        gstNumber: "",
      });
    }

    return res.json(createTokenResponse(user));
  } catch (error) {
    handleError(res, "Google login failed", error);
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

exports.requestPasswordReset = async (req, res) => {
  if (!ensureAuthStorage(res)) return;

  try {
    const email = String(req.body.email || "").trim();
    if (!email || !email.includes("@")) {
      return res.status(400).json({ message: "Enter a valid email address." });
    }
    if (!mailTransport && !isDemoAuthEnabled()) {
      return res.status(503).json({ message: "Email-based password reset is unavailable until SMTP is configured." });
    }

    const user = await findUserByIdentifier(email);
    if (!user) {
      return res.json({ message: "If an account exists for that email, a reset code has been sent." });
    }

    const otp = String(randomInt(100000, 1000000));
    const key = otpKeyFor("password-reset", email);
    await storeOtp(key, otp);
    const sent = await sendOtpEmail(user.email, otp, "password-reset");

    res.json({
      message: "If an account exists for that email, a reset code has been sent.",
      ...(!sent && isDemoAuthEnabled() ? { developmentOtp: otp } : {}),
    });
  } catch (error) {
    handleError(res, "Password reset request failed", error);
  }
};

exports.resetPassword = async (req, res) => {
  if (!ensureAuthStorage(res)) return;

  try {
    const email = String(req.body.email || "").trim();
    const { otp, password } = req.body;
    if (!email || !email.includes("@") || !otp || typeof password !== "string") {
      return res.status(400).json({ message: "Email, reset code, and new password are required." });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ message: "Password must be between 8 and 128 characters." });
    }

    const user = await findUserByIdentifier(email);
    const key = otpKeyFor("password-reset", email);
    if (!user || !await verifyOtp(key, otp)) {
      return res.status(401).json({ message: "Invalid or expired reset code." });
    }

    user.password = await hashPassword(password);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    if (user.save) await user.save();
    demoLoginFailures.delete(normalizeIdentifier(email));
    res.json({ message: "Password reset successfully." });
  } catch (error) {
    handleError(res, "Password reset failed", error);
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
