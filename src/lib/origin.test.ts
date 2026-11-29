import { describe, expect, it } from "vitest";
import { isAllowedSameOriginRequest } from "./origin";

describe("isAllowedSameOriginRequest", () => {
  it("allows matching same-origin requests in production", () => {
    const req = new Request("https://example.com/api/daily-plan", {
      method: "POST",
      headers: {
        host: "example.com",
        origin: "https://example.com",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(
      isAllowedSameOriginRequest(req, { nodeEnv: "production" }).allowed,
    ).toBe(true);
  });

  it("allows matching Vercel x-forwarded-host and x-forwarded-proto", () => {
    const req = new Request("http://127.0.0.1:3000/api/daily-plan", {
      method: "POST",
      headers: {
        "x-forwarded-host": "suddhavayum.vercel.app",
        "x-forwarded-proto": "https",
        origin: "https://suddhavayum.vercel.app",
      },
    });
    expect(
      isAllowedSameOriginRequest(req, {
        nodeEnv: "production",
        trustProxy: true,
      }).allowed,
    ).toBe(true);
  });

  it("rejects mismatched or malformed Origin headers", () => {
    const crossOrigin = new Request("https://example.com/api/daily-plan", {
      method: "POST",
      headers: {
        host: "example.com",
        origin: "https://evil.example",
      },
    });
    expect(
      isAllowedSameOriginRequest(crossOrigin, { nodeEnv: "production" }),
    ).toEqual({ allowed: false, reason: "origin_mismatch" });

    const malformed = new Request("https://example.com/api/daily-plan", {
      method: "POST",
      headers: {
        host: "example.com",
        origin: "not-a-url",
      },
    });
    expect(
      isAllowedSameOriginRequest(malformed, { nodeEnv: "production" }),
    ).toEqual({ allowed: false, reason: "invalid_origin" });
  });

  it("rejects missing Origin in production and cross-site Sec-Fetch-Site in any env", () => {
    const missingInProd = new Request("https://example.com/api/daily-plan", {
      method: "POST",
      headers: { host: "example.com" },
    });
    expect(
      isAllowedSameOriginRequest(missingInProd, { nodeEnv: "production" }),
    ).toEqual({ allowed: false, reason: "missing_origin" });

    const crossSiteFetchMeta = new Request(
      "http://localhost:3000/api/daily-plan",
      {
        method: "POST",
        headers: {
          host: "localhost:3000",
          "sec-fetch-site": "cross-site",
        },
      },
    );
    expect(
      isAllowedSameOriginRequest(crossSiteFetchMeta, {
        nodeEnv: "development",
      }),
    ).toEqual({ allowed: false, reason: "cross_site_fetch_metadata" });
  });

  it("allows missing Origin in development when not cross-site", () => {
    const devReq = new Request("http://localhost:3000/api/daily-plan", {
      method: "POST",
      headers: { host: "localhost:3000" },
    });
    expect(
      isAllowedSameOriginRequest(devReq, { nodeEnv: "development" }),
    ).toEqual({ allowed: true, reason: "dev_missing_origin_allowed" });
  });

  it("enforces ALLOWED_ORIGIN strictly without falling back to Host or X-Forwarded-Host", () => {
    const matching = new Request("https://internal.local/api/daily-plan", {
      method: "POST",
      headers: {
        host: "internal.local",
        origin: "https://app.example.com",
      },
    });
    expect(
      isAllowedSameOriginRequest(matching, {
        nodeEnv: "production",
        allowedOrigin: "https://app.example.com",
      }),
    ).toEqual({ allowed: true, reason: "matches_configured_origin" });

    const spoofedHost = new Request("https://evil.example/api/daily-plan", {
      method: "POST",
      headers: {
        host: "evil.example",
        "x-forwarded-host": "evil.example",
        "x-forwarded-proto": "https",
        origin: "https://evil.example",
      },
    });
    expect(
      isAllowedSameOriginRequest(spoofedHost, {
        nodeEnv: "production",
        trustProxy: true,
        allowedOrigin: "https://app.example.com",
      }),
    ).toEqual({ allowed: false, reason: "origin_mismatch" });
  });

  it("rejects Sec-Fetch-Site: same-site", () => {
    const sameSite = new Request("https://example.com/api/daily-plan", {
      method: "POST",
      headers: {
        host: "example.com",
        origin: "https://example.com",
        "sec-fetch-site": "same-site",
      },
    });
    expect(
      isAllowedSameOriginRequest(sameSite, { nodeEnv: "production" }),
    ).toEqual({ allowed: false, reason: "cross_site_fetch_metadata" });
  });
});
