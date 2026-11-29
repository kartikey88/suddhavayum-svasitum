"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { ButtonLink } from "@/components/button-link";
import { Card } from "@/components/card";
import { StatusMessage } from "@/components/status-message";
import {
  describeCamsDomainSelection,
  formatLocationLabel,
  MODELLED_DATA_DISCLOSURE,
  OPEN_METEO_ATTRIBUTION,
  resolveAqiVisual,
  type AirQualitySnapshot,
  type GeocodingLocation,
} from "@/lib/air-quality-types";
import { buildHourlyAqiSummary, type HourlyBar } from "@/lib/hourly-chart";
import { parseStoredHouseholdProfile } from "@/lib/household-profile";
import { ROUTES } from "@/lib/site";
import { STORAGE_KEYS } from "@/lib/storage";

type GeocodeApiResponse = {
  locations?: GeocodingLocation[];
  error?: string;
};

type AirQualityApiResponse = AirQualitySnapshot & {
  error?: string;
};

const SESSION_CITY_KEY = "suddhavayum.homeCity.v1";
const SESSION_CITY_EVENT = "suddhavayum-home-city-change";

function subscribeToSessionCity(onStoreChange: () => void): () => void {
  window.addEventListener(SESSION_CITY_EVENT, onStoreChange);
  return () => window.removeEventListener(SESSION_CITY_EVENT, onStoreChange);
}

function getClientSessionCityRaw(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_CITY_KEY);
  } catch {
    return null;
  }
}

function getServerSessionCityRaw(): undefined {
  return undefined;
}

function parseSessionCity(
  raw: string | null | undefined,
): GeocodingLocation | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as GeocodingLocation).id === "number" &&
      typeof (parsed as GeocodingLocation).name === "string" &&
      typeof (parsed as GeocodingLocation).latitude === "number" &&
      typeof (parsed as GeocodingLocation).longitude === "number"
    ) {
      return parsed as GeocodingLocation;
    }
    return null;
  } catch {
    return null;
  }
}

function writeSessionCity(location: GeocodingLocation): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_CITY_KEY, JSON.stringify(location));
    window.dispatchEvent(new Event(SESSION_CITY_EVENT));
  } catch {
    // Ignore sessionStorage errors when blocked.
  }
}

const DOCUMENTED_FALLBACK_CITY: GeocodingLocation = {
  id: 1261481,
  name: "New Delhi",
  admin1: "Delhi",
  country: "India",
  latitude: 28.6139,
  longitude: 77.209,
  timezone: "Asia/Kolkata",
};

function subscribeToStorage(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function getClientProfileRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.profile);
  } catch {
    return null;
  }
}

function getServerProfileRaw(): undefined {
  return undefined;
}

function formatTimestamp(isoOrLocal: string | null): string {
  if (!isoOrLocal) return "Unavailable";
  const parsed = new Date(isoOrLocal);
  if (Number.isNaN(parsed.getTime())) return isoOrLocal;
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatMetric(value: number | null, unit: string): string {
  if (value === null) return "Unavailable";
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return `${rounded} ${unit}`;
}

export function HomepageAqiDashboard() {
  const rawProfile = useSyncExternalStore<string | null | undefined>(
    subscribeToStorage,
    getClientProfileRaw,
    getServerProfileRaw,
  );
  const savedProfile = useMemo(
    () =>
      rawProfile === undefined ? null : parseStoredHouseholdProfile(rawProfile),
    [rawProfile],
  );

  const rawSessionCity = useSyncExternalStore<string | null | undefined>(
    subscribeToSessionCity,
    getClientSessionCityRaw,
    getServerSessionCityRaw,
  );
  const manualLocation = useMemo(
    () => parseSessionCity(rawSessionCity),
    [rawSessionCity],
  );
  // Priority: 1) homepage search selection in this session,
  // 2) valid saved household profile, 3) New Delhi fallback.
  const activeLocation =
    rawProfile === undefined || rawSessionCity === undefined
      ? null
      : (manualLocation ?? savedProfile?.city ?? DOCUMENTED_FALLBACK_CITY);
  const locationSourceLabel =
    manualLocation !== null
      ? `Showing modelled Open-Meteo data for ${formatLocationLabel(manualLocation)}.`
      : savedProfile
        ? `Centred on your saved household city (${formatLocationLabel(savedProfile.city)}).`
        : `Showing default initial city (${formatLocationLabel(DOCUMENTED_FALLBACK_CITY)}). Search below or complete household setup to switch cities.`;
  const activeLocationKey = activeLocation
    ? `${activeLocation.id}:${activeLocation.latitude}:${activeLocation.longitude}`
    : null;

  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<GeocodingLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [noResults, setNoResults] = useState(false);

  const searchRequestIdRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);

  const [snapshotState, setSnapshotState] = useState<{
    locationKey: string;
    data: AirQualitySnapshot;
  } | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{
    locationKey: string | null;
    message: string;
  } | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [hoveredBar, setHoveredBar] = useState<HourlyBar | null>(null);

  const snapshot =
    snapshotState && snapshotState.locationKey === activeLocationKey
      ? snapshotState.data
      : null;
  const loadingData = loadingKey !== null && loadingKey === activeLocationKey;
  const errorMessage =
    errorState &&
    (errorState.locationKey === null ||
      errorState.locationKey === activeLocationKey)
      ? errorState.message
      : null;

  const fetchAirQuality = useCallback(
    async (
      location: GeocodingLocation,
      locationKey: string,
      signal?: AbortSignal,
    ) => {
      setLoadingKey(locationKey);
      setErrorState(null);

      try {
        const params = new URLSearchParams({
          lat: String(location.latitude),
          lon: String(location.longitude),
        });
        const response = await fetch(`/api/air-quality?${params.toString()}`, {
          signal,
        });
        const data = (await response.json()) as AirQualityApiResponse;
        if (signal?.aborted) return;

        if (!response.ok) {
          setSnapshotState(null);
          setErrorState({
            locationKey,
            message:
              data.error ?? "Unable to load modelled air quality right now.",
          });
          return;
        }

        setSnapshotState({ locationKey, data });
      } catch {
        if (signal?.aborted) return;
        setSnapshotState(null);
        setErrorState({
          locationKey,
          message:
            "Network error while loading modelled air quality. Please retry.",
        });
      } finally {
        if (!signal?.aborted) {
          setLoadingKey(null);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!activeLocation || !activeLocationKey) return;
    const controller = new AbortController();
    const timerId = window.setTimeout(() => {
      void fetchAirQuality(
        activeLocation,
        activeLocationKey,
        controller.signal,
      );
    }, 0);
    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [activeLocation, activeLocationKey, retryCount, fetchAirQuality]);

  function handleSelectCity(location: GeocodingLocation) {
    searchRequestIdRef.current += 1;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;

    writeSessionCity(location);
    setQuery(formatLocationLabel(location));
    setNoResults(false);
    setErrorState(null);
    setCandidates([]);
    setSearching(false);
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setNoResults(false);
      setCandidates([]);
      setErrorState({
        locationKey: null,
        message: "Enter at least 2 characters to search for a city.",
      });
      return;
    }

    const requestId = searchRequestIdRef.current + 1;
    searchRequestIdRef.current = requestId;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setNoResults(false);
    setErrorState(null);
    setCandidates([]);

    try {
      const params = new URLSearchParams({ q: trimmed });
      const langMatch =
        typeof navigator !== "undefined" && navigator.language
          ? navigator.language.match(/[-_]([A-Za-z]{2})$/)
          : null;
      if (langMatch?.[1]) {
        params.set("country", langMatch[1].toUpperCase());
      }

      const response = await fetch(`/api/geocode?${params.toString()}`, {
        signal: controller.signal,
      });
      const data = (await response.json()) as GeocodeApiResponse;

      if (
        controller.signal.aborted ||
        requestId !== searchRequestIdRef.current
      ) {
        return;
      }

      if (!response.ok) {
        setNoResults(false);
        setErrorState({
          locationKey: null,
          message: data.error ?? "Unable to search for that city.",
        });
        return;
      }

      const results = data.locations ?? [];
      if (results.length === 0) {
        setCandidates([]);
        setNoResults(true);
      } else if (results.length === 1 && results[0]) {
        handleSelectCity(results[0]);
      } else {
        setNoResults(false);
        setCandidates(results);
      }
    } catch {
      if (
        controller.signal.aborted ||
        requestId !== searchRequestIdRef.current
      ) {
        return;
      }
      setNoResults(false);
      setErrorState({
        locationKey: null,
        message: "Network error while searching for cities. Please try again.",
      });
    } finally {
      if (requestId === searchRequestIdRef.current) {
        setSearching(false);
      }
    }
  }

  const currentVisual = snapshot
    ? resolveAqiVisual({
        usAqi: snapshot.current.usAqi,
        europeanAqi: snapshot.current.europeanAqi,
      })
    : null;

  const hourlySummary = useMemo(
    () => (snapshot ? buildHourlyAqiSummary(snapshot) : null),
    [snapshot],
  );

  const chartMaxScale = useMemo(() => {
    const maxVal = hourlySummary?.maxAqi ?? 100;
    return Math.max(100, Math.ceil(maxVal / 50) * 50);
  }, [hourlySummary]);

  const activeCenterLat =
    snapshot?.latitude ??
    activeLocation?.latitude ??
    DOCUMENTED_FALLBACK_CITY.latitude;
  const activeCenterLon =
    snapshot?.longitude ??
    activeLocation?.longitude ??
    DOCUMENTED_FALLBACK_CITY.longitude;

  return (
    <section
      aria-labelledby="home-dashboard-heading"
      className="mt-10 space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Modelled air-quality overview
          </p>
          <h2
            id="home-dashboard-heading"
            className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl"
          >
            Air quality monitor
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {locationSourceLabel}
          </p>
        </div>
        <ButtonLink href={ROUTES.today} variant="secondary">
          Open full dashboard
        </ButtonLink>
      </div>

      <Card>
        <form
          onSubmit={handleSearch}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <label htmlFor="home-dashboard-city-search" className="sr-only">
            Search city for air-quality summary
          </label>
          <input
            id="home-dashboard-city-search"
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setNoResults(false);
            }}
            placeholder="Search city (e.g., Bengaluru, Delhi, Pune)"
            autoComplete="off"
            className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 disabled:opacity-60 motion-reduce:transition-none"
          >
            {searching ? "Searching…" : "Search city"}
          </button>
        </form>

        {candidates.length > 1 ? (
          <div className="mt-4 rounded-md border border-border bg-background p-3">
            <p className="text-xs font-semibold text-foreground">
              Multiple cities matched ({candidates.length}). Select one:
            </p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {candidates.map((location) => {
                const isSelected = activeLocation?.id === location.id;
                return (
                  <li key={location.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectCity(location)}
                      aria-pressed={isSelected}
                      className="w-full rounded-md border border-border bg-surface px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      <span className="block font-semibold text-foreground">
                        {formatLocationLabel(location)}
                      </span>
                      <span className="block text-muted-foreground">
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

        {noResults && !searching && !errorMessage && candidates.length === 0 ? (
          <div className="mt-4">
            <StatusMessage variant="info" title="No matching cities found">
              Try a broader city name or check spelling.
            </StatusMessage>
          </div>
        ) : null}

        {errorMessage ? (
          <div className="mt-4 space-y-3">
            <StatusMessage variant="error" title="Air quality data unavailable">
              {errorMessage}
            </StatusMessage>
            {activeLocation ? (
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-muted"
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : null}

        {loadingData ? (
          <div className="mt-4">
            <StatusMessage variant="info" title="Loading modelled air quality">
              Fetching validated Open-Meteo data for{" "}
              {activeLocation ? formatLocationLabel(activeLocation) : "city"}…
            </StatusMessage>
          </div>
        ) : null}
      </Card>

      {/* A. AQI SUMMARY */}
      {snapshot && activeLocation && currentVisual ? (
        <div
          aria-label="AQI summary cards"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <Card className="bg-surface/90 backdrop-blur-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Selected city
            </p>
            <p className="mt-2 text-lg font-bold tracking-tight text-foreground">
              {formatLocationLabel(activeLocation)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {snapshot.latitude.toFixed(2)}°, {snapshot.longitude.toFixed(2)}°
              · {snapshot.cacheStatus}
            </p>
          </Card>

          <Card className="bg-surface/90 backdrop-blur-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Current AQI
            </p>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-bold tracking-tight text-foreground">
                {currentVisual.value !== null
                  ? currentVisual.value
                  : "Unavailable"}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white ${currentVisual.markerClass}`}
              >
                {currentVisual.label}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              PM2.5: {formatMetric(snapshot.current.pm25, "µg/m³")} · PM10:{" "}
              {formatMetric(snapshot.current.pm10, "µg/m³")}
            </p>
          </Card>

          <Card className="bg-surface/90 backdrop-blur-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Forecast min / max
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {hourlySummary?.minAqi !== null &&
              hourlySummary?.maxAqi !== null &&
              hourlySummary
                ? `${hourlySummary.minAqi} – ${hourlySummary.maxAqi}`
                : "Unavailable"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Range across {hourlySummary?.availableCount ?? 0} available hourly
              points
            </p>
          </Card>

          <Card className="bg-surface/90 backdrop-blur-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Model timestamp
            </p>
            <p className="mt-2 text-base font-bold tracking-tight text-foreground">
              {formatTimestamp(snapshot.providerTime)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Retrieved: {formatTimestamp(snapshot.fetchedAt)}
            </p>
          </Card>
        </div>
      ) : null}

      {/* B. HOURLY AQI CHART */}
      {snapshot && hourlySummary ? (
        <Card className="bg-surface/90 backdrop-blur-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-foreground">
                Hourly modelled AQI
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Past/current hours appear solid; forecast hours appear slightly
                lighter. Hover or focus a bar for exact values.
              </p>
            </div>
            {hoveredBar ? (
              <div
                role="status"
                className="rounded-md border border-border bg-background px-3 py-1.5 text-xs text-foreground"
              >
                <span className="font-semibold">{hoveredBar.shortLabel}</span>:{" "}
                {hoveredBar.aqi !== null
                  ? `${hoveredBar.aqi} (${hoveredBar.visual.label})`
                  : "Unavailable"}{" "}
                · {hoveredBar.isForecast ? "Forecast" : "Current / past model"}
              </div>
            ) : null}
          </div>

          {hourlySummary.availableCount === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Hourly AQI series is currently unavailable from Open-Meteo for
              this location.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <div className="min-w-[520px]">
                <svg
                  viewBox="0 0 640 160"
                  className="h-44 w-full"
                  role="img"
                  aria-label={`Hourly ${hourlySummary.scale} bar chart from ${hourlySummary.bars[0]?.shortLabel ?? ""} to ${hourlySummary.bars[hourlySummary.bars.length - 1]?.shortLabel ?? ""}, ranging from ${hourlySummary.minAqi ?? "unavailable"} to ${hourlySummary.maxAqi ?? "unavailable"}`}
                >
                  {[0, 0.5, 1].map((ratio) => {
                    const y = 130 - ratio * 110;
                    const tickValue = Math.round(chartMaxScale * ratio);
                    return (
                      <g key={ratio}>
                        <line
                          x1={38}
                          y1={y}
                          x2={632}
                          y2={y}
                          stroke="var(--border)"
                          strokeWidth={1}
                          strokeDasharray="3 3"
                        />
                        <text
                          x={32}
                          y={y + 4}
                          textAnchor="end"
                          fontSize={10}
                          fill="var(--muted-foreground)"
                        >
                          {tickValue}
                        </text>
                      </g>
                    );
                  })}

                  {hourlySummary.bars.map((bar, index) => {
                    const slotWidth =
                      590 / Math.max(1, hourlySummary.bars.length);
                    const barWidth = Math.max(8, slotWidth - 4);
                    const x = 42 + index * slotWidth;
                    const height =
                      bar.aqi !== null
                        ? Math.max(
                            4,
                            Math.min(110, (bar.aqi / chartMaxScale) * 110),
                          )
                        : 0;
                    const y = 130 - height;

                    return (
                      <g key={bar.time}>
                        {bar.aqi !== null ? (
                          <rect
                            x={x}
                            y={y}
                            width={barWidth}
                            height={height}
                            rx={3}
                            fill={bar.visual.barFill}
                            fillOpacity={bar.isForecast ? 0.78 : 1}
                            tabIndex={0}
                            role="graphics-symbol"
                            aria-label={`${bar.shortLabel}, ${hourlySummary.scale} ${bar.aqi}, ${bar.visual.label}, ${bar.isForecast ? "forecast" : "current or past model"}`}
                            onMouseEnter={() => setHoveredBar(bar)}
                            onFocus={() => setHoveredBar(bar)}
                          >
                            <title>
                              {`${bar.shortLabel}: ${bar.aqi} (${bar.visual.label}) — ${bar.isForecast ? "Forecast" : "Current / past"}`}
                            </title>
                          </rect>
                        ) : null}

                        {index % 3 === 0 ? (
                          <text
                            x={x + barWidth / 2}
                            y={148}
                            textAnchor="middle"
                            fontSize={10}
                            fill="var(--muted-foreground)"
                          >
                            {bar.shortLabel}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          )}
        </Card>
      ) : null}

      {/* C. SHORT DATA DISCLAIMER AND LINK TO /today */}
      <blockquote className="flex flex-wrap items-center justify-between gap-4 border-l-4 border-accent bg-surface p-4 text-sm">
        <div className="max-w-3xl">
          <p className="font-medium text-foreground">
            {MODELLED_DATA_DISCLOSURE}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {OPEN_METEO_ATTRIBUTION}.{" "}
            {describeCamsDomainSelection(activeCenterLat, activeCenterLon)}{" "}
            Modelled grid-point estimates do not represent street-level sensors
            or official CPCB readings.
          </p>
        </div>
        <ButtonLink href={ROUTES.today}>
          View full dashboard on /today
        </ButtonLink>
      </blockquote>
    </section>
  );
}
