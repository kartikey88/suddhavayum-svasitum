import { afterEach, describe, expect, it } from "vitest";
import {
  deleteAllAppOwnedData,
  parseStoredHouseholdProfile,
} from "./household-profile";
import { STORAGE_KEYS } from "./storage";

const VALID_PROFILE = {
  version: 1,
  city: {
    id: 1277333,
    name: "Bengaluru",
    latitude: 12.9719,
    longitude: 77.5937,
    country: "India",
    admin1: "Karnataka",
  },
  householdSize: 4,
  hasChildren: true,
  hasElderly: false,
  commuteType: "public_transit",
  outdoorActivity: "moderate",
  cookingMethod: "lpg_piped_gas",
  ventilationHabit: "morning_evening",
  updatedAt: "2026-11-27T12:00:00.000Z",
};

describe("parseStoredHouseholdProfile", () => {
  it("parses a valid v1 profile", () => {
    const parsed = parseStoredHouseholdProfile(JSON.stringify(VALID_PROFILE));
    expect(parsed).not.toBeNull();
    expect(parsed?.city.name).toBe("Bengaluru");
    expect(parsed?.householdSize).toBe(4);
  });

  it("recovers gracefully from null, corrupt JSON, or wrong version", () => {
    expect(parseStoredHouseholdProfile(null)).toBeNull();
    expect(parseStoredHouseholdProfile("{not-json")).toBeNull();
    expect(
      parseStoredHouseholdProfile(
        JSON.stringify({ ...VALID_PROFILE, version: 2 }),
      ),
    ).toBeNull();
  });

  it("rejects invalid household sizes, enums, or coordinates", () => {
    expect(
      parseStoredHouseholdProfile(
        JSON.stringify({ ...VALID_PROFILE, householdSize: 0 }),
      ),
    ).toBeNull();
    expect(
      parseStoredHouseholdProfile(
        JSON.stringify({ ...VALID_PROFILE, householdSize: 21 }),
      ),
    ).toBeNull();
    expect(
      parseStoredHouseholdProfile(
        JSON.stringify({ ...VALID_PROFILE, commuteType: "jetpack" }),
      ),
    ).toBeNull();
    expect(
      parseStoredHouseholdProfile(
        JSON.stringify({
          ...VALID_PROFILE,
          city: { ...VALID_PROFILE.city, latitude: 99 },
        }),
      ),
    ).toBeNull();
  });
});

describe("deleteAllAppOwnedData", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it("deletes only application-owned keys and preserves unrelated keys", () => {
    const store = new Map<string, string>([
      [STORAGE_KEYS.profile, "{}"],
      [STORAGE_KEYS.impact, "{}"],
      [STORAGE_KEYS.theme, "dark"],
      ["suddhavayum.future.v2", "keep-within-namespace-deleted"],
      ["unrelated.app.key", "keep-me"],
      ["suddhavayum", "keep-exact-prefix-without-dot"],
      ["Suddhavayum.profile.v1", "keep-case-sensitive"],
    ]);

    const mockLocalStorage = {
      get length() {
        return store.size;
      },
      key(index: number) {
        return Array.from(store.keys())[index] ?? null;
      },
      removeItem(key: string) {
        store.delete(key);
      },
    };

    (globalThis as { window?: unknown }).window = {
      localStorage: mockLocalStorage,
    };

    deleteAllAppOwnedData();

    expect(store.has(STORAGE_KEYS.profile)).toBe(false);
    expect(store.has(STORAGE_KEYS.impact)).toBe(false);
    expect(store.has(STORAGE_KEYS.theme)).toBe(false);
    expect(store.has("suddhavayum.future.v2")).toBe(false);

    expect(store.get("unrelated.app.key")).toBe("keep-me");
    expect(store.get("suddhavayum")).toBe("keep-exact-prefix-without-dot");
    expect(store.get("Suddhavayum.profile.v1")).toBe("keep-case-sensitive");
  });

  it("handles missing window or throwing localStorage without throwing", () => {
    delete (globalThis as { window?: unknown }).window;
    expect(() => deleteAllAppOwnedData()).not.toThrow();

    (globalThis as { window?: unknown }).window = {
      get localStorage() {
        throw new Error("SecurityError");
      },
    };
    expect(() => deleteAllAppOwnedData()).not.toThrow();
  });
});
