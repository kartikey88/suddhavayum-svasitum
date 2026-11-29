import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  clearRateLimitBuckets,
  getClientIp,
  getRateLimitBucketCount,
} from "./rate-limit";

afterEach(() => {
  vi.useRealTimers();
  clearRateLimitBuckets();
});

describe("checkRateLimit", () => {
  it("allows requests up to the limit and blocks excess requests", () => {
    const key = `test-key-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("resets the bucket after the window expires", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-28T10:00:00.000Z"));
    const key = "window-reset-key";
    expect(checkRateLimit(key, 1, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 1, 10_000).allowed).toBe(false);

    vi.advanceTimersByTime(10_001);
    expect(checkRateLimit(key, 1, 10_000).allowed).toBe(true);
  });

  it("opportunistically prunes expired buckets in bounded work", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-28T10:00:00.000Z"));

    for (let i = 0; i < 70; i += 1) {
      checkRateLimit(`prune-key-${i}`, 5, 1_000);
    }
    expect(getRateLimitBucketCount()).toBe(70);

    vi.advanceTimersByTime(2_000);
    checkRateLimit("trigger-prune", 5, 10_000);
    // Bounded prune deletes up to 16 expired buckets per call
    expect(getRateLimitBucketCount()).toBeLessThan(70);
    expect(getRateLimitBucketCount()).toBe(70 - 16 + 1);
  });
});

describe("getClientIp", () => {
  it("ignores spoofed forwarding headers when no trusted proxy is configured", () => {
    const headers = new Headers({
      "x-forwarded-for": "1.2.3.4",
      "x-real-ip": "5.6.7.8",
      "x-vercel-forwarded-for": "9.10.11.12",
    });
    expect(getClientIp(headers, { isVercel: false, trustProxy: false })).toBe(
      "direct",
    );
  });

  it("uses Vercel trusted headers and validates IP format", () => {
    const withRealIp = new Headers({
      "x-real-ip": "203.0.113.10",
      "x-forwarded-for": "198.51.100.1",
    });
    expect(getClientIp(withRealIp, { isVercel: true })).toBe("203.0.113.10");

    const withVercelChain = new Headers({
      "x-vercel-forwarded-for": "2001:db8::1, 198.51.100.2",
    });
    expect(getClientIp(withVercelChain, { isVercel: true })).toBe(
      "2001:db8::1",
    );

    const vercelFallbackXff = new Headers({
      "x-forwarded-for": "198.51.100.77, 198.51.100.88",
    });
    expect(getClientIp(vercelFallbackXff, { isVercel: true })).toBe(
      "198.51.100.77",
    );
  });

  it("ignores client-supplied x-real-ip and picks rightmost valid X-Forwarded-For under generic TRUST_PROXY", () => {
    const headers = new Headers({
      "x-real-ip": "10.0.0.1",
      // Client prepended 1.2.3.4, trusted proxy appended 198.51.100.42
      "x-forwarded-for": "1.2.3.4, 198.51.100.42",
    });
    expect(getClientIp(headers, { isVercel: false, trustProxy: true })).toBe(
      "198.51.100.42",
    );
  });

  it("rejects malformed or missing IP headers safely", () => {
    const malformed = new Headers({
      "x-real-ip": "not-an-ip",
      "x-forwarded-for": "999.999.999.999, <script>alert(1)</script>",
    });
    expect(getClientIp(malformed, { isVercel: true })).toBe("unknown");
    expect(getClientIp(new Headers(), { isVercel: true })).toBe("unknown");
  });
});
