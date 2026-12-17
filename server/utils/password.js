const crypto = require("node:crypto");
const { promisify } = require("node:util");

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

const hashPassword = async (password) => {
  if (typeof password !== "string") throw new TypeError("Password must be a string.");
  const salt = crypto.randomBytes(16);
  const derivedKey = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString("base64url")}$${derivedKey.toString("base64url")}`;
};

const verifyPassword = async (password, storedPassword) => {
  if (typeof password !== "string" || typeof storedPassword !== "string") {
    return { valid: false, needsRehash: false };
  }

  if (!storedPassword.startsWith("scrypt$")) {
    const candidate = Buffer.from(password);
    const stored = Buffer.from(storedPassword);
    const valid = candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
    return { valid, needsRehash: valid };
  }

  const [, saltValue, keyValue] = storedPassword.split("$");
  if (!saltValue || !keyValue) return { valid: false, needsRehash: false };

  try {
    const salt = Buffer.from(saltValue, "base64url");
    const storedKey = Buffer.from(keyValue, "base64url");
    if (salt.length !== 16 || storedKey.length !== KEY_LENGTH) {
      return { valid: false, needsRehash: false };
    }

    const candidateKey = await scrypt(password, salt, KEY_LENGTH);
    return {
      valid: crypto.timingSafeEqual(candidateKey, storedKey),
      needsRehash: false,
    };
  } catch {
    return { valid: false, needsRehash: false };
  }
};

module.exports = { hashPassword, verifyPassword };
