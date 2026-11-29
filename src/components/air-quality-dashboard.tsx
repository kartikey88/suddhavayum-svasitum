"use client";

import { useState, type FormEvent } from "react";
import { Card } from "@/components/card";
import { StatusMessage } from "@/components/status-message";
import {
  categorizeEuropeanAqi,
  categorizeUsAqi,
  formatLocationLabel,
  MODELLED_DATA_DISCLOSURE,
  OPEN_METEO_ATTRIBUTION,
  type AirQualitySnapshot,
  type AqiCategory,
  type GeocodingLocation,
} from "@/lib/air-quality-types";

type GeocodeApiResponse = {
  locations?: GeocodingLocation[];
  error?: string;
};

type AirQualityApiResponse = AirQualitySnapshot & {
  error?: string;
};

function formatMetric(value: number | null, unit?: string): string {
  if (value === null) return "Unavailable";
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit ? `${rounded} ${unit}` : rounded;
}

function formatTimestamp(isoOrLocal: string | null): string {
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

function toneBadgeClasses(tone: AqiCategory["tone"]): string {
  switch (tone) {
    case "good":
      return "border-success/40 bg-success/10 text-success";
    case "moderate":
      return "border-warning/40 bg-warning/10 text-warning";
    case "unhealthy":
    case "severe":
      return "border-danger/40 bg-danger/10 text-danger";
  }
}

export function AirQualityDashboard() {
  const [query, setQuery] = useState("");
  const [locations, setLocations] = useState<GeocodingLocation[]>([]);
  const [selectedLocation, setSelectedLocation] =
    useState<GeocodingLocation | null>(null);
  const [snapshot, setSnapshot] = useState<AirQualitySnapshot | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingAirQuality, setLoadingAirQuality] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  async function loadAirQuality(location: GeocodingLocation) {
    setSelectedLocation(location);
    setLoadingAirQuality(true);
    setErrorMessage(null);

    try {
      const params = new URLSearchParams({
        lat: String(location.latitude),
        lon: String(location.longitude),
      });
      const response = await fetch(`/api/air-quality?${params.toString()}`);
      const data = (await response.json()) as AirQualityApiResponse;

      if (!response.ok) {
        setSnapshot(null);
        setErrorMessage(
          data.error ?? "Unable to load air quality data for this location.",
        );
        return;
      }

      setSnapshot(data);
    } catch {
      setSnapshot(null);
      setErrorMessage(
        "Network error while loading air quality data. Please try again.",
      );
    } finally {
      setLoadingAirQuality(false);
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setErrorMessage("Enter at least 2 characters to search for a city.");
      return;
    }

    setSearching(true);
    setHasSearched(true);
    setErrorMessage(null);
    setLocations([]);

    try {
      const params = new URLSearchParams({ q: trimmed });
      const response = await fetch(`/api/geocode?${params.toString()}`);
      const data = (await response.json()) as GeocodeApiResponse;

      if (!response.ok) {
        setErrorMessage(data.error ?? "Unable to search for that city.");
        return;
      }

      const results = data.locations ?? [];
      setLocations(results);

      if (results.length === 1 && results[0]) {
        await loadAirQuality(results[0]);
      }
    } catch {
      setErrorMessage(
        "Network error while searching for locations. Please try again.",
      );
    } finally {
      setSearching(false);
    }
  }

  const usAqi = snapshot?.current.usAqi ?? null;
  const europeanAqi = snapshot?.current.europeanAqi ?? null;
  const usCategory = usAqi !== null ? categorizeUsAqi(usAqi) : null;
  const euCategory =
    europeanAqi !== null ? categorizeEuropeanAqi(europeanAqi) : null;

  return (
    <div className="space-y-8">
      <Card>
        <form onSubmit={handleSearch} className="space-y-4">
          <div>
            <label
              htmlFor="city-search"
              className="block text-sm font-semibold text-foreground"
            >
              Search for a city
            </label>
            <p className="mt-1 text-xs text-muted-foreground">
              Uses Open-Meteo Geocoding. If multiple cities match, select the
              exact location below.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="city-search"
              name="city"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="e.g., Bengaluru, Delhi, Pune"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 disabled:opacity-60"
            >
              {searching ? "Searching…" : "Search city"}
            </button>
          </div>
        </form>

        {locations.length > 1 ? (
          <div className="mt-5 border-t border-border pt-4">
            <p className="text-sm font-semibold text-foreground">
              Select the matching location ({locations.length} results)
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {locations.map((location) => {
                const isSelected = selectedLocation?.id === location.id;
                return (
                  <li key={location.id}>
                    <button
                      type="button"
                      onClick={() => void loadAirQuality(location)}
                      aria-pressed={isSelected}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-left text-sm transition-colors hover:bg-surface-muted"
                    >
                      <span className="block font-semibold text-foreground">
                        {formatLocationLabel(location)}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {location.latitude.toFixed(2)}°,{" "}
                        {location.longitude.toFixed(2)}°
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Card>

      {errorMessage ? (
        <StatusMessage variant="error" title="Air quality data unavailable">
          {errorMessage}
        </StatusMessage>
      ) : null}

      {hasSearched && !searching && !errorMessage && locations.length === 0 ? (
        <StatusMessage variant="info" title="No matching locations found">
          Try a broader city name or check spelling.
        </StatusMessage>
      ) : null}

      {loadingAirQuality ? (
        <StatusMessage variant="info" title="Loading air quality estimates">
          Fetching modelled data from Open-Meteo…
        </StatusMessage>
      ) : null}

      {!hasSearched && !snapshot && !loadingAirQuality && !errorMessage ? (
        <StatusMessage title="Select a city to view modelled air quality">
          Search for your city above to load current modelled PM2.5, PM10, and
          provider-supplied AQI estimates from Open-Meteo.
        </StatusMessage>
      ) : null}

      {snapshot && selectedLocation && !loadingAirQuality ? (
        <div className="space-y-6">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                  Selected location
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight">
                  {formatLocationLabel(selectedLocation)}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Coordinates: {snapshot.latitude.toFixed(2)}°,{" "}
                  {snapshot.longitude.toFixed(2)}° · Timezone:{" "}
                  {snapshot.timezone}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-semibold text-foreground">
                  Status: {snapshot.cacheStatus}
                </span>
                <button
                  type="button"
                  onClick={() => void loadAirQuality(selectedLocation)}
                  className="rounded-md border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-surface-muted"
                >
                  Refresh
                </button>
              </div>
            </div>

            <dl className="mt-4 grid gap-3 border-t border-border pt-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-semibold text-foreground">
                  Provider model timestamp
                </dt>
                <dd className="mt-0.5 text-muted-foreground">
                  {formatTimestamp(snapshot.providerTime)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Retrieved at</dt>
                <dd className="mt-0.5 text-muted-foreground">
                  {formatTimestamp(snapshot.fetchedAt)} (
                  {snapshot.cacheStatus === "LIVE"
                    ? "Live response"
                    : "Cached response"}
                  )
                </dd>
              </div>
            </dl>
          </Card>

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="md:col-span-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Provider AQI indicator
              </p>
              {usAqi !== null && usCategory ? (
                <div className="mt-2">
                  <p className="text-3xl font-bold tracking-tight">
                    {Math.round(usAqi)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-muted-foreground">
                    US AQI (Open-Meteo modelled)
                  </p>
                  <span
                    className={`mt-3 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${toneBadgeClasses(usCategory.tone)}`}
                  >
                    {usCategory.label}
                  </span>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {usCategory.description}
                  </p>
                  {europeanAqi !== null && euCategory ? (
                    <p className="mt-3 border-t border-border pt-2 text-xs text-muted-foreground">
                      European AQI: {Math.round(europeanAqi)} (
                      {euCategory.label})
                    </p>
                  ) : null}
                </div>
              ) : europeanAqi !== null && euCategory ? (
                <div className="mt-2">
                  <p className="text-3xl font-bold tracking-tight">
                    {Math.round(europeanAqi)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-muted-foreground">
                    European AQI (Open-Meteo modelled)
                  </p>
                  <span
                    className={`mt-3 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${toneBadgeClasses(euCategory.tone)}`}
                  >
                    {euCategory.label}
                  </span>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {euCategory.description}
                  </p>
                </div>
              ) : (
                <div className="mt-2">
                  <p className="text-base font-semibold text-foreground">
                    Unavailable
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Neither US AQI nor European AQI was returned by Open-Meteo
                    for this location. See pollutant values.
                  </p>
                </div>
              )}
            </Card>

            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Fine particulate matter (PM2.5)
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight">
                {formatMetric(snapshot.current.pm25, "µg/m³")}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Current modelled surface concentration.
              </p>
            </Card>

            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Coarse particulate matter (PM10)
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight">
                {formatMetric(snapshot.current.pm10, "µg/m³")}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Current modelled surface concentration.
              </p>
            </Card>
          </div>

          {snapshot.hourly.length > 0 ? (
            <Card>
              <h3 className="text-lg font-semibold">
                24-hour modelled hourly output
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Hourly forecast and model output from Open-Meteo CAMS (separate
                from the current snapshot above).
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th scope="col" className="py-2 pr-3 font-semibold">
                        Time
                      </th>
                      <th scope="col" className="py-2 pr-3 font-semibold">
                        PM2.5 (µg/m³)
                      </th>
                      <th scope="col" className="py-2 pr-3 font-semibold">
                        PM10 (µg/m³)
                      </th>
                      <th scope="col" className="py-2 pr-3 font-semibold">
                        US AQI
                      </th>
                      <th scope="col" className="py-2 font-semibold">
                        European AQI
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.hourly.map((point) => (
                      <tr
                        key={point.time}
                        className="border-b border-border/60 last:border-b-0"
                      >
                        <td className="py-2 pr-3 font-medium text-foreground">
                          {formatTimestamp(point.time)}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {point.pm25 !== null ? point.pm25.toFixed(1) : "—"}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {point.pm10 !== null ? point.pm10.toFixed(1) : "—"}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {point.usAqi !== null ? Math.round(point.usAqi) : "—"}
                        </td>
                        <td className="py-2 text-muted-foreground">
                          {point.europeanAqi !== null
                            ? Math.round(point.europeanAqi)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          <blockquote className="border-l-4 border-accent bg-surface p-4 text-sm">
            <p className="font-medium text-foreground">
              {MODELLED_DATA_DISCLOSURE}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {OPEN_METEO_ATTRIBUTION}. US AQI and European AQI are
              provider-supplied modelled indicators, not official CPCB AQI or
              ground-station readings.
            </p>
          </blockquote>
        </div>
      ) : null}
    </div>
  );
}
