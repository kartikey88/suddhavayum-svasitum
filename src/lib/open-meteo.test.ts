import { afterEach, describe, expect, it, vi } from "vitest";
import { formatLocationLabel, resolveAqiVisual } from "./air-quality-types";
import {
  AirQualityQuerySchema,
  categorizeEuropeanAqi,
  categorizeUsAqi,
  clearAirQualityCache,
  describeCamsDomainSelection,
  fetchAirQualitySnapshot,
  fetchGeocodingLocations,
  GeocodeQuerySchema,
  MODELLED_DATA_DISCLOSURE,
  normalizeAirQualityResponse,
  OPEN_METEO_AIR_QUALITY_URL,
  OPEN_METEO_ATTRIBUTION,
  OPEN_METEO_GEOCODING_URL,
  rankGeocodingLocations,
} from "./open-meteo";

afterEach(() => {
  clearAirQualityCache();
});

describe("query validation schemas", () => {
  it("validates city search queries", () => {
    expect(GeocodeQuerySchema.safeParse({ q: "Bengaluru" }).success).toBe(true);
    expect(GeocodeQuerySchema.safeParse({ q: "a" }).success).toBe(false);
    expect(GeocodeQuerySchema.safeParse({ q: "x".repeat(101) }).success).toBe(
      false,
    );
  });

  it("validates coordinate ranges", () => {
    expect(
      AirQualityQuerySchema.safeParse({ lat: "12.97", lon: "77.59" }).success,
    ).toBe(true);
    expect(
      AirQualityQuerySchema.safeParse({ lat: "95", lon: "77.59" }).success,
    ).toBe(false);
    expect(
      AirQualityQuerySchema.safeParse({ lat: "12.97", lon: "-181" }).success,
    ).toBe(false);
    expect(
      AirQualityQuerySchema.safeParse({ lat: "abc", lon: "77.59" }).success,
    ).toBe(false);
  });
});

describe("fetchGeocodingLocations", () => {
  it("queries the fixed Open-Meteo geocoding host and returns parsed results", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              id: 1,
              name: "Bengaluru",
              latitude: 12.9719,
              longitude: 77.5937,
              country: "India",
              admin1: "Karnataka",
              timezone: "Asia/Kolkata",
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const results = await fetchGeocodingLocations("Bengaluru", fetchMock);
    expect(results).toHaveLength(1);
    expect(results[0]?.name).toBe("Bengaluru");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl.startsWith(OPEN_METEO_GEOCODING_URL)).toBe(true);
  });

  it("throws when upstream returns an error status", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("error", { status: 503 }));

    await expect(
      fetchGeocodingLocations("Bengaluru", fetchMock),
    ).rejects.toThrow(/503/);
  });

  it("throws when upstream returns invalid schema", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ results: [{ id: "bad" }] }), {
        status: 200,
      }),
    );

    await expect(
      fetchGeocodingLocations("Bengaluru", fetchMock),
    ).rejects.toThrow();
  });
});

describe("normalizeAirQualityResponse & fetchAirQualitySnapshot", () => {
  it("never fabricates missing pollutant or AQI fields", () => {
    const normalized = normalizeAirQualityResponse(
      {
        latitude: 12.97,
        longitude: 77.59,
        timezone: "Asia/Kolkata",
        current: {
          time: "2026-11-27T12:00",
          pm2_5: 32.4,
          pm10: null,
        },
      },
      "2026-11-27T06:35:00.000Z",
    );

    expect(normalized.current.pm25).toBe(32.4);
    expect(normalized.current.pm10).toBeNull();
    expect(normalized.current.usAqi).toBeNull();
    expect(normalized.current.europeanAqi).toBeNull();
    expect(normalized.disclosure).toBe(MODELLED_DATA_DISCLOSURE);
    expect(normalized.attribution).toBe(OPEN_METEO_ATTRIBUTION);
  });

  it("returns LIVE then CACHED on repeated requests for the same coordinates", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          latitude: 28.61,
          longitude: 77.21,
          timezone: "Asia/Kolkata",
          current: {
            time: "2026-11-27T12:00",
            pm2_5: 88.2,
            pm10: 140.5,
            us_aqi: 168,
            european_aqi: 92,
          },
        }),
        { status: 200 },
      ),
    );

    const first = await fetchAirQualitySnapshot(28.61, 77.21, fetchMock);
    expect(first.cacheStatus).toBe("LIVE");
    expect(first.current.usAqi).toBe(168);
    expect(
      String(fetchMock.mock.calls[0]?.[0]).startsWith(
        OPEN_METEO_AIR_QUALITY_URL,
      ),
    ).toBe(true);

    const second = await fetchAirQualitySnapshot(28.61, 77.21, fetchMock);
    expect(second.cacheStatus).toBe("CACHED");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("AQI categorization helpers", () => {
  it("categorizes US AQI boundaries accurately", () => {
    expect(categorizeUsAqi(50).label).toBe("Good");
    expect(categorizeUsAqi(51).label).toBe("Moderate");
    expect(categorizeUsAqi(101).label).toBe("Unhealthy for Sensitive Groups");
    expect(categorizeUsAqi(151).label).toBe("Unhealthy");
    expect(categorizeUsAqi(201).label).toBe("Very Unhealthy");
    expect(categorizeUsAqi(301).label).toBe("Hazardous");
  });

  it("categorizes European AQI boundaries accurately", () => {
    expect(categorizeEuropeanAqi(20).label).toBe("Good");
    expect(categorizeEuropeanAqi(40).label).toBe("Fair");
    expect(categorizeEuropeanAqi(60).label).toBe("Moderate");
    expect(categorizeEuropeanAqi(80).label).toBe("Poor");
    expect(categorizeEuropeanAqi(100).label).toBe("Very Poor");
    expect(categorizeEuropeanAqi(101).label).toBe("Extremely Poor");
  });
});

describe("formatLocationLabel", () => {
  it("formats name, admin1, and country when present and omits missing fields", () => {
    expect(
      formatLocationLabel({
        id: 1,
        name: "Bengaluru",
        admin1: "Karnataka",
        country: "India",
        latitude: 12.97,
        longitude: 77.59,
      }),
    ).toBe("Bengaluru, Karnataka, India");

    expect(
      formatLocationLabel({
        id: 2,
        name: "Delhi",
        latitude: 28.61,
        longitude: 77.21,
      }),
    ).toBe("Delhi");
  });
});

describe("resolveAqiVisual", () => {
  it("maps US AQI bands to accurate categories and marker classes including purple and magenta", () => {
    expect(resolveAqiVisual({ usAqi: 42, europeanAqi: 20 })).toMatchObject({
      band: "good",
      scale: "US AQI",
      value: 42,
      markerClass: "aqi-marker--good",
    });
    expect(resolveAqiVisual({ usAqi: 175, europeanAqi: null })).toMatchObject({
      band: "unhealthy",
      markerClass: "aqi-marker--unhealthy",
    });
    expect(resolveAqiVisual({ usAqi: 235, europeanAqi: null })).toMatchObject({
      band: "very-unhealthy",
      markerClass: "aqi-marker--very-unhealthy",
    });
    expect(resolveAqiVisual({ usAqi: 340, europeanAqi: null })).toMatchObject({
      band: "hazardous",
      markerClass: "aqi-marker--hazardous",
    });
  });

  it("falls back to European AQI and handles missing values", () => {
    expect(resolveAqiVisual({ usAqi: null, europeanAqi: 85 })).toMatchObject({
      band: "very-unhealthy",
      scale: "European AQI",
      value: 85,
    });
    expect(resolveAqiVisual({ usAqi: null, europeanAqi: null })).toMatchObject({
      band: "unknown",
      scale: "Unavailable",
      value: null,
    });
  });
});

describe("describeCamsDomainSelection", () => {
  it("documents CAMS Global outside Europe and CAMS European within European bounds", () => {
    expect(describeCamsDomainSelection(12.97, 77.59)).toContain("CAMS Global");
    expect(describeCamsDomainSelection(12.97, 77.59)).not.toContain("11 km");
    expect(describeCamsDomainSelection(48.85, 2.35)).toContain("CAMS European");
  });
});

describe("rankGeocodingLocations", () => {
  it("prioritizes exact major city matches over small towns with the same name", () => {
    const ranked = rankGeocodingLocations(
      [
        {
          id: 1,
          name: "Delhi",
          latitude: 42.27,
          longitude: -74.91,
          admin1: "New York",
          country: "United States",
          country_code: "US",
          population: 3000,
        },
        {
          id: 2,
          name: "Delhi",
          latitude: 37.43,
          longitude: -120.77,
          admin1: "California",
          country: "United States",
          country_code: "US",
          population: 11000,
        },
        {
          id: 3,
          name: "Delhi",
          latitude: 28.65,
          longitude: 77.23,
          admin1: "Delhi",
          country: "India",
          country_code: "IN",
          timezone: "Asia/Kolkata",
          population: 10927986,
        },
      ],
      "Delhi",
      "IN",
    );

    expect(ranked[0]?.id).toBe(3);
    expect(ranked[0]?.country).toBe("India");
    expect(ranked[0]?.timezone).toBe("Asia/Kolkata");
  });

  it("caps results at 5 and preserves entries without optional population", () => {
    const raw = Array.from({ length: 8 }, (_, idx) => ({
      id: idx + 1,
      name: `TestCity ${idx + 1}`,
      latitude: 10 + idx,
      longitude: 20 + idx,
      country: "India",
    }));
    const ranked = rankGeocodingLocations(raw, "TestCity");
    expect(ranked).toHaveLength(5);
  });
});
