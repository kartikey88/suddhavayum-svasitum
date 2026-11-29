import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy } from "./csp";

const NONCE = "test-nonce-abc123+/=";

function productionPolicy(isHttps = true): string {
  return buildContentSecurityPolicy({
    nonce: NONCE,
    isDev: false,
    isHttps,
  });
}

describe("buildContentSecurityPolicy", () => {
  it("uses a per-request nonce and strict-dynamic for production scripts", () => {
    const policy = productionPolicy();

    expect(policy).toContain(
      `script-src 'self' 'nonce-${NONCE}' 'strict-dynamic'`,
    );
    expect(policy).not.toContain("'unsafe-inline'");
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it("requires a nonce for production styles", () => {
    expect(productionPolicy()).toContain(`style-src 'self' 'nonce-${NONCE}'`);
  });

  it("locks down dangerous directive categories", () => {
    const policy = productionPolicy();

    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri 'self'");
    expect(policy).toContain("form-action 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("font-src 'self'");
    expect(policy).toContain("connect-src 'self'");
  });

  it("only upgrades insecure requests when the request is HTTPS", () => {
    expect(productionPolicy(true)).toContain("upgrade-insecure-requests");
    expect(productionPolicy(false)).not.toContain("upgrade-insecure-requests");
  });

  it("allows the development runtime without weakening production", () => {
    const devPolicy = buildContentSecurityPolicy({
      nonce: NONCE,
      isDev: true,
      isHttps: false,
    });

    expect(devPolicy).toContain("'unsafe-eval'");
    expect(devPolicy).toContain("style-src 'self' 'unsafe-inline'");
    expect(devPolicy).toContain("connect-src 'self' ws: wss:");
  });

  it("returns a single-line header without empty directives", () => {
    const policy = productionPolicy();

    expect(policy).not.toContain("\n");
    expect(policy).not.toContain("  ");
    expect(policy.split("; ").every((directive) => directive.length > 0)).toBe(
      true,
    );
  });

  it("uses the same nonce consistently across script-src and style-src and includes report-uri", () => {
    const policyA = buildContentSecurityPolicy({
      nonce: "nonce-alpha",
      isDev: false,
      isHttps: true,
    });
    const policyB = buildContentSecurityPolicy({
      nonce: "nonce-beta",
      isDev: false,
      isHttps: true,
    });

    expect(policyA).toContain(
      "script-src 'self' 'nonce-nonce-alpha' 'strict-dynamic'",
    );
    expect(policyA).toContain("style-src 'self' 'nonce-nonce-alpha'");
    expect(policyA).toContain("report-uri /api/csp-report");
    expect(policyA).toContain("img-src 'self' blob: data:");
    expect(policyA).toContain("manifest-src 'self'");
    expect(policyA).toContain("worker-src 'self' blob:");
    expect(policyA).not.toBe(policyB);
  });
});
