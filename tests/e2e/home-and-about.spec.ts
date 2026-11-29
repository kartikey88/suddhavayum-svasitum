import { expect, test } from "@playwright/test";
import {
  installCspMonitor,
  readCspViolations,
  waitForHydration,
} from "./runtime";

test("homepage AQI dashboard renders summary cards, hourly chart, city switching, and error/retry", async ({
  page,
}) => {
  await installCspMonitor(page);

  let failAirQuality = true;

  await page.route("**/api/geocode*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        locations: [
          {
            id: 1,
            name: "Bengaluru",
            admin1: "Karnataka",
            country: "India",
            latitude: 12.97,
            longitude: 77.59,
            timezone: "Asia/Kolkata",
          },
          {
            id: 2,
            name: "Bengaluru Rural",
            admin1: "Karnataka",
            country: "India",
            latitude: 13.22,
            longitude: 77.71,
            timezone: "Asia/Kolkata",
          },
        ],
      }),
    });
  });

  await page.route("**/api/air-quality*", async (route) => {
    if (failAirQuality) {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Air quality data is temporarily unavailable.",
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        latitude: 12.97,
        longitude: 77.59,
        timezone: "Asia/Kolkata",
        providerTime: "2026-11-29T12:00",
        fetchedAt: "2026-11-29T06:30:00.000Z",
        cacheStatus: "LIVE",
        current: {
          pm25: 165.4,
          pm10: 210.0,
          usAqi: 215,
          europeanAqi: 95,
        },
        hourly: [
          {
            time: "2026-11-29T11:00",
            pm25: 90.0,
            pm10: 130.0,
            usAqi: 169,
            europeanAqi: 82,
          },
          {
            time: "2026-11-29T12:00",
            pm25: 165.4,
            pm10: 210.0,
            usAqi: 215,
            europeanAqi: 95,
          },
          {
            time: "2026-11-29T13:00",
            pm25: 180.0,
            pm10: 230.0,
            usAqi: 230,
            europeanAqi: 98,
          },
        ],
        attribution: "Air quality data by Open-Meteo.com (CAMS)",
        disclosure:
          "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
      }),
    });
  });

  await page.goto("/");
  await waitForHydration(page);

  // 1. First-time visitor sees New Delhi automatically (no empty state)
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Air quality monitor",
    }),
  ).toBeVisible();
  await expect(
    page.getByText(/Showing default initial city \(New Delhi, Delhi, India\)/),
  ).toBeVisible();

  // 2. Search and disambiguate to switch to Bengaluru
  await page
    .getByLabel("Search city for air-quality summary")
    .fill("Bengaluru");
  await page.getByRole("button", { name: "Search city" }).click();
  await expect(page.getByText(/Multiple cities matched/)).toBeVisible();

  await page
    .getByRole("button", { name: /Bengaluru, Karnataka, India/ })
    .click();
  await expect(page.getByText(/Multiple cities matched/)).toHaveCount(0);
  await expect(page.getByText("No matching cities found")).toHaveCount(0);

  // Error state + retry
  await expect(page.getByText("Air quality data unavailable")).toBeVisible();
  failAirQuality = false;
  await page.getByRole("button", { name: "Retry" }).click();

  // Reload preserves session-selected city (Bengaluru)
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByText(
      "Showing modelled Open-Meteo data for Bengaluru, Karnataka, India.",
    ),
  ).toBeVisible();

  // A. AQI summary cards
  await expect(page.getByText("169 – 230")).toBeVisible();
  await expect(
    page.getByText("PM2.5: 165.4 µg/m³ · PM10: 210 µg/m³"),
  ).toBeVisible();

  // B. Hourly AQI bar chart
  await expect(
    page.getByRole("heading", { level: 3, name: /Hourly modelled AQI/ }),
  ).toBeVisible();
  await expect(page.getByText(/CAMS Global/)).toBeVisible();

  // D. Disclosure and link to /today
  await expect(
    page.getByText(
      "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "View full dashboard on /today" }),
  ).toHaveAttribute("href", "/today");

  // Zero CSP violations
  expect(await readCspViolations(page)).toEqual([]);
});

test("about page no longer contains Project status section", async ({
  page,
}) => {
  await page.goto("/about");
  await waitForHydration(page);

  await expect(
    page.getByRole("heading", { level: 1, name: "About the method" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Mission" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Project status" }),
  ).toHaveCount(0);
});

test("homepage AQI dashboard centres on saved household profile city from localStorage", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "suddhavayum.profile.v1",
      JSON.stringify({
        version: 1,
        city: {
          id: 1273294,
          name: "Pune",
          admin1: "Maharashtra",
          country: "India",
          latitude: 18.52,
          longitude: 73.85,
          timezone: "Asia/Kolkata",
        },
        householdSize: 3,
        hasChildren: false,
        hasElderly: false,
        commuteType: "public_transit",
        outdoorActivity: "moderate",
        cookingMethod: "electric_induction",
        ventilationHabit: "morning_evening",
        updatedAt: "2026-11-29T10:00:00.000Z",
      }),
    );
  });

  await page.route("**/api/air-quality*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        latitude: 18.52,
        longitude: 73.85,
        timezone: "Asia/Kolkata",
        providerTime: "2026-11-29T12:00",
        fetchedAt: "2026-11-29T06:30:00.000Z",
        cacheStatus: "LIVE",
        current: { pm25: 28, pm10: 46, usAqi: 84, europeanAqi: 48 },
        hourly: [],
        attribution: "Air quality data by Open-Meteo.com (CAMS)",
        disclosure:
          "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
      }),
    });
  });

  await page.goto("/");
  await waitForHydration(page);

  await expect(
    page.getByText(
      "Centred on your saved household city (Pune, Maharashtra, India).",
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Pune, Maharashtra, India", { exact: true }),
  ).toBeVisible();
});

test("homepage city search clears no-results on selection, handles genuine zero results, and ignores stale failed requests", async ({
  page,
}) => {
  await page.route("**/api/air-quality*", async (route) => {
    const url = new URL(route.request().url());
    const lat = Number(url.searchParams.get("lat"));
    const isDelhi = Math.abs(lat - 28.65) < 0.2;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        latitude: lat || 28.6139,
        longitude: 77.23,
        timezone: "Asia/Kolkata",
        providerTime: "2026-11-29T12:00",
        fetchedAt: "2026-11-29T06:30:00.000Z",
        cacheStatus: "LIVE",
        current: {
          pm25: isDelhi ? 142.0 : 95.0,
          pm10: 180.0,
          usAqi: isDelhi ? 196 : 171,
          europeanAqi: 88,
        },
        hourly: [],
        attribution: "Air quality data by Open-Meteo.com (CAMS)",
        disclosure:
          "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
      }),
    });
  });

  await page.route("**/api/geocode*", async (route) => {
    const url = new URL(route.request().url());
    const q = url.searchParams.get("q") ?? "";

    if (q === "SlowFailCity") {
      await new Promise((resolve) => setTimeout(resolve, 250));
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ error: "Stale upstream failure" }),
      });
      return;
    }

    if (q === "XyzNoSuchCity") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ locations: [] }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        locations: [
          {
            id: 1273294,
            name: "Delhi",
            admin1: "Delhi",
            country: "India",
            latitude: 28.65,
            longitude: 77.23,
            timezone: "Asia/Kolkata",
          },
          {
            id: 5114824,
            name: "Delhi",
            admin1: "New York",
            country: "United States",
            latitude: 42.27,
            longitude: -74.91,
            timezone: "America/New_York",
          },
        ],
      }),
    });
  });

  await page.goto("/");
  await waitForHydration(page);

  const searchInput = page.getByLabel("Search city for air-quality summary");
  const searchButton = page.getByRole("button", { name: "Search city" });

  // 1. Search Delhi, select Delhi, India -> results close, dashboard updates, no false "No matching cities found"
  await searchInput.fill("Delhi");
  await searchButton.click();
  await expect(page.getByText(/Multiple cities matched \(2\)/)).toBeVisible();

  await page.getByRole("button", { name: /Delhi, Delhi, India/ }).click();
  await expect(page.getByText(/Multiple cities matched/)).toHaveCount(0);
  await expect(page.getByText("No matching cities found")).toHaveCount(0);
  await expect(
    page.getByText("Showing modelled Open-Meteo data for Delhi, Delhi, India."),
  ).toBeVisible();
  await expect(page.getByText("196")).toBeVisible();

  // 2. Genuine zero-result search displays "No matching cities found"
  await searchInput.fill("XyzNoSuchCity");
  await searchButton.click();
  await expect(page.getByText("No matching cities found")).toBeVisible();

  // 3. Stale failed request cannot overwrite a newer search/selection
  await searchInput.fill("SlowFailCity");
  await searchButton.click();

  await searchInput.fill("Delhi");
  await searchButton.click();
  await expect(page.getByText(/Multiple cities matched \(2\)/)).toBeVisible();
  await page.getByRole("button", { name: /Delhi, Delhi, India/ }).click();

  // Wait past SlowFailCity's 250ms delay to confirm stale failure is ignored
  await page.waitForTimeout(350);
  await expect(page.getByText("Stale upstream failure")).toHaveCount(0);
  await expect(page.getByText("No matching cities found")).toHaveCount(0);
  await expect(
    page.getByText("Showing modelled Open-Meteo data for Delhi, Delhi, India."),
  ).toBeVisible();
});
