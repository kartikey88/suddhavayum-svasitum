import { expect, test } from "@playwright/test";
import { waitForHydration } from "./runtime";

test("records all 4 impact activities, persists, deletes, clears history, and preserves profile", async ({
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
          latitude: 12.97,
          longitude: 77.59,
        },
        householdSize: 2,
        hasChildren: false,
        hasElderly: false,
        commuteType: "public_transit",
        outdoorActivity: "moderate",
        cookingMethod: "lpg_piped_gas",
        ventilationHabit: "morning_evening",
        updatedAt: "2026-11-27T10:00:00.000Z",
      }),
    );
  });

  await page.goto("/impact");
  await waitForHydration(page);

  await expect(page.getByText("No activities recorded yet")).toBeVisible();

  // 1. Public transport
  await page.getByLabel("Distance (km)").fill("10");
  await page.getByRole("button", { name: "Record estimated impact" }).click();
  await expect(page.getByText("Activity recorded")).toBeVisible();

  // Duplicate prevention
  await page.getByRole("button", { name: "Record estimated impact" }).click();
  await expect(page.getByText("Duplicate entry prevented")).toBeVisible();

  // 2. Carpooling
  await page.getByLabel("Activity category").selectOption("carpool");
  await page.getByLabel("Distance (km)").fill("20");
  await page.getByLabel("Total occupants").fill("3");
  await page.getByRole("button", { name: "Record estimated impact" }).click();
  await expect(page.getByText("Activity recorded")).toBeVisible();

  // 3. Avoided vehicle trip (requires confirmation)
  await page.getByLabel("Activity category").selectOption("avoided_trip");
  await page.getByLabel("Avoided trip distance (km)").fill("15");
  await page.getByRole("button", { name: "Record estimated impact" }).click();
  await expect(page.getByText("Confirmation required")).toBeVisible();
  await page.getByLabel(/I confirm this trip was genuinely avoided/).check();
  await page.getByRole("button", { name: "Record estimated impact" }).click();
  await expect(page.getByText("Activity recorded")).toBeVisible();

  // 4. Energy-saving action: uncovered future date shows warning, covered FY 2025-26 date succeeds
  await page.getByLabel("Activity category").selectOption("energy_saving");
  await page.getByLabel("Date").fill("2026-11-28");
  await expect(
    page.getByText("CEA electricity factor coverage ends 2026-03-31"),
  ).toBeVisible();
  await page.getByLabel("Date").fill("2026-02-15");
  await page.getByLabel("Electricity saved (kWh)").fill("10");
  await page.getByRole("button", { name: "Record estimated impact" }).click();
  await expect(page.getByText("Activity recorded")).toBeVisible();

  // Verify persistence and separate CO2e vs CO2 totals across reload
  await page.reload();
  await waitForHydration(page);
  await expect(page.getByText("4", { exact: true })).toBeVisible();
  await expect(page.getByText("6.75 kg CO₂", { exact: true })).toBeVisible();

  // Delete one record
  await page
    .getByRole("button", { name: /Delete Energy-saving action record/ })
    .click();
  await expect(page.getByText("Record removed")).toBeVisible();

  // Clear all impact history with confirmation
  await page.getByRole("button", { name: "Clear impact history" }).click();
  await page
    .getByRole("button", { name: "Confirm clear impact history" })
    .click();
  await expect(page.getByText("Impact history cleared")).toBeVisible();
  await expect(page.getByText("No activities recorded yet")).toBeVisible();

  // Verify household profile was NOT deleted
  const profileStillExists = await page.evaluate(
    () => window.localStorage.getItem("suddhavayum.profile.v1") !== null,
  );
  expect(profileStillExists).toBe(true);
});
