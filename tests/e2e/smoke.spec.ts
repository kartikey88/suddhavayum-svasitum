import { expect, test } from "@playwright/test";
import {
  expectNoRuntimeErrors,
  installCspMonitor,
  monitorRuntime,
  ROUTES,
  waitForHydration,
} from "./runtime";

for (const route of ROUTES) {
  test(`${route} loads with one h1 and no runtime or CSP errors`, async ({
    page,
  }) => {
    const runtime = monitorRuntime(page);
    await installCspMonitor(page);

    if (route === "/") {
      await page.route("**/api/air-quality*", async (r) => {
        await r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            latitude: 28.6139,
            longitude: 77.209,
            timezone: "Asia/Kolkata",
            providerTime: "2026-11-29T12:00",
            fetchedAt: "2026-11-29T06:30:00.000Z",
            cacheStatus: "LIVE",
            current: { pm25: 120, pm10: 180, usAqi: 184, europeanAqi: 85 },
            hourly: [],
            attribution: "Air quality data by Open-Meteo.com (CAMS)",
            disclosure:
              "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
          }),
        });
      });
    }

    const response = await page.goto(route);

    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(/śuddhavāyuṁ śvasitum/);
    await waitForHydration(page);
    await expectNoRuntimeErrors(page, runtime);
  });
}

test("primary navigation reaches every route", async ({ page }) => {
  await page.goto("/");
  await waitForHydration(page);

  const expectedHeadings = new Map([
    ["Setup", "Household setup"],
    ["Today", "Today's air quality"],
    ["Impact", "Environmental impact"],
    ["About", "About the method"],
    ["Home", "śuddhavāyuṁ śvasitum"],
  ]);

  for (const [linkName, heading] of expectedHeadings) {
    await page
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", {
        name: linkName,
        exact: true,
      })
      .click();

    await expect(
      page.getByRole("heading", { level: 1, name: heading, exact: true }),
    ).toBeVisible();
  }
});

test("unknown routes render the accessible 404 page", async ({ page }) => {
  const runtime = monitorRuntime(page);
  await installCspMonitor(page);

  const response = await page.goto("/this-page-does-not-exist");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Return home" })).toBeVisible();
  // Chromium logs a 404 resource error to the console for intentional 404 navigation.
  const unexpectedConsoleErrors = runtime.consoleErrors.filter(
    (message) =>
      message !==
      "Failed to load resource: the server responded with a status of 404 (Not Found)",
  );
  await expectNoRuntimeErrors(page, {
    consoleErrors: unexpectedConsoleErrors,
    pageErrors: runtime.pageErrors,
  });
});

test("skip link moves focus to the main landmark", async ({ page }) => {
  await page.goto("/");
  await waitForHydration(page);

  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await expect(skipLink).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
});

test("320px viewport has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });

  for (const route of ROUTES) {
    await page.goto(route);
    await waitForHydration(page);

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );

    expect(overflow, `horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
  }
});
