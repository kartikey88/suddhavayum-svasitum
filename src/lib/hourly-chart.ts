import {
  resolveAqiVisual,
  type AirQualitySnapshot,
  type AqiVisual,
  type HourlyPoint,
} from "@/lib/air-quality-types";

export type HourlyBar = {
  time: string;
  shortLabel: string;
  aqi: number | null;
  visual: AqiVisual;
  isForecast: boolean;
};

export type ForecastSummary = {
  minAqi: number | null;
  maxAqi: number | null;
  scale: "US AQI" | "European AQI" | "Unavailable";
  bars: HourlyBar[];
  availableCount: number;
};

function formatHourShort(isoOrLocal: string): string {
  const match = isoOrLocal.match(/T(\d{2}):(\d{2})/);
  if (match?.[1] && match[2]) {
    return `${match[1]}:${match[2]}`;
  }
  return isoOrLocal.slice(-5);
}

function pickHourlyAqi(
  point: HourlyPoint,
  preferScale: "US AQI" | "European AQI" | "Unavailable",
): { usAqi: number | null; europeanAqi: number | null } {
  if (preferScale === "European AQI") {
    return { usAqi: null, europeanAqi: point.europeanAqi };
  }
  if (preferScale === "US AQI") {
    return { usAqi: point.usAqi, europeanAqi: null };
  }
  return { usAqi: point.usAqi, europeanAqi: point.europeanAqi };
}

/**
 * Derive compact hourly AQI bars and forecast min/max from validated Open-Meteo
 * hourly output without inventing missing values.
 */
export function buildHourlyAqiSummary(
  snapshot: AirQualitySnapshot,
): ForecastSummary {
  const currentVisual = resolveAqiVisual({
    usAqi: snapshot.current.usAqi,
    europeanAqi: snapshot.current.europeanAqi,
  });

  let scale = currentVisual.scale;
  if (scale === "Unavailable") {
    const hasUs = snapshot.hourly.some((h) => h.usAqi !== null);
    const hasEu = snapshot.hourly.some((h) => h.europeanAqi !== null);
    scale = hasUs ? "US AQI" : hasEu ? "European AQI" : "Unavailable";
  }

  const providerTime = snapshot.providerTime;
  const bars: HourlyBar[] = snapshot.hourly.map((point) => {
    const visual = resolveAqiVisual(pickHourlyAqi(point, scale));
    const isForecast = providerTime !== null ? point.time > providerTime : true;
    return {
      time: point.time,
      shortLabel: formatHourShort(point.time),
      aqi: visual.value,
      visual,
      isForecast,
    };
  });

  const numericValues = bars
    .map((b) => b.aqi)
    .filter((v): v is number => v !== null);

  return {
    minAqi: numericValues.length > 0 ? Math.min(...numericValues) : null,
    maxAqi: numericValues.length > 0 ? Math.max(...numericValues) : null,
    scale,
    bars,
    availableCount: numericValues.length,
  };
}
