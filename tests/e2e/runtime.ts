import { expect, type Page } from "@playwright/test";

export type CspViolation = {
  directive: string;
  blockedURI: string;
};

export type RuntimeMonitor = {
  consoleErrors: string[];
  pageErrors: string[];
};

export const ROUTES = ["/", "/setup", "/today", "/impact", "/about"] as const;

export function monitorRuntime(page: Page): RuntimeMonitor {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  return { consoleErrors, pageErrors };
}

export async function installCspMonitor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__cspViolations?.push({
        directive: event.violatedDirective,
        blockedURI: event.blockedURI,
      });
    });
  });
}

export async function readCspViolations(page: Page): Promise<CspViolation[]> {
  return page.evaluate(() => window.__cspViolations ?? []);
}

export async function waitForHydration(page: Page): Promise<void> {
  await page.locator("html[data-theme-ready='true']").waitFor();
}

export async function expectNoRuntimeErrors(
  page: Page,
  runtime: RuntimeMonitor,
): Promise<void> {
  expect(runtime.consoleErrors).toEqual([]);
  expect(runtime.pageErrors).toEqual([]);
  expect(await readCspViolations(page)).toEqual([]);
}
