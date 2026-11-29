export const MODELLED_DATA_DISCLOSURE =
  "Air quality values are modelled estimates, not readings from a local ground monitoring station.";
export const OPEN_METEO_ATTRIBUTION =
  "Air quality data by Open-Meteo.com (CAMS)";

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
