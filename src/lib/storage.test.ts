import { describe, expect, it } from "vitest";
import {
  isAppOwnedStorageKey,
  STORAGE_KEYS,
  STORAGE_NAMESPACE,
} from "./storage";

describe("storage keys", () => {
  it("uses a single application namespace", () => {
    expect(STORAGE_NAMESPACE).toBe("suddhavayum");
    for (const key of Object.values(STORAGE_KEYS)) {
      expect(key.startsWith(`${STORAGE_NAMESPACE}.`)).toBe(true);
    }
  });

  it("keeps every application-owned key unique", () => {
    const keys = Object.values(STORAGE_KEYS);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("recognises only application-owned keys", () => {
    for (const key of Object.values(STORAGE_KEYS)) {
      expect(isAppOwnedStorageKey(key)).toBe(true);
    }

    expect(isAppOwnedStorageKey("suddhavayum")).toBe(false);
    expect(isAppOwnedStorageKey("suddhavayumx.theme.v1")).toBe(false);
    expect(isAppOwnedStorageKey("Suddhavayum.theme.v1")).toBe(false);
    expect(isAppOwnedStorageKey("theme")).toBe(false);
    expect(isAppOwnedStorageKey("")).toBe(false);
  });
});
