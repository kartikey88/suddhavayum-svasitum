import { z } from "zod";
import {
  MODELLED_DATA_DISCLOSURE,
  OPEN_METEO_ATTRIBUTION,
  type AirQualitySnapshot,
  type GeocodingLocation,
  type HourlyPoint,
} from "./air-quality-types";

export {
  categorizeEuropeanAqi,
  categorizeUsAqi,
  describeCamsDomainSelection,
  MODELLED_DATA_DISCLOSURE,
  OPEN_METEO_ATTRIBUTION,
  type AirQualitySnapshot,
  type AqiCategory,
  type GeocodingLocation,
  type HourlyPoint,
} from "./air-quality-types";

export const OPEN_METEO_GEOCODING_URL =
  "https://geocoding-api.open-meteo.com/v1/search";
export const OPEN_METEO_AIR_QUALITY_URL =
  "https://air-quality-api.open-meteo.com/v1/air-quality";

const UPSTREAM_TIMEOUT_MS = 8_000;
const AIR_QUALITY_CACHE_TTL_MS = 10 * 60 * 1000;

export const GeocodeQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, "Enter at least 2 characters for a city name.")
    .max(100, "City query is too long."),
});

export const AirQualityQuerySchema = z.object({
  lat: z.coerce
    .number()
    .finite()
    .min(-90, "Latitude must be between -90 and 90.")
    .max(90, "Latitude must be between -90 and 90."),
  lon: z.coerce
    .number()
    .finite()
    .min(-180, "Longitude must be between -180 and 180.")
    .max(180, "Longitude must be between -180 and 180."),
});

const GeocodingResultItemSchema = z.object({
  id: z.number(),
  name: z.string().min(1),
  latitude: z.number(),
  longitude: z.number(),
  country: z.string().optional(),
  admin1: z.string().optional(),
  timezone: z.string().optional(),
});

export const OpenMeteoGeocodingResponseSchema = z.object({
  results: z.array(GeocodingResultItemSchema).optional(),
});

const OpenMeteoCurrentSchema = z.object({
  time: z.string().min(1),
  pm2_5: z.number().finite().nullable().optional(),
  pm10: z.number().finite().nullable().optional(),
  us_aqi: z.number().finite().nullable().optional(),
  european_aqi: z.number().finite().nullable().optional(),
});

const OpenMeteoHourlySchema = z.object({
  time: z.array(z.string()),
  pm2_5: z.array(z.number().finite().nullable()).optional(),
  pm10: z.array(z.number().finite().nullable()).optional(),
  us_aqi: z.array(z.number().finite().nullable()).optional(),
  european_aqi: z.array(z.number().finite().nullable()).optional(),
});

export const OpenMeteoAirQualityResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string().optional(),
  current: OpenMeteoCurrentSchema.optional(),
  hourly: OpenMeteoHourlySchema.optional(),
});

type CacheEntry = {
  expiresAt: number;
  data: Omit<AirQualitySnapshot, "cacheStatus">;
};

const airQualityCache = new Map<string, CacheEntry>();

export function clearAirQualityCache(): void {
  airQualityCache.clear();
}

export async function fetchGeocodingLocations(
  query: string,
  fetchFn: typeof fetch = fetch,
): Promise<GeocodingLocation[]> {
  const url = new URL(OPEN_METEO_GEOCODING_URL);
  url.searchParams.set("name", query);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const response = await fetchFn(url.toString(), {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Geocoding upstream failed with status ${response.status}`);
  }

  const raw: unknown = await response.json();
  const parsed = OpenMeteoGeocodingResponseSchema.parse(raw);
  return parsed.results ?? [];
}

export function normalizeAirQualityResponse(
  raw: unknown,
  fetchedAt: string,
): Omit<AirQualitySnapshot, "cacheStatus"> {
  const parsed = OpenMeteoAirQualityResponseSchema.parse(raw);
  const current = parsed.current;
  const hourlyRaw = parsed.hourly;

  const hourly: HourlyPoint[] = [];
  if (hourlyRaw) {
    const length = Math.min(hourlyRaw.time.length, 24);
    for (let i = 0; i < length; i += 1) {
      const time = hourlyRaw.time[i];
      if (!time) continue;
      hourly.push({
        time,
        pm25: hourlyRaw.pm2_5?.[i] ?? null,
        pm10: hourlyRaw.pm10?.[i] ?? null,
        usAqi: hourlyRaw.us_aqi?.[i] ?? null,
        europeanAqi: hourlyRaw.european_aqi?.[i] ?? null,
      });
    }
  }

  return {
    latitude: parsed.latitude,
    longitude: parsed.longitude,
    timezone: parsed.timezone ?? "UTC",
    providerTime: current?.time ?? null,
    fetchedAt,
    current: {
      pm25: current?.pm2_5 ?? null,
      pm10: current?.pm10 ?? null,
      usAqi: current?.us_aqi ?? null,
      europeanAqi: current?.european_aqi ?? null,
    },
    hourly,
    attribution: OPEN_METEO_ATTRIBUTION,
    disclosure: MODELLED_DATA_DISCLOSURE,
  };
}

export async function fetchAirQualitySnapshot(
  lat: number,
  lon: number,
  fetchFn: typeof fetch = fetch,
): Promise<AirQualitySnapshot> {
  const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const now = Date.now();
  const cached = airQualityCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return {
      ...cached.data,
      cacheStatus: "CACHED",
    };
  }

  const url = new URL(OPEN_METEO_AIR_QUALITY_URL);
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("current", "pm2_5,pm10,us_aqi,european_aqi");
  url.searchParams.set("hourly", "pm2_5,pm10,us_aqi,european_aqi");
  url.searchParams.set("forecast_days", "1");
  url.searchParams.set("timezone", "auto");

  const response = await fetchFn(url.toString(), {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(
      `Air quality upstream failed with status ${response.status}`,
    );
  }

  const raw: unknown = await response.json();
  const normalized = normalizeAirQualityResponse(raw, new Date().toISOString());

  airQualityCache.set(cacheKey, {
    expiresAt: now + AIR_QUALITY_CACHE_TTL_MS,
    data: normalized,
  });

  return {
    ...normalized,
    cacheStatus: "LIVE",
  };
}
