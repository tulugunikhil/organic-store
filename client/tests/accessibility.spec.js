const { test, expect } = require("@playwright/test");

const routes = [
  "/",
  "/auth",
  "/auth/seller",
  "/auth/admin",
  "/auth/reset-password",
  "/seller",
  "/dashboard",
  "/checkout",
];
const axeSource = require.resolve("axe-core/axe.min.js");

for (const route of routes) {
  test(`WCAG 2.1 AA scan: ${route}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await page.addScriptTag({ path: axeSource });

    const results = await page.evaluate(async () =>
      window.axe.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
        },
      })
    );

    expect(
      results.violations.map(({ id, impact, description, nodes }) => ({
        id,
        impact,
        description,
        elements: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
      })),
      `Accessibility violations on ${route}`
    ).toEqual([]);
  });
}

test("application routes render without browser errors", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });

  for (const route of routes) {
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response?.ok(), `${route} should load successfully`).toBeTruthy();
    await expect(page.locator("body")).not.toBeEmpty();
  }

  expect(pageErrors).toEqual([]);
});

test("registration shows API errors instead of failing silently", async ({ page }) => {
  await page.route("**/api/auth/register", (route) =>
    route.fulfill({
      status: 409,
      contentType: "application/json",
      body: JSON.stringify({ message: "User already exists." }),
    })
  );
  await page.goto("/auth");
  await page.getByRole("button", { name: "Register", exact: true }).click();
  await page.getByRole("textbox", { name: "Email or mobile number" }).fill("existing@example.invalid");
  await page.getByRole("textbox", { name: "Phone number" }).fill("+919876543210");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("valid-password");
  await page.getByRole("textbox", { name: "Confirm password" }).fill("valid-password");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.locator(".auth-alert")).toHaveText("User already exists.");
});
