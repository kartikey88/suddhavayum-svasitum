import type { GeocodingLocation } from "@/lib/air-quality-types";
import { isAppOwnedStorageKey, STORAGE_KEYS } from "@/lib/storage";

export const COMMUTE_TYPES = [
  "public_transit",
  "carpool",
  "private_vehicle",
  "walk_cycle",
  "work_from_home",
] as const;

export type CommuteType = (typeof COMMUTE_TYPES)[number];

export const OUTDOOR_ACTIVITIES = [
  "minimal",
  "moderate",
  "active_exercise",
] as const;

export type OutdoorActivity = (typeof OUTDOOR_ACTIVITIES)[number];

export const COOKING_METHODS = [
  "electric_induction",
  "lpg_piped_gas",
  "solid_fuel_biomass",
] as const;

export type CookingMethod = (typeof COOKING_METHODS)[number];

export const VENTILATION_HABITS = [
  "keep_closed",
  "morning_evening",
  "cross_ventilate_all_day",
] as const;

export type VentilationHabit = (typeof VENTILATION_HABITS)[number];

export type HouseholdProfile = {
  version: 1;
  city: GeocodingLocation;
  householdSize: number;
  hasChildren: boolean;
  hasElderly: boolean;
  commuteType: CommuteType;
  outdoorActivity: OutdoorActivity;
  cookingMethod: CookingMethod;
  ventilationHabit: VentilationHabit;
  updatedAt: string;
};

export const COMMUTE_LABELS: Record<CommuteType, string> = {
  public_transit: "Public transit (bus, metro, train)",
  carpool: "Carpooling",
  private_vehicle: "Private car or motorbike",
  walk_cycle: "Walking or cycling",
  work_from_home: "Mostly from home",
};

export const OUTDOOR_ACTIVITY_LABELS: Record<OutdoorActivity, string> = {
  minimal: "Mostly indoors",
  moderate: "Short walks or errands",
  active_exercise: "Regular outdoor exercise or sports",
};

export const COOKING_METHOD_LABELS: Record<CookingMethod, string> = {
  electric_induction: "Electric or induction",
  lpg_piped_gas: "LPG cylinder or piped gas",
  solid_fuel_biomass: "Solid fuel, wood, or biomass",
};

export const VENTILATION_LABELS: Record<VentilationHabit, string> = {
  keep_closed: "Windows mostly closed",
  morning_evening: "Open windows briefly morning or evening",
  cross_ventilate_all_day: "Keep windows open most of the day",
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isValidGeocodingLocation(
  value: unknown,
): value is GeocodingLocation {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    isFiniteNumber(candidate.id) &&
    typeof candidate.name === "string" &&
    candidate.name.trim().length > 0 &&
    isFiniteNumber(candidate.latitude) &&
    candidate.latitude >= -90 &&
    candidate.latitude <= 90 &&
    isFiniteNumber(candidate.longitude) &&
    candidate.longitude >= -180 &&
    candidate.longitude <= 180
  );
}

export function subscribeToProfileStorage(
  onStoreChange: () => void,
): () => void {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

export function getClientProfileRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.profile);
  } catch {
    return null;
  }
}

export function getServerProfileRaw(): undefined {
  return undefined;
}

export function parseStoredHouseholdProfile(
  raw: string | null,
): HouseholdProfile | null {
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const data = parsed as Record<string, unknown>;

    if (data.version !== 1) return null;
    if (!isValidGeocodingLocation(data.city)) return null;
    if (
      !isFiniteNumber(data.householdSize) ||
      !Number.isInteger(data.householdSize) ||
      data.householdSize < 1 ||
      data.householdSize > 20
    ) {
      return null;
    }
    if (typeof data.hasChildren !== "boolean") return null;
    if (typeof data.hasElderly !== "boolean") return null;
    if (
      typeof data.commuteType !== "string" ||
      !(COMMUTE_TYPES as readonly string[]).includes(data.commuteType)
    ) {
      return null;
    }
    if (
      typeof data.outdoorActivity !== "string" ||
      !(OUTDOOR_ACTIVITIES as readonly string[]).includes(data.outdoorActivity)
    ) {
      return null;
    }
    if (
      typeof data.cookingMethod !== "string" ||
      !(COOKING_METHODS as readonly string[]).includes(data.cookingMethod)
    ) {
      return null;
    }
    if (
      typeof data.ventilationHabit !== "string" ||
      !(VENTILATION_HABITS as readonly string[]).includes(data.ventilationHabit)
    ) {
      return null;
    }

    return {
      version: 1,
      city: {
        id: data.city.id,
        name: data.city.name,
        latitude: data.city.latitude,
        longitude: data.city.longitude,
        ...(typeof data.city.country === "string"
          ? { country: data.city.country }
          : {}),
        ...(typeof data.city.admin1 === "string"
          ? { admin1: data.city.admin1 }
          : {}),
        ...(typeof data.city.timezone === "string"
          ? { timezone: data.city.timezone }
          : {}),
      },
      householdSize: data.householdSize,
      hasChildren: data.hasChildren,
      hasElderly: data.hasElderly,
      commuteType: data.commuteType as CommuteType,
      outdoorActivity: data.outdoorActivity as OutdoorActivity,
      cookingMethod: data.cookingMethod as CookingMethod,
      ventilationHabit: data.ventilationHabit as VentilationHabit,
      updatedAt:
        typeof data.updatedAt === "string"
          ? data.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function loadHouseholdProfile(): HouseholdProfile | null {
  if (typeof window === "undefined") return null;
  try {
    return parseStoredHouseholdProfile(
      window.localStorage.getItem(STORAGE_KEYS.profile),
    );
  } catch {
    return null;
  }
}

export function saveHouseholdProfile(profile: HouseholdProfile): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function deleteAllAppOwnedData(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && isAppOwnedStorageKey(key)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors when browser storage is blocked.
  }
}
