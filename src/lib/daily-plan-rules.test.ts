import { describe, expect, it } from "vitest";
import type { AirQualitySnapshot } from "./air-quality-types";
import {
  buildDeterministicPlan,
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

function makeSnapshot(
  overrides: Partial<AirQualitySnapshot["current"]>,
): AirQualitySnapshot {
  return {
    latitude: 28.61,
    longitude: 77.21,
    timezone: "Asia/Kolkata",
    providerTime: "2026-11-27T12:00",
    fetchedAt: "2026-11-27T06:30:00.000Z",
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
  };
}

describe("determineAirRiskTier", () => {
  it("determines tier from US AQI when present", () => {
    expect(determineAirRiskTier(makeSnapshot({ usAqi: 50 }))).toBe("low");
    expect(determineAirRiskTier(makeSnapshot({ usAqi: 100 }))).toBe("moderate");
    expect(determineAirRiskTier(makeSnapshot({ usAqi: 101 }))).toBe("high");
  });

  it("falls back to European AQI, then PM2.5, then unknown", () => {
    expect(determineAirRiskTier(makeSnapshot({ europeanAqi: 35 }))).toBe("low");
    expect(determineAirRiskTier(makeSnapshot({ europeanAqi: 75 }))).toBe(
      "high",
    );
    expect(determineAirRiskTier(makeSnapshot({ pm25: 10 }))).toBe("low");
    expect(determineAirRiskTier(makeSnapshot({ pm25: 50 }))).toBe("high");
    expect(determineAirRiskTier(makeSnapshot({}))).toBe("unknown");
  });
});

describe("buildDeterministicPlan", () => {
  it("selects protective actions for high risk sensitive households", () => {
    const plan = buildDeterministicPlan(
      BASE_PROFILE,
      makeSnapshot({ usAqi: 175, pm25: 90 }),
    );
    expect(plan.riskTier).toBe("high");
    expect(plan.approvedActionIds).toContain("move_exercise_indoors");
    expect(plan.approvedActionIds).toContain("ventilate_cooking_smoke");
    expect(plan.sections.morning).toBeTruthy();
    expect(plan.sections.travel).toBeTruthy();
    expect(plan.sections.outdoor).toBeTruthy();
    expect(plan.sections.indoor).toBeTruthy();
    expect(plan.sections.evening).toBeTruthy();
  });
});
