const test = require("node:test");
const assert = require("node:assert/strict");
const authController = require("../controllers/authController");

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
