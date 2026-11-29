import { describe, expect, it } from "vitest";
import type { AirQualitySnapshot } from "./air-quality-types";
import { buildHourlyAqiSummary } from "./hourly-chart";

function makeSnapshot(
  overrides: Partial<AirQualitySnapshot> = {},
): AirQualitySnapshot {
  return {
    latitude: 12.97,
    longitude: 77.59,
    timezone: "Asia/Kolkata",
    providerTime: "2026-11-29T12:00",
    fetchedAt: "2026-11-29T06:30:00.000Z",
    cacheStatus: "LIVE",
    current: {
      pm25: 25,
      pm10: 45,
      usAqi: 78,
      europeanAqi: 42,
    },
    hourly: [
      {
        time: "2026-11-29T11:00",
        pm25: 20,
        pm10: 35,
        usAqi: 68,
        europeanAqi: 38,
      },
      {
        time: "2026-11-29T12:00",
        pm25: 25,
        pm10: 45,
        usAqi: 78,
        europeanAqi: 42,
      },
      {
        time: "2026-11-29T13:00",
        pm25: 58,
        pm10: 92,
        usAqi: 152,
        europeanAqi: 75,
      },
      {
        time: "2026-11-29T14:00",
        pm25: 165,
        pm10: 210,
        usAqi: 215,
        europeanAqi: 95,
      },
    ],
    attribution: "Air quality data by Open-Meteo.com (CAMS)",
    disclosure:
      "Air quality values are modelled estimates, not readings from a local ground monitoring station.",
    ...overrides,
  };
}

describe("buildHourlyAqiSummary", () => {
  it("computes min/max AQI, category colours, and forecast vs past/current flags", () => {
    const summary = buildHourlyAqiSummary(makeSnapshot());
    expect(summary.scale).toBe("US AQI");
    expect(summary.minAqi).toBe(68);
    expect(summary.maxAqi).toBe(215);
    expect(summary.availableCount).toBe(4);
    expect(summary.bars[0]?.isForecast).toBe(false);
    expect(summary.bars[1]?.isForecast).toBe(false);
    expect(summary.bars[2]?.isForecast).toBe(true);
    expect(summary.bars[2]?.visual.band).toBe("unhealthy");
    expect(summary.bars[3]?.visual.band).toBe("very-unhealthy");
  });

  it("handles missing hourly values without fabricating numbers", () => {
    const summary = buildHourlyAqiSummary(
      makeSnapshot({
        current: { pm25: null, pm10: null, usAqi: null, europeanAqi: null },
        hourly: [
          {
            time: "2026-11-29T12:00",
            pm25: null,
            pm10: null,
            usAqi: null,
            europeanAqi: null,
          },
        ],
      }),
    );
    expect(summary.scale).toBe("Unavailable");
    expect(summary.minAqi).toBeNull();
    expect(summary.maxAqi).toBeNull();
    expect(summary.availableCount).toBe(0);
    expect(summary.bars[0]?.aqi).toBeNull();
  });
});
