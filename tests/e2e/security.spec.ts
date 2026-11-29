import { expect, test } from "@playwright/test";
import { installCspMonitor, waitForHydration } from "./runtime";

function requireHeader(headers: Record<string, string>, name: string): string {
  const value = headers[name];
  expect(value, `expected the ${name} response header`).toBeDefined();
  if (!value) {
    throw new Error(`Missing ${name} response header`);
  }
  return value;
}

function nonceFromCsp(csp: string): string {
  const match = csp.match(/'nonce-([^']+)'/);
  expect(match, "expected a nonce in the CSP header").not.toBeNull();
  if (!match?.[1]) {
    throw new Error("Missing nonce in CSP header");
  }
  return match[1];
}

test("production security headers and nonce CSP are present", async ({
  request,
  page,
}) => {
  const response = await request.get("/");
  const headers = response.headers();

  expect(response.status()).toBe(200);

  const csp = requireHeader(headers, "content-security-policy");
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toContain("'unsafe-inline'");
  expect(csp).not.toContain("'unsafe-eval'");
  expect(nonceFromCsp(csp)).toMatch(/^[A-Za-z0-9+/=]+$/);

  expect(requireHeader(headers, "cache-control")).toContain("no-store");
  expect(requireHeader(headers, "x-content-type-options")).toBe("nosniff");
  expect(requireHeader(headers, "x-frame-options")).toBe("DENY");
  expect(requireHeader(headers, "referrer-policy")).toBe(
    "strict-origin-when-cross-origin",
  );
  expect(requireHeader(headers, "permissions-policy")).toContain(
    "geolocation=()",
  );
  expect(requireHeader(headers, "cross-origin-opener-policy")).toBe(
    "same-origin",
  );
  expect(requireHeader(headers, "cross-origin-resource-policy")).toBe(
    "same-origin",
  );
  expect(requireHeader(headers, "strict-transport-security")).toContain(
    "max-age=",
  );
  expect(headers["x-powered-by"]).toBeUndefined();

  await installCspMonitor(page);
  const pageResponse = await page.goto("/");
  expect(pageResponse?.status()).toBe(200);
  const pageCsp = requireHeader(
    pageResponse?.headers() ?? {},
    "content-security-policy",
  );
  await waitForHydration(page);

  const scriptNonces = await page
    .locator("script")
    .evaluateAll((scripts) =>
      scripts.map(
        (script) =>
          (script as HTMLScriptElement).nonce || script.getAttribute("nonce"),
      ),
    );

  expect(scriptNonces.length).toBeGreaterThan(0);
  expect(scriptNonces.every((nonce) => nonce === nonceFromCsp(pageCsp))).toBe(
    true,
  );
});

test("each document response receives a fresh nonce", async ({ request }) => {
  const first = await request.get("/");
  const second = await request.get("/");

  const firstCsp = requireHeader(first.headers(), "content-security-policy");
  const secondCsp = requireHeader(second.headers(), "content-security-policy");

  expect(nonceFromCsp(firstCsp)).not.toBe(nonceFromCsp(secondCsp));
});

test("the 404 document also receives the CSP and nonce", async ({
  request,
  page,
}) => {
  const response = await request.get("/missing-document");

  expect(response.status()).toBe(404);
  const csp = requireHeader(response.headers(), "content-security-policy");
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).not.toContain("'unsafe-inline'");

  await installCspMonitor(page);
  await page.goto("/missing-document");
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();

  const violations = await page.evaluate(() => window.__cspViolations ?? []);
  expect(violations).toEqual([]);
});

test("POST /api/daily-plan rejects cross-origin requests and invalid content-type", async ({
  request,
}) => {
  const crossOrigin = await request.post("/api/daily-plan", {
    headers: {
      origin: "https://evil.example",
      "content-type": "application/json",
    },
    data: { profile: {} },
  });
  expect(crossOrigin.status()).toBe(403);

  const missingOrigin = await request.post("/api/daily-plan", {
    headers: {
      "content-type": "application/json",
    },
    data: { profile: {} },
  });
  expect(missingOrigin.status()).toBe(403);

  const wrongContentType = await request.post("/api/daily-plan", {
    headers: {
      origin: "http://127.0.0.1:3107",
      "content-type": "text/plain",
    },
    data: "{}",
  });
  expect(wrongContentType.status()).toBe(415);
});
