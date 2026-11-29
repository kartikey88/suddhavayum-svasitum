import { STORAGE_KEYS } from "@/lib/storage";

export const THEME_STORAGE_KEY = STORAGE_KEYS.theme;

export type Theme = "light" | "dark";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

/**
 * Resolve the theme from an untrusted stored value and the system preference.
 * Invalid or outdated values fall back to the system preference.
 */
export function resolveTheme(
  stored: string | null,
  systemPrefersDark: boolean,
): Theme {
  if (isTheme(stored)) {
    return stored;
  }

  return systemPrefersDark ? "dark" : "light";
}
