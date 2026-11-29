export const MODELLED_DATA_DISCLOSURE =
  "Air quality values are modelled estimates, not readings from a local ground monitoring station.";
export const OPEN_METEO_ATTRIBUTION =
  "Air quality data by Open-Meteo.com (CAMS)";

/**
 * Open-Meteo `domains=auto` does not expose a domain field in the response.
 * Document the applicable CAMS domain from provider bounds without inventing
 * unverified precision.
 */
export function describeCamsDomainSelection(
  latitude: number,
  longitude: number,
): string {
  const inEuropeanBounds =
    latitude >= 30 && latitude <= 72 && longitude >= -25 && longitude <= 45;
  if (inEuropeanBounds) {
    return "Model domain: automatically selected by Open-Meteo (domains=auto) — CAMS European (~0.1° / ~11 km within European bounds; CAMS Global ~0.4° / ~40–45 km outside).";
  }
  return "Model domain: automatically selected by Open-Meteo (domains=auto) — CAMS Global (~0.4° / ~40–45 km spatial resolution, 3-hourly base output) outside European bounds.";
}

export type GeocodingLocation = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
  timezone?: string;
};

export function formatLocationLabel(location: GeocodingLocation): string {
  return [location.name, location.admin1, location.country]
    .filter(Boolean)
    .join(", ");
}

export type HourlyPoint = {
  time: string;
  pm25: number | null;
  pm10: number | null;
  usAqi: number | null;
  europeanAqi: number | null;
};

export type AirQualitySnapshot = {
  latitude: number;
  longitude: number;
  timezone: string;
  providerTime: string | null;
  fetchedAt: string;
  cacheStatus: "LIVE" | "CACHED";
  current: {
    pm25: number | null;
    pm10: number | null;
    usAqi: number | null;
    europeanAqi: number | null;
  };
  hourly: HourlyPoint[];
  attribution: string;
  disclosure: string;
};

export type AqiBandKey =
  | "good"
  | "moderate"
  | "sensitive"
  | "unhealthy"
  | "very-unhealthy"
  | "hazardous"
  | "unknown";

export type AqiVisual = {
  band: AqiBandKey;
  label: string;
  scale: "US AQI" | "European AQI" | "Unavailable";
  value: number | null;
  markerClass: string;
  barFill: string;
};

export function resolveAqiVisual(input: {
  usAqi: number | null;
  europeanAqi: number | null;
}): AqiVisual {
  if (input.usAqi !== null) {
    const val = Math.round(input.usAqi);
    if (val <= 50) {
      return {
        band: "good",
        label: "Good",
        scale: "US AQI",
        value: val,
        markerClass: "aqi-marker--good",
        barFill: "#10b981",
      };
    }
    if (val <= 100) {
      return {
        band: "moderate",
        label: "Moderate",
        scale: "US AQI",
        value: val,
        markerClass: "aqi-marker--moderate",
        barFill: "#f59e0b",
      };
    }
    if (val <= 150) {
      return {
        band: "sensitive",
        label: "Unhealthy for Sensitive Groups",
        scale: "US AQI",
        value: val,
        markerClass: "aqi-marker--sensitive",
        barFill: "#f97316",
      };
    }
    if (val <= 200) {
      return {
        band: "unhealthy",
        label: "Unhealthy",
        scale: "US AQI",
        value: val,
        markerClass: "aqi-marker--unhealthy",
        barFill: "#ef4444",
      };
    }
    if (val <= 300) {
      return {
        band: "very-unhealthy",
        label: "Very Unhealthy",
        scale: "US AQI",
        value: val,
        markerClass: "aqi-marker--very-unhealthy",
        barFill: "#a855f7",
      };
    }
    return {
      band: "hazardous",
      label: "Hazardous",
      scale: "US AQI",
      value: val,
      markerClass: "aqi-marker--hazardous",
      barFill: "#db2777",
    };
  }

  if (input.europeanAqi !== null) {
    const val = Math.round(input.europeanAqi);
    if (val <= 20) {
      return {
        band: "good",
        label: "Good",
        scale: "European AQI",
        value: val,
        markerClass: "aqi-marker--good",
        barFill: "#10b981",
      };
    }
    if (val <= 40) {
      return {
        band: "good",
        label: "Fair",
        scale: "European AQI",
        value: val,
        markerClass: "aqi-marker--good",
        barFill: "#10b981",
      };
    }
    if (val <= 60) {
      return {
        band: "moderate",
        label: "Moderate",
        scale: "European AQI",
        value: val,
        markerClass: "aqi-marker--moderate",
        barFill: "#f59e0b",
      };
    }
    if (val <= 80) {
      return {
        band: "unhealthy",
        label: "Poor",
        scale: "European AQI",
        value: val,
        markerClass: "aqi-marker--unhealthy",
        barFill: "#ef4444",
      };
    }
    if (val <= 100) {
      return {
        band: "very-unhealthy",
        label: "Very Poor",
        scale: "European AQI",
        value: val,
        markerClass: "aqi-marker--very-unhealthy",
        barFill: "#a855f7",
      };
    }
    return {
      band: "hazardous",
      label: "Extremely Poor",
      scale: "European AQI",
      value: val,
      markerClass: "aqi-marker--hazardous",
      barFill: "#db2777",
    };
  }

  return {
    band: "unknown",
    label: "Unavailable",
    scale: "Unavailable",
    value: null,
    markerClass: "aqi-marker--unknown",
    barFill: "#64748b",
  };
}

export type AqiCategory = {
  label: string;
  tone: "good" | "moderate" | "unhealthy" | "severe";
  description: string;
};

export function categorizeUsAqi(value: number): AqiCategory {
  if (value <= 50) {
    return {
      label: "Good",
      tone: "good",
      description: "0–50 on the US AQI scale",
    };
  }
  if (value <= 100) {
    return {
      label: "Moderate",
      tone: "moderate",
      description: "51–100 on the US AQI scale",
    };
  }
  if (value <= 150) {
    return {
      label: "Unhealthy for Sensitive Groups",
      tone: "moderate",
      description: "101–150 on the US AQI scale",
    };
  }
  if (value <= 200) {
    return {
      label: "Unhealthy",
      tone: "unhealthy",
      description: "151–200 on the US AQI scale",
    };
  }
  if (value <= 300) {
    return {
      label: "Very Unhealthy",
      tone: "severe",
      description: "201–300 on the US AQI scale",
    };
  }
  return {
    label: "Hazardous",
    tone: "severe",
    description: "301+ on the US AQI scale",
  };
}

export function categorizeEuropeanAqi(value: number): AqiCategory {
  if (value <= 20) {
    return {
      label: "Good",
      tone: "good",
      description: "0–20 on the European AQI scale",
    };
  }
  if (value <= 40) {
    return {
      label: "Fair",
      tone: "good",
      description: "21–40 on the European AQI scale",
    };
  }
  if (value <= 60) {
    return {
      label: "Moderate",
      tone: "moderate",
      description: "41–60 on the European AQI scale",
    };
  }
  if (value <= 80) {
    return {
      label: "Poor",
      tone: "unhealthy",
      description: "61–80 on the European AQI scale",
    };
  }
  if (value <= 100) {
    return {
      label: "Very Poor",
      tone: "severe",
      description: "81–100 on the European AQI scale",
    };
  }
  return {
    label: "Extremely Poor",
    tone: "severe",
    description: "101+ on the European AQI scale",
  };
}

export type GeocodeApiResponse = {
  locations?: GeocodingLocation[];
  error?: string;
};

export type AirQualityApiResponse = AirQualitySnapshot & {
  error?: string;
};

export function formatMetric(value: number | null, unit?: string): string {
  if (value === null) return "Unavailable";
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit ? `${rounded} ${unit}` : rounded;
}

export function formatTimestamp(isoOrLocal: string | null): string {
  if (!isoOrLocal) return "Unavailable";
  const parsed = new Date(isoOrLocal);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrLocal;
  }
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function getPreferredCountryHint(): string | undefined {
  if (typeof navigator === "undefined" || !navigator.language) {
    return undefined;
  }
  const match = navigator.language.match(/[-_]([A-Za-z]{2})$/);
  return match?.[1]?.toUpperCase();
}
