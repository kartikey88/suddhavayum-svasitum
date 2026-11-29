import { expect, test } from "@playwright/test";
import { waitForHydration } from "./runtime";

test("disambiguates cities and renders modelled air quality with disclosures", async ({
  page,
}) => {
  await page.route("**/api/geocode*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        locations: [
          {
            id: 101,
            name: "Springfield",
            admin1: "Illinois",
            country: "United States",
            latitude: 39.8,
            longitude: -89.64,
            timezone: "America/Chicago",
          },
          {
            id: 102,
            name: "Springfield",
            admin1: "Massachusetts",
            country: "United States",
            latitude: 42.1,
            longitude: -72.59,
            timezone: "America/New_York",
          },
        ],
      }),
    });
  });

  await page.route("**/api/air-quality*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        latitude: 39.8,
        longitude: -89.64,
        timezone: "America/Chicago",
        providerTime: "2026-11-27T12:00",
        fetchedAt: "2026-11-27T18:00:00.000Z",
        cacheStatus: "LIVE",
        current: {
          pm25: 14.2,
          pm10: 24.6,
          usAqi: 55,
          europeanAqi: 28,
        },
        hourly: [
          {
            time: "2026-11-27T13:00",
            pm25: 15.0,
            pm10: 25.0,
            usAqi: 57,
            europeanAqi: 29,
          },
        ],
        attribution: "Air quality data by Open-Meteo.com (CAMS)",
        disclosure:
          "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
      }),
    });
  });

  await page.goto("/today");
  await waitForHydration(page);

  await page.getByLabel("Search for a city").fill("Springfield");
  await page.getByRole("button", { name: "Search city" }).click();

  await expect(
    page.getByText("Select the matching location (2 results)"),
  ).toBeVisible();

  await page
    .getByRole("button", { name: /Springfield, Illinois, United States/ })
    .click();

  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Springfield, Illinois, United States",
    }),
  ).toBeVisible();
  await expect(page.getByText("Status: LIVE")).toBeVisible();
  await expect(page.getByText("US AQI (Open-Meteo modelled)")).toBeVisible();
  await expect(page.getByText("14.2 µg/m³")).toBeVisible();
  await expect(page.getByText("24.6 µg/m³")).toBeVisible();
  await expect(
    page.getByText(
      "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/Air quality data by Open-Meteo\.com \(CAMS\)/),
  ).toBeVisible();
});

test("displays error state when air quality API fails", async ({ page }) => {
  await page.route("**/api/geocode*", async (route) => {
    await route.fulfill({
      status: 502,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Location lookup is temporarily unavailable.",
      }),
    });
  });

  await page.goto("/today");
  await waitForHydration(page);

  await page.getByLabel("Search for a city").fill("Bengaluru");
  await page.getByRole("button", { name: "Search city" }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: "Air quality data unavailable" }),
  ).toContainText("Location lookup is temporarily unavailable.");
});
