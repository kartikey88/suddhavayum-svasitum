import { describe, expect, it } from "vitest";
import { NAV_ITEMS, ROUTES, SITE_NAME, SITE_SLUG } from "./site";

describe("site configuration", () => {
  it("uses the exact display name", () => {
    expect(SITE_NAME).toBe("śuddhavāyuṁ śvasitum");
    expect(SITE_SLUG).toBe("suddhavayum-svasitum");
  });

  it("defines every required route exactly once", () => {
    const requiredRoutes = Object.values(ROUTES);
    const navRoutes = NAV_ITEMS.map((item) => item.href);

    expect(new Set(navRoutes).size).toBe(navRoutes.length);
    expect(navRoutes).toEqual(requiredRoutes);
    expect(navRoutes).toEqual(["/", "/setup", "/today", "/impact", "/about"]);
  });

  it("has non-empty labels and internal hrefs", () => {
    for (const item of NAV_ITEMS) {
      expect(item.label.trim().length).toBeGreaterThan(0);
      expect(item.href.startsWith("/")).toBe(true);
    }
  });
});
