"use client";

import {
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Card } from "@/components/card";
import { StatusMessage } from "@/components/status-message";
import {
  formatLocationLabel,
  type GeocodingLocation,
} from "@/lib/air-quality-types";
import {
  COMMUTE_LABELS,
  COMMUTE_TYPES,
  COOKING_METHODS,
  COOKING_METHOD_LABELS,
  deleteAllAppOwnedData,
  OUTDOOR_ACTIVITIES,
  OUTDOOR_ACTIVITY_LABELS,
  parseStoredHouseholdProfile,
  saveHouseholdProfile,
  VENTILATION_HABITS,
  VENTILATION_LABELS,
  type CommuteType,
  type CookingMethod,
  type HouseholdProfile,
  type OutdoorActivity,
  type VentilationHabit,
} from "@/lib/household-profile";
import { STORAGE_KEYS } from "@/lib/storage";

type GeocodeApiResponse = {
  locations?: GeocodingLocation[];
  error?: string;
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

function getPreferredCountryHint(): string | undefined {
  if (typeof navigator === "undefined" || !navigator.language) {
    return undefined;
  }
  const match = navigator.language.match(/[-_]([A-Za-z]{2})$/);
  return match?.[1]?.toUpperCase();
}

function formatRegionAndCountry(location: GeocodingLocation): string {
  return [location.admin1, location.country].filter(Boolean).join(", ");
}

export function HouseholdSetupForm() {
  const rawProfile = useSyncExternalStore<string | null | undefined>(
    subscribeToStorage,
    getClientProfileRaw,
    getServerProfileRaw,
  );
  const initialProfile = useMemo(
    () =>
      rawProfile === undefined ? null : parseStoredHouseholdProfile(rawProfile),
    [rawProfile],
  );

  if (rawProfile === undefined) {
    return null;
  }

  return (
    <HouseholdSetupFormFields
      key={initialProfile?.updatedAt ?? "empty"}
      initialProfile={initialProfile}
    />
  );
}

function HouseholdSetupFormFields({
  initialProfile,
}: {
  initialProfile: HouseholdProfile | null;
}) {
  const [hasSavedProfile, setHasSavedProfile] = useState(
    initialProfile !== null,
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [cityQuery, setCityQuery] = useState(
    initialProfile ? formatLocationLabel(initialProfile.city) : "",
  );
  const [cityResults, setCityResults] = useState<GeocodingLocation[]>([]);
  const [selectedCity, setSelectedCity] = useState<GeocodingLocation | null>(
    initialProfile?.city ?? null,
  );
  const [searchingCity, setSearchingCity] = useState(false);
  const [citySearched, setCitySearched] = useState(false);

  const searchRequestIdRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);

  const [householdSize, setHouseholdSize] = useState(
    initialProfile ? String(initialProfile.householdSize) : "2",
  );
  const [hasChildren, setHasChildren] = useState(
    initialProfile?.hasChildren ?? false,
  );
  const [hasElderly, setHasElderly] = useState(
    initialProfile?.hasElderly ?? false,
  );
  const [commuteType, setCommuteType] = useState<CommuteType>(
    initialProfile?.commuteType ?? "public_transit",
  );
  const [outdoorActivity, setOutdoorActivity] = useState<OutdoorActivity>(
    initialProfile?.outdoorActivity ?? "moderate",
  );
  const [cookingMethod, setCookingMethod] = useState<CookingMethod>(
    initialProfile?.cookingMethod ?? "lpg_piped_gas",
  );
  const [ventilationHabit, setVentilationHabit] = useState<VentilationHabit>(
    initialProfile?.ventilationHabit ?? "morning_evening",
  );

  const [status, setStatus] = useState<{
    variant: "info" | "success" | "error";
    title: string;
    message: string;
  } | null>(
    initialProfile
      ? {
          variant: "info",
          title: "Saved household profile loaded",
          message:
            "Your household profile is stored in this browser. Delete your data below if you want to start over.",
        }
      : null,
  );

  function handleSelectCity(location: GeocodingLocation) {
    searchRequestIdRef.current += 1;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;

    setSelectedCity(location);
    setCityQuery(formatLocationLabel(location));
    setCityResults([]);
    setCitySearched(false);
    setSearchingCity(false);
    setStatus(null);
  }

  async function handleCitySearch() {
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setCityResults([]);
      setCitySearched(false);
      setStatus({
        variant: "error",
        title: "City name required",
        message: "Enter at least 2 characters to search for a city.",
      });
      return;
    }

    const requestId = searchRequestIdRef.current + 1;
    searchRequestIdRef.current = requestId;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearchingCity(true);
    setCitySearched(false);
    setCityResults([]);
    setStatus(null);

    try {
      const params = new URLSearchParams({ q: trimmed });
      const countryHint = getPreferredCountryHint();
      if (countryHint) {
        params.set("country", countryHint);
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
        setCitySearched(false);
        setStatus({
          variant: "error",
          title: "City lookup failed",
          message: data.error ?? "Unable to look up that city right now.",
        });
        return;
      }

      const results = data.locations ?? [];
      setCityResults(results);
      setCitySearched(true);

      if (results.length === 1 && results[0]) {
        handleSelectCity(results[0]);
      } else if (results.length === 0) {
        setStatus({
          variant: "info",
          title: "No matching cities found",
          message: "Try a broader city name or include the country.",
        });
      }
    } catch {
      if (
        controller.signal.aborted ||
        requestId !== searchRequestIdRef.current
      ) {
        return;
      }
      setCitySearched(false);
      setStatus({
        variant: "error",
        title: "Network error",
        message: "Unable to search for cities. Please try again.",
      });
    } finally {
      if (requestId === searchRequestIdRef.current) {
        setSearchingCity(false);
      }
    }
  }

  function handleCityInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void handleCitySearch();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (hasSavedProfile) {
      return;
    }

    if (!selectedCity) {
      setStatus({
        variant: "error",
        title: "Select a city",
        message: "Search for and select your city before saving your profile.",
      });
      return;
    }

    const parsedSize = Number(householdSize);
    if (!Number.isInteger(parsedSize) || parsedSize < 1 || parsedSize > 20) {
      setStatus({
        variant: "error",
        title: "Invalid household size",
        message: "Enter a whole number between 1 and 20.",
      });
      return;
    }

    const profile: HouseholdProfile = {
      version: 1,
      city: selectedCity,
      householdSize: parsedSize,
      hasChildren,
      hasElderly,
      commuteType,
      outdoorActivity,
      cookingMethod,
      ventilationHabit,
      updatedAt: new Date().toISOString(),
    };

    const saved = saveHouseholdProfile(profile);
    if (!saved) {
      setStatus({
        variant: "error",
        title: "Could not save profile",
        message:
          "Browser localStorage is unavailable. Check browser privacy settings.",
      });
      return;
    }

    setHasSavedProfile(true);
    setConfirmingDelete(false);
    setStatus({
      variant: "success",
      title: "Household profile saved",
      message:
        "Stored locally in this browser. Open Today from the navigation bar to view air quality and your personalized daily plan.",
    });
  }

  function handleConfirmDeleteData() {
    searchRequestIdRef.current += 1;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;

    deleteAllAppOwnedData();
    setHasSavedProfile(false);
    setConfirmingDelete(false);
    setCityQuery("");
    setCityResults([]);
    setSelectedCity(null);
    setCitySearched(false);
    setSearchingCity(false);
    setHouseholdSize("2");
    setHasChildren(false);
    setHasElderly(false);
    setCommuteType("public_transit");
    setOutdoorActivity("moderate");
    setCookingMethod("lpg_piped_gas");
    setVentilationHabit("morning_evening");
    setStatus({
      variant: "info",
      title: "Application data deleted",
      message:
        "All saved household profile and preference data in this browser has been removed.",
    });
  }

  return (
    <div className="space-y-6">
      {status ? (
        <StatusMessage variant={status.variant} title={status.title}>
          {status.message}
        </StatusMessage>
      ) : null}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-3">
            <div>
              <label
                htmlFor="setup-city-search"
                className="block text-sm font-semibold text-foreground"
              >
                City
              </label>
              <p className="mt-1 text-xs text-muted-foreground">
                Search via Open-Meteo Geocoding and select your city.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="setup-city-search"
                type="text"
                value={cityQuery}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setCityQuery(nextValue);
                  setCityResults([]);
                  setCitySearched(false);
                  if (status?.title === "No matching cities found") {
                    setStatus(null);
                  }
                }}
                onKeyDown={handleCityInputKeyDown}
                placeholder="e.g., Bengaluru, Delhi, Pune"
                autoComplete="off"
                className="min-w-0 flex-1 rounded-md border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => void handleCitySearch()}
                disabled={searchingCity}
                className="inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-surface-muted px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface disabled:opacity-60"
              >
                {searchingCity ? "Searching…" : "Find city"}
              </button>
            </div>

            {selectedCity ? (
              <div className="rounded-md border border-accent/30 bg-accent/10 px-3.5 py-2.5">
                <p className="text-xs font-semibold text-accent">
                  Selected city: {formatLocationLabel(selectedCity)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Coordinates: {selectedCity.latitude.toFixed(2)}°,{" "}
                  {selectedCity.longitude.toFixed(2)}°
                  {selectedCity.timezone ? ` · ${selectedCity.timezone}` : ""}
                </p>
              </div>
            ) : null}

            {cityResults.length > 1 ? (
              <div className="rounded-md border border-border bg-background p-3">
                <p className="text-xs font-semibold text-foreground">
                  Top matching cities ({cityResults.length}). Choose one:
                </p>
                <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {cityResults.map((location) => {
                    const isSelected = selectedCity?.id === location.id;
                    const regionAndCountry = formatRegionAndCountry(location);
                    return (
                      <li key={location.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectCity(location)}
                          aria-pressed={isSelected}
                          className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors ${
                            isSelected
                              ? "border-accent bg-accent/10"
                              : "border-border bg-surface hover:bg-surface-muted"
                          }`}
                        >
                          <span className="block text-sm font-semibold text-foreground">
                            {location.name}
                          </span>
                          {regionAndCountry ? (
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {regionAndCountry}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {citySearched && !searchingCity && cityResults.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No matching cities found for &ldquo;{cityQuery.trim()}&rdquo;.
              </p>
            ) : null}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="household-size"
                className="block text-sm font-semibold text-foreground"
              >
                Household size
              </label>
              <input
                id="household-size"
                type="number"
                min={1}
                max={20}
                value={householdSize}
                onChange={(event) => setHouseholdSize(event.target.value)}
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div>
              <label
                htmlFor="commute-type"
                className="block text-sm font-semibold text-foreground"
              >
                Primary commute
              </label>
              <select
                id="commute-type"
                value={commuteType}
                onChange={(event) =>
                  setCommuteType(event.target.value as CommuteType)
                }
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {COMMUTE_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {COMMUTE_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="outdoor-activity"
                className="block text-sm font-semibold text-foreground"
              >
                Outdoor activity habit
              </label>
              <select
                id="outdoor-activity"
                value={outdoorActivity}
                onChange={(event) =>
                  setOutdoorActivity(event.target.value as OutdoorActivity)
                }
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {OUTDOOR_ACTIVITIES.map((value) => (
                  <option key={value} value={value}>
                    {OUTDOOR_ACTIVITY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cooking-method"
                className="block text-sm font-semibold text-foreground"
              >
                Cooking method
              </label>
              <select
                id="cooking-method"
                value={cookingMethod}
                onChange={(event) =>
                  setCookingMethod(event.target.value as CookingMethod)
                }
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {COOKING_METHODS.map((value) => (
                  <option key={value} value={value}>
                    {COOKING_METHOD_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ventilation-habit"
                className="block text-sm font-semibold text-foreground"
              >
                Ventilation habit
              </label>
              <select
                id="ventilation-habit"
                value={ventilationHabit}
                onChange={(event) =>
                  setVentilationHabit(event.target.value as VentilationHabit)
                }
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {VENTILATION_HABITS.map((value) => (
                  <option key={value} value={value}>
                    {VENTILATION_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="space-y-2 border-t border-border pt-4">
            <legend className="text-sm font-semibold text-foreground">
              Household composition
            </legend>
            <label className="flex items-center gap-2.5 text-sm text-foreground">
              <input
                type="checkbox"
                checked={hasChildren}
                onChange={(event) => setHasChildren(event.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <span>Children present in household</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-foreground">
              <input
                type="checkbox"
                checked={hasElderly}
                onChange={(event) => setHasElderly(event.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <span>Elderly members present in household</span>
            </label>
          </fieldset>

          <div className="border-t border-border pt-4">
            {!hasSavedProfile ? (
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95"
              >
                Save household profile
              </button>
            ) : confirmingDelete ? (
              <div
                role="alertdialog"
                aria-labelledby="confirm-delete-heading"
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 p-3"
              >
                <p
                  id="confirm-delete-heading"
                  className="text-xs font-medium text-foreground"
                >
                  Delete all saved household profile and impact data from this
                  browser?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmDeleteData}
                    className="inline-flex items-center justify-center rounded-md bg-danger px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:opacity-95"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="inline-flex items-center justify-center rounded-md border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-muted"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center justify-center rounded-md border border-danger/40 bg-background px-4 py-2 text-sm font-semibold text-danger hover:bg-danger/10"
              >
                Delete my data
              </button>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
