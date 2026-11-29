import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isTheme, resolveTheme, THEME_STORAGE_KEY } from "./theme";
import { STORAGE_KEYS } from "./storage";

describe("theme resolution", () => {
  it("honours a valid stored preference", () => {
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("falls back to the system preference for missing or invalid values", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
    expect(resolveTheme("sepia", true)).toBe("dark");
    expect(resolveTheme("", false)).toBe("light");
  });

  it("validates theme values", () => {
    expect(isTheme("light")).toBe(true);
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("system")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });

  it("shares the storage key with the application namespace", () => {
    expect(THEME_STORAGE_KEY).toBe(STORAGE_KEYS.theme);
    expect(THEME_STORAGE_KEY).toBe("suddhavayum.theme.v1");
  });

  it("keeps the pre-paint script in sync with the shared storage key", () => {
    const script = readFileSync(
      new URL("../../public/theme-init.js", import.meta.url),
      "utf8",
    );

    expect(script).toContain(`"${THEME_STORAGE_KEY}"`);
    expect(script).toContain('"dark"');
    expect(script).toContain('"light"');
    expect(script).toContain("prefers-color-scheme: dark");
  });
});
