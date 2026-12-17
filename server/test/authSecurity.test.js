const test = require("node:test");
const assert = require("node:assert/strict");
const { hashPassword, verifyPassword } = require("../utils/password");
const getJwtSecret = require("../config/jwtSecret");

test("hashes passwords and verifies them without exposing the original value", async () => {
  const password = "safe-example-password";
  const hashed = await hashPassword(password);

  assert.notEqual(hashed, password);
  assert.match(hashed, /^scrypt\$/);
  assert.deepEqual(await verifyPassword(password, hashed), { valid: true, needsRehash: false });
  assert.deepEqual(await verifyPassword("incorrect-password", hashed), { valid: false, needsRehash: false });
});

test("recognizes legacy plaintext passwords so successful logins can upgrade them", async () => {
  assert.deepEqual(await verifyPassword("legacy-password", "legacy-password"), {
    valid: true,
    needsRehash: true,
  });
  assert.deepEqual(await verifyPassword("incorrect-password", "legacy-password"), {
    valid: false,
    needsRehash: false,
  });
});

test("requires a strong configured JWT secret in production", () => {
  const previousEnvironment = process.env.NODE_ENV;
  const previousSecret = process.env.JWT_SECRET;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.JWT_SECRET;
    assert.throws(getJwtSecret, /JWT_SECRET must be configured/);
    process.env.JWT_SECRET = "too-short";
    assert.throws(getJwtSecret, /at least 32 bytes/);
    process.env.JWT_SECRET = "a".repeat(32);
    assert.equal(getJwtSecret(), "a".repeat(32));
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
