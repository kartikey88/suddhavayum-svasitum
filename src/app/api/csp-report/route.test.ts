import { afterEach, describe, expect, it, vi } from "vitest";
import { clearRateLimitBuckets } from "@/lib/rate-limit";
import { POST } from "./route";

afterEach(() => {
  clearRateLimitBuckets();
  vi.restoreAllMocks();
});

describe("POST /api/csp-report", () => {
  it("accepts a bounded legacy csp-report and logs sanitized metadata only", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const req = new Request("http://localhost:3000/api/csp-report", {
      method: "POST",
      headers: { "content-type": "application/csp-report" },
      body: JSON.stringify({
        "csp-report": {
          "violated-directive": "script-src",
          "effective-directive": "script-src-elem",
          disposition: "enforce",
          "status-code": 200,
          "script-sample": "secret-inline-content",
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(204);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const logged = String(warnSpy.mock.calls[0]?.[0]);
    expect(logged).toContain("csp_violation");
    expect(logged).toContain("script-src-elem");
    expect(logged).not.toContain("secret-inline-content");
    warnSpy.mockRestore();
  });

  it("rejects oversized payloads with 413 and malformed JSON with 400", async () => {
    const oversized = new Request("http://localhost:3000/api/csp-report", {
      method: "POST",
      body: "x".repeat(5_000),
    });
    expect((await POST(oversized)).status).toBe(413);

    const badJson = new Request("http://localhost:3000/api/csp-report", {
      method: "POST",
      body: "{bad-json",
    });
    expect((await POST(badJson)).status).toBe(400);

    const unsupported = new Request("http://localhost:3000/api/csp-report", {
      method: "POST",
      body: JSON.stringify({ unexpected: true }),
    });
    expect((await POST(unsupported)).status).toBe(400);
  });

  it("processes Reporting API batches safely up to 5 entries without leaking sensitive fields", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const batch = Array.from({ length: 7 }, (_, idx) => ({
      type: "csp-violation",
      body: {
        effectiveDirective: `script-src-${idx}`,
        disposition: "enforce",
        statusCode: 200,
        blockedURL: "https://sensitive.example/secret?token=123",
      },
    }));

    const req = new Request("http://localhost:3000/api/csp-report", {
      method: "POST",
      headers: { "content-type": "application/reports+json" },
      body: JSON.stringify(batch),
    });

    const res = await POST(req);
    expect(res.status).toBe(204);
    expect(warnSpy).toHaveBeenCalledTimes(5);
    for (const call of warnSpy.mock.calls) {
      expect(String(call[0])).not.toContain("token=123");
      expect(String(call[0])).not.toContain("sensitive.example");
    }
  });

  it("enforces rate limiting with 429 and Retry-After", async () => {
    const body = JSON.stringify({
      "csp-report": {
        "effective-directive": "script-src",
        disposition: "enforce",
      },
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});

    for (let i = 0; i < 20; i += 1) {
      const okRes = await POST(
        new Request("http://localhost:3000/api/csp-report", {
          method: "POST",
          body,
        }),
      );
      expect(okRes.status).toBe(204);
    }

    const limitedRes = await POST(
      new Request("http://localhost:3000/api/csp-report", {
        method: "POST",
        body,
      }),
    );
    expect(limitedRes.status).toBe(429);
    expect(
      Number(limitedRes.headers.get("retry-after")),
    ).toBeGreaterThanOrEqual(1);
  });
});
