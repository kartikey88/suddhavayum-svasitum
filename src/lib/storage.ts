/**
 * All browser-storage keys owned by this application share one namespace.
 * "Delete my data" must remove every key that passes
 * `isAppOwnedStorageKey`.
 */
export const STORAGE_NAMESPACE = "suddhavayum";

export const STORAGE_KEYS = {
  theme: `${STORAGE_NAMESPACE}.theme.v1`,
  profile: `${STORAGE_NAMESPACE}.profile.v1`,
  impact: `${STORAGE_NAMESPACE}.impact.v1`,
  homeCity: `${STORAGE_NAMESPACE}.homeCity.v1`,
} as const;

export function isAppOwnedStorageKey(key: string): boolean {
  return key.startsWith(`${STORAGE_NAMESPACE}.`);
}
