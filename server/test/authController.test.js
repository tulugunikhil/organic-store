const test = require("node:test");
const assert = require("node:assert/strict");
const previousSmtpHost = process.env.SMTP_HOST;
delete process.env.SMTP_HOST;
const authController = require("../controllers/authController");
if (previousSmtpHost === undefined) delete process.env.SMTP_HOST;
else process.env.SMTP_HOST = previousSmtpHost;

const createResponse = () => ({
  statusCode: 200,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("public registration rejects privileged roles before persistence", async () => {
  const previousDemoSetting = process.env.DEMO_AUTH_ENABLED;
  process.env.DEMO_AUTH_ENABLED = "true";

  try {
    for (const role of ["seller", "admin"]) {
      const response = {
        statusCode: 200,
        body: null,
        status(statusCode) {
          this.statusCode = statusCode;
          return this;
        },
        json(body) {
          this.body = body;
          return this;
        },
      };

      await authController.register({
        body: { name: "Test User", email: "test@example.invalid", password: "example-password", role },
      }, response);

      assert.equal(response.statusCode, 403);
      assert.match(response.body.message, /limited to buyer accounts/);
    }
  } finally {
    if (previousDemoSetting === undefined) delete process.env.DEMO_AUTH_ENABLED;
    else process.env.DEMO_AUTH_ENABLED = previousDemoSetting;
  }
});

test("password reset uses a one-time email code and stores a hashed password", async () => {
  const previousDemoSetting = process.env.DEMO_AUTH_ENABLED;
  process.env.DEMO_AUTH_ENABLED = "true";
  const email = `reset-${Date.now()}@example.invalid`;

  try {
    const unknownEmailRequest = createResponse();
    await authController.requestPasswordReset({
      body: { email: `unknown-${email}` },
    }, unknownEmailRequest);
    assert.equal(unknownEmailRequest.statusCode, 200);
    assert.match(unknownEmailRequest.body.message, /If an account exists/);
    assert.equal(unknownEmailRequest.body.developmentOtp, undefined);

    const registration = createResponse();
    await authController.register({
      body: { name: "Reset User", email, password: "original-password" },
    }, registration);
    assert.equal(registration.statusCode, 201);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failedLogin = createResponse();
      await authController.login({ body: { email, password: "incorrect-password" } }, failedLogin);
      assert.equal(failedLogin.statusCode, attempt === 4 ? 423 : 401);
    }

    const lockedLogin = createResponse();
    await authController.login({ body: { email, password: "original-password" } }, lockedLogin);
    assert.equal(lockedLogin.statusCode, 423);
    assert.match(lockedLogin.body.message, /Sign-in is paused/);

    const resetRequest = createResponse();
    await authController.requestPasswordReset({ body: { email } }, resetRequest);
    assert.equal(resetRequest.statusCode, 200);
    assert.match(resetRequest.body.message, /If an account exists/);
    assert.match(resetRequest.body.developmentOtp, /^\d{6}$/);

    const shortPasswordReset = createResponse();
    await authController.resetPassword({
      body: { email, otp: resetRequest.body.developmentOtp, password: "short" },
    }, shortPasswordReset);
    assert.equal(shortPasswordReset.statusCode, 400);

    const invalidReset = createResponse();
    await authController.resetPassword({
      body: { email, otp: "invalid", password: "replacement-password" },
    }, invalidReset);
    assert.equal(invalidReset.statusCode, 401);

    const reset = createResponse();
    await authController.resetPassword({
      body: { email, otp: resetRequest.body.developmentOtp, password: "replacement-password" },
    }, reset);
    assert.equal(reset.statusCode, 200);

    const oldPasswordLogin = createResponse();
    await authController.login({ body: { email, password: "original-password" } }, oldPasswordLogin);
    assert.equal(oldPasswordLogin.statusCode, 401);

    const newPasswordLogin = createResponse();
    await authController.login({ body: { email, password: "replacement-password" } }, newPasswordLogin);
    assert.equal(newPasswordLogin.statusCode, 200);

    const reusedCode = createResponse();
    await authController.resetPassword({
      body: { email, otp: resetRequest.body.developmentOtp, password: "another-password" },
    }, reusedCode);
    assert.equal(reusedCode.statusCode, 401);
  } finally {
    if (previousDemoSetting === undefined) delete process.env.DEMO_AUTH_ENABLED;
    else process.env.DEMO_AUTH_ENABLED = previousDemoSetting;
  }
});

test("Google sign-in reports missing OAuth configuration without verifying a token", async () => {
  const previousDemoSetting = process.env.DEMO_AUTH_ENABLED;
  const previousGoogleClientId = process.env.GOOGLE_CLIENT_ID;
  process.env.DEMO_AUTH_ENABLED = "true";
  delete process.env.GOOGLE_CLIENT_ID;

  try {
    const response = createResponse();
    await authController.googleLogin({ body: { credential: "unused" } }, response);
    assert.equal(response.statusCode, 503);
    assert.match(response.body.message, /Google sign-in is not configured/);
  } finally {
    if (previousDemoSetting === undefined) delete process.env.DEMO_AUTH_ENABLED;
    else process.env.DEMO_AUTH_ENABLED = previousDemoSetting;
    if (previousGoogleClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = previousGoogleClientId;
  }
});
