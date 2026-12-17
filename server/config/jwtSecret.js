const crypto = require("node:crypto");

let developmentSecret;

const getJwtSecret = () => {
  const configuredSecret = process.env.JWT_SECRET;
  if (configuredSecret) {
    if (process.env.NODE_ENV === "production" && Buffer.byteLength(configuredSecret) < 32) {
      throw new Error("JWT_SECRET must be at least 32 bytes in production.");
    }
    return configuredSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be configured in production.");
  }

  if (!developmentSecret) developmentSecret = crypto.randomBytes(32).toString("base64url");
  return developmentSecret;
};

module.exports = getJwtSecret;
