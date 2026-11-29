import { describe, expect, it } from "vitest";
import type { AirQualitySnapshot, HourlyPoint } from "./air-quality-types";
import {
  assessDataFreshness,
  buildDeterministicPlan,
  DAILY_PLAN_SAFETY_NOTICE,
  detectAqiSystem,
  determineAirRiskTier,
} from "./daily-plan-rules";
import type { HouseholdProfile } from "./household-profile";

const BASE_PROFILE: HouseholdProfile = {
  version: 1,
  city: {
    id: 1,
    name: "Delhi",
    latitude: 28.61,
    longitude: 77.21,
  },
  householdSize: 3,
  hasChildren: true,
  hasElderly: true,
  commuteType: "walk_cycle",
  outdoorActivity: "active_exercise",
  cookingMethod: "solid_fuel_biomass",
  ventilationHabit: "morning_evening",
  updatedAt: "2026-11-27T12:00:00.000Z",
};

const NOW_MS = Date.parse("2026-11-27T07:30:00.000Z");

function makeHourly(
  values: Array<{ usAqi?: number | null; europeanAqi?: number | null }>,
): HourlyPoint[] {
  return values.map((v, idx) => ({
    time: `2026-11-27T${String(13 + idx).padStart(2, "0")}:00:00.000Z`,
    pm25: 30,
    pm10: 55,
    usAqi: v.usAqi ?? null,
    europeanAqi: v.europeanAqi ?? null,
  }));
}

function makeSnapshot(
  overrides: Partial<AirQualitySnapshot["current"]>,
  extra?: Partial<Omit<AirQualitySnapshot, "current">>,
): AirQualitySnapshot {
  return {
    latitude: 28.61,
    longitude: 77.21,
    timezone: "Asia/Kolkata",
    providerTime: "2026-11-27T07:00:00.000Z",
    fetchedAt: "2026-11-27T07:25:00.000Z",
    cacheStatus: "LIVE",
    current: {
      pm25: null,
      pm10: null,
      usAqi: null,
      europeanAqi: null,
      ...overrides,
    },
    hourly: [],
    attribution: "Air quality data by Open-Meteo.com (CAMS)",
    disclosure:
      "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
    ...extra,
  };
}

describe("detectAqiSystem and determineAirRiskTier", () => {
  it("determines tier from US AQI thresholds when present", () => {
    const lowSnap = makeSnapshot({ usAqi: 50 });
    expect(detectAqiSystem(lowSnap)).toBe("US AQI");
    expect(determineAirRiskTier(lowSnap)).toBe("low");
    expect(determineAirRiskTier(makeSnapshot({ usAqi: 100 }))).toBe("moderate");
    expect(determineAirRiskTier(makeSnapshot({ usAqi: 101 }))).toBe("high");
  });

  it("determines tier from European AQI thresholds when US AQI is absent", () => {
    const euLow = makeSnapshot({ europeanAqi: 35 });
    expect(detectAqiSystem(euLow)).toBe("European AQI");
    expect(determineAirRiskTier(euLow)).toBe("low");
    expect(determineAirRiskTier(makeSnapshot({ europeanAqi: 55 }))).toBe(
      "moderate",
    );
    expect(determineAirRiskTier(makeSnapshot({ europeanAqi: 75 }))).toBe(
      "high",
    );
  });

  it("does not invent an AQI category from instantaneous PM2.5 when AQI is unavailable", () => {
    const pmOnlyLow = makeSnapshot({ pm25: 10 });
    const pmOnlyHigh = makeSnapshot({ pm25: 50 });
    expect(detectAqiSystem(pmOnlyLow)).toBe("Unavailable");
    expect(determineAirRiskTier(pmOnlyLow)).toBe("unknown");
    expect(determineAirRiskTier(pmOnlyHigh)).toBe("unknown");
    expect(determineAirRiskTier(makeSnapshot({}))).toBe("unknown");
  });
});

describe("assessDataFreshness", () => {
  it("bases freshness on measurement providerTime rather than fetchedAt and distinguishes missing hourly forecasts", () => {
    const staleCurrent = makeSnapshot(
      { usAqi: 120, pm25: 44 },
      {
        providerTime: "2026-11-27T01:00:00.000Z", // 6.5h older than NOW_MS
        fetchedAt: "2026-11-27T07:29:00.000Z", // recent fetch time
        hourly: [],
      },
    );

    const status = assessDataFreshness(staleCurrent, NOW_MS);
    expect(status.currentStatus).toBe("stale");
    expect(status.currentAgeHours).toBe(6.5);
    expect(status.hourlyStatus).toBe("missing");
    expect(status.summary).toContain("6.5 hours old");
    expect(status.summary).toContain("Hourly forecast data is missing");
  });

  it("marks missing current data and incomplete hourly forecast accurately", () => {
    const missingSnap = makeSnapshot(
      {},
      {
        providerTime: null,
        hourly: makeHourly([{ usAqi: 80 }, { usAqi: 75 }]),
      },
    );

    const status = assessDataFreshness(missingSnap, NOW_MS);
    expect(status.currentStatus).toBe("missing");
    expect(status.hourlyStatus).toBe("incomplete");
  });
});

describe("buildDeterministicPlan", () => {
  it("selects protective actions and all 5 precaution categories for high-risk sensitive households", () => {
    const plan = buildDeterministicPlan(
      BASE_PROFILE,
      makeSnapshot({ usAqi: 175, pm25: 90, pm10: 140 }),
      NOW_MS,
    );
    expect(plan.riskTier).toBe("high");
    expect(plan.aqiSystem).toBe("US AQI");
    expect(plan.approvedActionIds).toContain("move_exercise_indoors");
    expect(plan.approvedActionIds).toContain("ventilate_cooking_smoke");

    const categories = new Set(plan.precautions.map((p) => p.category));
    expect(categories.has("outdoor_safety")).toBe(true);
    expect(categories.has("exercise_activity")).toBe(true);
    expect(categories.has("mask_protection")).toBe(true);
    expect(categories.has("food_hydration")).toBe(true);
    expect(categories.has("family_precautions")).toBe(true);

    const ids = plan.precautions.map((p) => p.id);
    expect(ids).toContain("family_children");
    expect(ids).toContain("family_elderly");
    expect(ids).toContain("mask_n95_ffp2");
    expect(ids).toContain("exercise_move_indoors");

    const foodItem = plan.precautions.find(
      (p) => p.id === "food_balanced_hydration",
    );
    expect(foodItem?.recommendation).toContain("vegetables");
    expect(foodItem?.reason.toLowerCase()).toContain("do not detoxify");
  });

  it("targets non-sensitive household indoor air when children and elderly are absent", () => {
    const adultProfile: HouseholdProfile = {
      ...BASE_PROFILE,
      hasChildren: false,
      hasElderly: false,
      cookingMethod: "electric_induction",
    };
    const plan = buildDeterministicPlan(
      adultProfile,
      makeSnapshot({ usAqi: 40, pm25: 9 }),
      NOW_MS,
    );
    const ids = plan.precautions.map((p) => p.id);
    expect(ids).not.toContain("family_children");
    expect(ids).not.toContain("family_elderly");
    expect(ids).toContain("family_household_indoor");
  });

  it("recommends lower-pollution hourly window only when forecast is complete and improvement is meaningful", () => {
    const hourlyWithImprovement = makeHourly([
      { usAqi: 175 },
      { usAqi: 170 },
      { usAqi: 160 },
      { usAqi: 145 },
      { usAqi: 115 },
      { usAqi: 120 },
    ]);
    const planWithWindow = buildDeterministicPlan(
      BASE_PROFILE,
      makeSnapshot({ usAqi: 180, pm25: 92 }, { hourly: hourlyWithImprovement }),
      NOW_MS,
    );
    const timingItem = planWithWindow.precautions.find(
      (p) => p.id === "outdoor_timing_window",
    );
    expect(timingItem).toBeDefined();
    expect(timingItem?.recommendation).toContain("not zero-risk");
    expect(timingItem?.recommendation.toLowerCase()).not.toContain(
      "completely safe",
    );

    // Too few hourly points -> should not recommend a timing window
    const incompleteHourly = makeHourly([{ usAqi: 175 }, { usAqi: 80 }]);
    const planIncomplete = buildDeterministicPlan(
      BASE_PROFILE,
      makeSnapshot({ usAqi: 180, pm25: 92 }, { hourly: incompleteHourly }),
      NOW_MS,
    );
    expect(
      planIncomplete.precautions.some((p) => p.id === "outdoor_timing_window"),
    ).toBe(false);
    expect(
      planIncomplete.precautions.some(
        (p) => p.id === "outdoor_timing_missing_forecast",
      ),
    ).toBe(true);
  });

  it("provides pollutant awareness without AQI category or CPCB labels when AQI is missing", () => {
    const plan = buildDeterministicPlan(
      BASE_PROFILE,
      makeSnapshot({ pm25: 62, pm10: 110 }),
      NOW_MS,
    );
    expect(plan.riskTier).toBe("unknown");
    const missingItem = plan.precautions.find(
      (p) => p.id === "outdoor_missing_aqi",
    );
    expect(missingItem?.reason).toContain("PM2.5 62.0 µg/m³");
    expect(missingItem?.reason).toContain("particulate awareness only");
    expect(JSON.stringify(plan)).not.toMatch(/\bcpcb\b/i);
  });

  it("includes clinician advice and urgent care warning in DAILY_PLAN_SAFETY_NOTICE", () => {
    expect(DAILY_PLAN_SAFETY_NOTICE).toContain("clinician");
    expect(DAILY_PLAN_SAFETY_NOTICE).toContain("chest pain");
    expect(DAILY_PLAN_SAFETY_NOTICE).toContain("breathing difficulty");
  });
});
