import { expect, test } from "@playwright/test";
import { waitForHydration } from "./runtime";

test("household setup saves to localStorage, generates fallback plan on /today, and deletes data", async ({
  page,
}) => {
  await page.route("**/api/geocode*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        locations: [
          {
            id: 1277333,
            name: "Bengaluru",
            admin1: "Karnataka",
            country: "India",
            latitude: 12.97,
            longitude: 77.59,
            timezone: "Asia/Kolkata",
          },
        ],
      }),
    });
  });

  await page.route("**/api/daily-plan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        riskTier: "moderate",
        source: "fallback",
        modelId: null,
        generatedAt: "2026-11-27T06:31:00.000Z",
        fallbackLabel: "AI unavailable — showing rule-based guidance.",
        approvedActionIds: ["check_morning_conditions"],
        sections: {
          morning:
            "Check the latest modelled PM2.5 and AQI update before opening windows.",
          travel:
            "Continue using lower-emission travel and avoid peak roadside congestion.",
          outdoor:
            "Keep outdoor activity gentle for children and elderly members.",
          indoor:
            "Run your kitchen exhaust fan while cooking with gas, and avoid incense.",
          evening:
            "Plan tomorrow's commute and outdoor schedule using the latest forecast.",
        },
        safetyNotice:
          "This is informational guidance, not medical advice. For chest pain, severe breathlessness, or fainting, seek urgent medical care.",
        snapshot: {
          latitude: 12.97,
          longitude: 77.59,
          timezone: "Asia/Kolkata",
          providerTime: "2026-11-27T12:00",
          fetchedAt: "2026-11-27T06:30:00.000Z",
          cacheStatus: "LIVE",
          current: {
            pm25: 25.0,
            pm10: 45.0,
            usAqi: 78,
            europeanAqi: 45,
          },
          hourly: [],
          attribution: "Air quality data by Open-Meteo.com (CAMS)",
          disclosure:
            "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
        },
      }),
    });
  });

  await page.goto("/setup");
  await waitForHydration(page);

  await page.getByLabel("City").fill("Bengaluru");
  await page.getByRole("button", { name: "Find city" }).click();

  await expect(
    page.getByText("Selected city: Bengaluru, Karnataka, India"),
  ).toBeVisible();

  await page.getByLabel("Household size").fill("4");
  await page.getByLabel("Children present in household").check();
  await page.getByRole("button", { name: "Save household profile" }).click();

  await expect(page.getByText("Household profile saved")).toBeVisible();

  // Reload to confirm localStorage persistence
  await page.reload();
  await waitForHydration(page);
  await expect(page.getByText("Saved household profile loaded")).toBeVisible();

  // Navigate to /today and generate the daily plan
  await page.getByRole("link", { name: "Go to Today's air quality" }).click();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Daily guidance for Bengaluru",
    }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Generate daily plan" }).click();
  await expect(
    page.getByText("AI unavailable — showing rule-based guidance."),
  ).toBeVisible();
  await expect(
    page.getByText(/Source: Deterministic rules \(no AI model used\)/),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Morning" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Evening" })).toBeVisible();

  // Return to /setup and delete all app-owned data
  await page.getByRole("link", { name: "Edit household" }).click();
  await waitForHydration(page);
  await page.getByRole("button", { name: "Delete my data" }).click();
  await expect(page.getByText("Application data deleted")).toBeVisible();

  const storedProfile = await page.evaluate(() =>
    window.localStorage.getItem("suddhavayum.profile.v1"),
  );
  expect(storedProfile).toBeNull();
});
