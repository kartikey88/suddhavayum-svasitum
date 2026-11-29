import { expect, test } from "@playwright/test";
import { waitForHydration } from "./runtime";

test("theme toggle updates the document, persists, and restores", async ({
  page,
}) => {
  await page.goto("/");
  await waitForHydration(page);

  const html = page.locator("html");
  const toggle = page.getByRole("button", { name: "Dark theme" });

  await expect(toggle).toBeVisible();

  const initiallyDark = await html.evaluate((element) =>
    element.classList.contains("dark"),
  );

  await toggle.click();

  const expectedDark = !initiallyDark;
  await expect
    .poll(() => html.evaluate((element) => element.classList.contains("dark")))
    .toBe(expectedDark);
  await expect(toggle).toHaveAttribute("aria-pressed", String(expectedDark));

  const stored = await page.evaluate(() =>
    window.localStorage.getItem("suddhavayum.theme.v1"),
  );
  expect(stored).toBe(expectedDark ? "dark" : "light");

  await page.reload();
  await waitForHydration(page);

  expect(
    await html.evaluate((element) => element.classList.contains("dark")),
  ).toBe(expectedDark);
  await expect(toggle).toHaveAttribute("aria-pressed", String(expectedDark));
});
