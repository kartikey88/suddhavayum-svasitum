import { afterEach, describe, expect, it, vi } from "vitest";
import type { AirQualitySnapshot } from "./air-quality-types";
import { FALLBACK_LABEL } from "./daily-plan-rules";
import { AiDailyPlanSchema, generatePersonalizedDailyPlan } from "./gemini";
import type { HouseholdProfile } from "./household-profile";

const PROFILE: HouseholdProfile = {
  version: 1,
  city: {
    id: 1,
    name: "Pune",
    latitude: 18.52,
    longitude: 73.85,
  },
  householdSize: 2,
  hasChildren: false,
  hasElderly: false,
  commuteType: "public_transit",
  outdoorActivity: "moderate",
  cookingMethod: "electric_induction",
  ventilationHabit: "morning_evening",
  updatedAt: "2026-11-27T12:00:00.000Z",
};

const SNAPSHOT: AirQualitySnapshot = {
  latitude: 18.52,
  longitude: 73.85,
  timezone: "Asia/Kolkata",
  providerTime: "2026-11-27T12:00",
  fetchedAt: "2026-11-27T06:30:00.000Z",
  cacheStatus: "LIVE",
  current: {
    pm25: 22.0,
    pm10: 41.0,
    usAqi: 72,
    europeanAqi: 42,
  },
  hourly: [],
  attribution: "Air quality data by Open-Meteo.com (CAMS)",
  disclosure:
    "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
};

const originalApiKey = process.env.GEMINI_API_KEY;
const originalModel = process.env.GEMINI_MODEL;

afterEach(() => {
  if (originalApiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalApiKey;
  }
  if (originalModel === undefined) {
    delete process.env.GEMINI_MODEL;
  } else {
    process.env.GEMINI_MODEL = originalModel;
  }
});

describe("AiDailyPlanSchema", () => {
  const valid = {
    morning: "Check modelled particulate levels before opening windows.",
    travel: "Use public transit along main corridors where convenient.",
    outdoor: "Moderate walks are fine today with short breaks indoors.",
    indoor: "Damp-mop floors instead of dry sweeping to limit indoor dust.",
    evening: "Close windows if evening roadside traffic increases nearby.",
  };

  it("rejects URLs, HTML, and disallowed medical, plant, detox, guarantee, or CPCB claims", () => {
    expect(AiDailyPlanSchema.safeParse(valid).success).toBe(true);
    expect(
      AiDailyPlanSchema.safeParse({
        ...valid,
        indoor: "Buy houseplants because plants purify indoor air completely.",
      }).success,
    ).toBe(false);
    expect(
      AiDailyPlanSchema.safeParse({
        ...valid,
        morning: "Visit https://example.com for more tips today.",
      }).success,
    ).toBe(false);
    expect(
      AiDailyPlanSchema.safeParse({
        ...valid,
        evening: "<script>alert(1)</script> Close windows tonight.",
      }).success,
    ).toBe(false);
    expect(
      AiDailyPlanSchema.safeParse({
        ...valid,
        indoor: "Drink green juice to detoxify your lungs after pollution.",
      }).success,
    ).toBe(false);
    expect(
      AiDailyPlanSchema.safeParse({
        ...valid,
        outdoor: "This supplement can reverse damage from smog exposure.",
      }).success,
    ).toBe(false);
    expect(
      AiDailyPlanSchema.safeParse({
        ...valid,
        travel: "An N95 mask guarantees 100% protection on busy roads.",
      }).success,
    ).toBe(false);
    expect(
      AiDailyPlanSchema.safeParse({
        ...valid,
        morning: "The afternoon window is completely safe for vigorous runs.",
      }).success,
    ).toBe(false);
    expect(
      AiDailyPlanSchema.safeParse({
        ...valid,
        morning: "According to CPCB thresholds, air quality is moderate.",
      }).success,
    ).toBe(false);
  });
});

describe("generatePersonalizedDailyPlan", () => {
  it("returns labelled rule-based fallback with precautions when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    const result = await generatePersonalizedDailyPlan(PROFILE, SNAPSHOT);
    expect(result.source).toBe("fallback");
    expect(result.modelId).toBeNull();
    expect(Number.isNaN(Date.parse(result.generatedAt))).toBe(false);
    expect(result.fallbackLabel).toBe(FALLBACK_LABEL);
    expect(result.sections.morning).toBeTruthy();
    expect(result.precautions.length).toBeGreaterThan(0);
  });

  it("returns Gemini-explained sections and approved precaution overrides when response is valid", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_MODEL = "gemini-2.5-flash";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      morning:
                        "Check the morning modelled update before opening windows.",
                      travel:
                        "Continue using public transit to keep emissions low.",
                      outdoor:
                        "Keep outdoor activity moderate and avoid busy roads.",
                      indoor:
                        "Reduce indoor dust with damp mopping and avoid smoke.",
                      evening:
                        "Review tomorrow's forecast and close windows if smoke rises.",
                      precautions: [
                        {
                          id: "food_balanced_hydration",
                          recommendation:
                            "Focus on balanced meals with vegetables, fruits, protein, and steady water intake today.",
                          reason:
                            "Good nutrition and hydration support overall health without making medical claims.",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const result = await generatePersonalizedDailyPlan(
      PROFILE,
      SNAPSHOT,
      fetchMock,
    );
    expect(result.source).toBe("gemini");
    expect(result.modelId).toBe("gemini-2.5-flash");
    expect(Number.isNaN(Date.parse(result.generatedAt))).toBe(false);
    expect(result.fallbackLabel).toBeNull();
    expect(result.sections.travel).toContain("public transit");
    const foodItem = result.precautions.find(
      (p) => p.id === "food_balanced_hydration",
    );
    expect(foodItem?.recommendation).toContain("steady water intake");
  });

  it("falls back safely with null modelId when Gemini returns an unknown precaution ID or HTTP error", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const unknownIdFetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      morning:
                        "Check the morning modelled update before opening windows.",
                      travel:
                        "Continue using public transit to keep emissions low.",
                      outdoor:
                        "Keep outdoor activity moderate and avoid busy roads.",
                      indoor:
                        "Reduce indoor dust with damp mopping and avoid smoke.",
                      evening:
                        "Review tomorrow's forecast and close windows if smoke rises.",
                      precautions: [
                        {
                          id: "invented_unknown_id",
                          recommendation:
                            "This unknown precaution ID must be rejected safely.",
                          reason:
                            "Unknown IDs should trigger deterministic fallback.",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const rejectedResult = await generatePersonalizedDailyPlan(
      PROFILE,
      SNAPSHOT,
      unknownIdFetchMock,
    );
    expect(rejectedResult.source).toBe("fallback");
    expect(rejectedResult.modelId).toBeNull();
    expect(rejectedResult.fallbackLabel).toBe(FALLBACK_LABEL);

    const httpErrorFetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("upstream error", { status: 500 }));
    const errorResult = await generatePersonalizedDailyPlan(
      PROFILE,
      SNAPSHOT,
      httpErrorFetchMock,
    );
    expect(errorResult.source).toBe("fallback");
    expect(errorResult.modelId).toBeNull();
    expect(errorResult.fallbackLabel).toBe(FALLBACK_LABEL);
  });
});
