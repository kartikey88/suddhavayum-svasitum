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
        aqiSystem: "US AQI",
        dataStatus: {
          currentStatus: "stale",
          currentAgeHours: 5.2,
          hourlyStatus: "available",
          summary:
            "Current measurement timestamp is 5.2 hours old and may not reflect present conditions.",
        },
        source: "fallback",
        modelId: null,
        generatedAt: "2026-11-27T06:31:00.000Z",
        fallbackLabel: "AI unavailable — showing rule-based guidance.",
        approvedActionIds: [
          "check_morning_conditions",
          "precaution_pace_outdoor_time",
          "precaution_scale_outdoor_exercise",
          "precaution_mask_traffic_corridors",
          "precaution_balanced_nutrition_hydration",
          "precaution_children_protection",
        ],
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
        precautions: [
          {
            id: "outdoor_pace_moderate",
            category: "outdoor_safety",
            priority: "medium",
            recommendation:
              "Limit prolonged time near busy roadways and take indoor breaks if irritation occurs.",
            reason:
              "Bengaluru is in a moderate US AQI range (US AQI 78, PM2.5 25.0 µg/m³).",
          },
          {
            id: "exercise_scale_back",
            category: "exercise_activity",
            priority: "medium",
            recommendation:
              "Scale down high-intensity outdoor workouts or pair shorter walks with gentle yoga indoors.",
            reason:
              "Moderating exertion lowers total particulate dose while keeping daily movement consistent.",
          },
          {
            id: "mask_commute_option",
            category: "mask_protection",
            priority: "standard",
            recommendation:
              "Keep a certified, well-fitting N95 or FFP2 respirator on hand for dusty roads; respirators reduce exposure but do not guarantee complete protection.",
            reason:
              "Traffic corridors and localized dust can exceed regional modelled averages.",
          },
          {
            id: "food_balanced_hydration",
            category: "food_hydration",
            priority: "standard",
            recommendation:
              "Eat balanced meals with colourful vegetables, fruits, and adequate protein, and drink sufficient water.",
            reason:
              "Supports general daily health and hydration; balanced meals do not detoxify lungs or reverse pollution damage.",
          },
          {
            id: "family_children",
            category: "family_precautions",
            priority: "high",
            recommendation:
              "Keep children's active play indoors during elevated pollution and avoid roadside waiting areas.",
            reason:
              "Children breathe more air per kilogram of body weight and are more sensitive to airborne particulates.",
          },
        ],
        safetyNotice:
          "This is informational guidance, not medical advice. People with existing medical conditions should follow their clinician's advice. For severe or persistent breathing difficulty, chest pain, or fainting, seek urgent medical care.",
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

  // No saved profile: only Save household profile is visible
  await expect(
    page.getByRole("button", { name: "Save household profile" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete my data" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Go to Today's air quality" }),
  ).toHaveCount(0);

  await page.getByLabel("City").fill("Bengaluru");
  await page.getByRole("button", { name: "Find city" }).click();

  await expect(page.getByLabel("City")).toHaveValue(
    "Bengaluru, Karnataka, India",
  );
  await expect(page.getByText(/Selected city:/)).toHaveCount(0);

  await page.getByLabel("Household size").fill("4");
  await page.getByLabel("Children present in household").check();
  await page.getByRole("button", { name: "Save household profile" }).click();

  await expect(page.getByText("Household profile saved")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete my data" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save household profile" }),
  ).toHaveCount(0);

  // Reload to confirm localStorage persistence and single Delete action
  await page.reload();
  await waitForHydration(page);
  await expect(page.getByText("Saved household profile loaded")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete my data" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save household profile" }),
  ).toHaveCount(0);

  // Navigate to /today via primary nav and generate the daily plan
  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "Today" })
    .click();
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

  // Verify data freshness warning and Today's Precautions section
  await expect(page.getByText("Data freshness & coverage")).toBeVisible();
  await expect(page.getByText(/5\.2 hours old/)).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Today's Precautions" }),
  ).toBeVisible();
  for (const categoryLabel of [
    "Outdoor Safety",
    "Exercise & Activity",
    "Mask & Protection",
    "Food & Hydration",
    "Family Precautions",
  ]) {
    await expect(
      page.getByRole("heading", { level: 4, name: categoryLabel }),
    ).toBeVisible();
  }
  await expect(page.getByText("High priority")).toBeVisible();
  await expect(page.getByText("Medium priority").first()).toBeVisible();
  await expect(page.getByText("Standard").first()).toBeVisible();
  await expect(
    page.getByText(
      /Limit prolonged time near busy roadways and take indoor breaks/,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/Reason: Bengaluru is in a moderate US AQI range/),
  ).toBeVisible();

  // Return to /setup and delete all app-owned data with confirmation
  await page.getByRole("link", { name: "Edit household" }).click();
  await waitForHydration(page);
  await page.getByRole("button", { name: "Delete my data" }).click();
  await expect(
    page.getByRole("button", { name: "Confirm delete" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await expect(page.getByText("Application data deleted")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save household profile" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete my data" }),
  ).toHaveCount(0);

  const storedProfile = await page.evaluate(() =>
    window.localStorage.getItem("suddhavayum.profile.v1"),
  );
  expect(storedProfile).toBeNull();
});

test("daily plan shows missing hourly forecast warning and handles legacy responses without precautions", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "suddhavayum.profile.v1",
      JSON.stringify({
        version: 1,
        city: {
          id: 1277333,
          name: "Bengaluru",
          admin1: "Karnataka",
          country: "India",
          latitude: 12.97,
          longitude: 77.59,
          timezone: "Asia/Kolkata",
        },
        householdSize: 2,
        hasChildren: false,
        hasElderly: false,
        commuteType: "public_transit",
        outdoorActivity: "moderate",
        cookingMethod: "electric_induction",
        ventilationHabit: "morning_evening",
        updatedAt: "2026-11-27T12:00:00.000Z",
      }),
    );
  });

  let omitPrecautions = false;

  await page.route("**/api/daily-plan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        riskTier: "high",
        ...(omitPrecautions
          ? {}
          : {
              aqiSystem: "US AQI",
              dataStatus: {
                currentStatus: "fresh",
                currentAgeHours: 0.4,
                hourlyStatus: "missing",
                summary:
                  "Current modelled measurement is recent. Hourly forecast data is missing.",
              },
              precautions: [
                {
                  id: "outdoor_timing_missing_forecast",
                  category: "outdoor_safety",
                  priority: "standard",
                  recommendation:
                    "Avoid guessing a lower-pollution hour today and re-check the forecast before planning essential outdoor trips.",
                  reason:
                    "Hourly forecast data is missing, so safer timing windows cannot be verified.",
                },
              ],
            }),
        source: "fallback",
        modelId: null,
        generatedAt: "2026-11-27T06:31:00.000Z",
        fallbackLabel: "AI unavailable — showing rule-based guidance.",
        approvedActionIds: ["move_exercise_indoors"],
        sections: {
          morning:
            "Keep outer doors and windows closed during morning traffic hours.",
          travel:
            "Continue using lower-emission travel and avoid peak congestion.",
          outdoor: "Avoid strenuous outdoor workouts today.",
          indoor: "Damp-mop instead of dry sweeping to keep dust low.",
          evening: "Keep windows closed during evening traffic.",
        },
        safetyNotice:
          "This is informational guidance, not medical advice. People with existing medical conditions should follow their clinician's advice. For severe or persistent breathing difficulty, chest pain, or fainting, seek urgent medical care.",
        snapshot: {
          latitude: 12.97,
          longitude: 77.59,
          timezone: "Asia/Kolkata",
          providerTime: "2026-11-27T12:00",
          fetchedAt: "2026-11-27T06:30:00.000Z",
          cacheStatus: "LIVE",
          current: { pm25: 85.0, pm10: 120.0, usAqi: 166, europeanAqi: 78 },
          hourly: [],
          attribution: "Air quality data by Open-Meteo.com (CAMS)",
          disclosure:
            "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
        },
      }),
    });
  });

  await page.goto("/today");
  await waitForHydration(page);
  await page.getByRole("button", { name: "Generate daily plan" }).click();

  await expect(page.getByText("Data freshness & coverage")).toBeVisible();
  await expect(
    page.getByText(/Hourly forecast data is missing\./).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Today's Precautions" }),
  ).toBeVisible();

  // Verify backward-compatibility when older responses omit precautions
  omitPrecautions = true;
  await page.getByRole("button", { name: "Generate daily plan" }).click();
  await expect(page.getByRole("heading", { name: "Morning" })).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Today's Precautions" }),
  ).toHaveCount(0);
});

test("setup city search clears input on selection, shows selected city once, handles zero results, ignores stale failures, and saves selected coordinates", async ({
  page,
}) => {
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

    if (q === "Mumbai") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          locations: [
            {
              id: 1275339,
              name: "Mumbai",
              admin1: "Maharashtra",
              country: "India",
              latitude: 19.07,
              longitude: 72.88,
              timezone: "Asia/Kolkata",
            },
          ],
        }),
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

  // Corrupted/incomplete localStorage profile should NOT show Delete my data
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "suddhavayum.profile.v1",
      JSON.stringify({ version: 1, city: { name: "Incomplete" } }),
    );
  });

  await page.goto("/setup");
  await waitForHydration(page);
  await expect(
    page.getByRole("button", { name: "Save household profile" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete my data" }),
  ).toHaveCount(0);

  const cityInput = page.getByPlaceholder("Enter city name...");
  const findCityButton = page.getByRole("button", { name: "Find city" });

  // 1-6. Search Delhi, select Delhi, India -> input shows selected city, no separate Selected city box, no false "No matching cities found"
  await cityInput.fill("Delhi");
  await findCityButton.click();
  await expect(page.getByText(/Top matching cities \(2\)/)).toBeVisible();

  await page.getByRole("button", { name: /Delhi.*Delhi, India/i }).click();
  await expect(cityInput).toHaveValue("Delhi, Delhi, India");
  await expect(page.getByText(/Selected city:/)).toHaveCount(0);
  await expect(page.getByText(/Top matching cities/)).toHaveCount(0);
  await expect(page.getByText("No matching cities found")).toHaveCount(0);

  // 7. Search for and select another city (Mumbai) -> input updates
  await cityInput.fill("Mumbai");
  await findCityButton.click();
  await expect(cityInput).toHaveValue("Mumbai, Maharashtra, India");
  await expect(page.getByText(/Selected city:/)).toHaveCount(0);

  // 8. Genuine zero-result search displays "No matching cities found" while preserving selectedCity (Mumbai)
  await cityInput.fill("XyzNoSuchCity");
  await findCityButton.click();
  await expect(page.getByText("No matching cities found")).toBeVisible();

  // 9. Stale failed request cannot overwrite a newer selection
  await cityInput.fill("SlowFailCity");
  await findCityButton.click();
  await cityInput.fill("Delhi");
  await findCityButton.click();
  await expect(page.getByText(/Top matching cities \(2\)/)).toBeVisible();
  await page.getByRole("button", { name: /Delhi.*Delhi, India/i }).click();

  await page.waitForTimeout(350);
  await expect(page.getByText("City lookup failed")).toHaveCount(0);
  await expect(page.getByText("No matching cities found")).toHaveCount(0);
  await expect(cityInput).toHaveValue("Delhi, Delhi, India");

  // 10-11. Saving stores selectedCity + coordinates and switches to Delete my data
  await page.getByRole("button", { name: "Save household profile" }).click();
  await expect(page.getByText("Household profile saved")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete my data" }),
  ).toBeVisible();

  const savedRaw = await page.evaluate(() =>
    window.localStorage.getItem("suddhavayum.profile.v1"),
  );
  expect(savedRaw).toBeTruthy();
  const saved = JSON.parse(String(savedRaw)) as {
    city: {
      name: string;
      latitude: number;
      longitude: number;
      timezone?: string;
    };
  };
  expect(saved.city.name).toBe("Delhi");
  expect(saved.city.latitude).toBe(28.65);
  expect(saved.city.longitude).toBe(77.23);
  expect(saved.city.timezone).toBe("Asia/Kolkata");
});
