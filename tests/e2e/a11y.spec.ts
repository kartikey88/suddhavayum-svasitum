import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { ROUTES, waitForHydration } from "./runtime";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const route of ROUTES) {
  test(`axe ${route} in the light theme`, async ({ page }) => {
    await page.goto(route);
    await waitForHydration(page);

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test(`axe ${route} in the dark theme`, async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("suddhavayum.theme.v1", "dark");
    });
    await page.goto(route);
    await waitForHydration(page);

    await expect(page.locator("html")).toHaveClass(/dark/);

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
  });
}
