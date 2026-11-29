import { isIP } from "node:net";

/**
 * Best-effort in-memory sliding-window rate limiter.
 *
 * Note: Serverless deployments (such as Vercel) do not share memory across
 * instances, so this does not provide global rate-limit protection.
 */
type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();
const PRUNE_THRESHOLD = 64;
const MAX_PRUNE_STEPS = 16;

function pruneExpiredBuckets(now: number): void {
  if (buckets.size < PRUNE_THRESHOLD) return;
  let checked = 0;
  for (const [key, bucket] of buckets) {
    if (checked >= MAX_PRUNE_STEPS) break;
    checked += 1;
    if (now >= bucket.resetAt) {
      buckets.delete(key);
    }
  }
}

export function clearRateLimitBuckets(): void {
  buckets.clear();
}

export function getRateLimitBucketCount(): number {
  return buckets.size;
}

export function checkRateLimit(
  key: string,
  limit = 30,
  windowMs = 60_000,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  pruneExpiredBuckets(now);
  const existing = buckets.get(key);

  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000),
      ),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function normalizeValidIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 45) return null;
  return isIP(trimmed) !== 0 ? trimmed : null;
}

function parseForwardedFor(
  headerValue: string | null,
  pick: "first" | "last",
): string | null {
  if (!headerValue) return null;
  const parts = headerValue
    .split(",")
    .map((part) => normalizeValidIp(part))
    .filter((ip): ip is string => ip !== null);

  if (parts.length === 0) return null;
  return pick === "first"
    ? (parts[0] ?? null)
    : (parts[parts.length - 1] ?? null);
}

export type ClientIpOptions = {
  isVercel?: boolean;
  trustProxy?: boolean;
};

/**
 * Extract the client IP using an explicit trusted-proxy strategy:
 * - On Vercel (`VERCEL=1`), Vercel's edge network sets `x-real-ip` and
 *   overwrites `x-forwarded-for`, so `x-real-ip` (then `x-vercel-forwarded-for`
 *   / `x-forwarded-for`) is trusted.
 * - On generic deployments with `TRUST_PROXY=true`, `x-real-ip` is NOT
 *   trusted (many proxies do not strip it). Instead, the rightmost valid IP
 *   in `x-forwarded-for` is used, assuming the reverse proxy appends the
 *   actual client IP and direct ingress to the application is restricted.
 * - Without a trusted proxy, forwarding headers are ignored and `"direct"` is
 *   returned so attackers cannot rotate `X-Forwarded-For` to bypass limits.
 */
export function getClientIp(
  headers: Headers,
  options?: ClientIpOptions,
): string {
  const isVercel = options?.isVercel ?? process.env.VERCEL === "1";
  const trustProxy = options?.trustProxy ?? process.env.TRUST_PROXY === "true";

  if (!isVercel && !trustProxy) {
    return "direct";
  }

  if (isVercel) {
    const realIp = normalizeValidIp(headers.get("x-real-ip"));
    if (realIp) return realIp;

    const vercelForwarded = parseForwardedFor(
      headers.get("x-vercel-forwarded-for"),
      "first",
    );
    if (vercelForwarded) return vercelForwarded;

    const forwarded = parseForwardedFor(
      headers.get("x-forwarded-for"),
      "first",
    );
    if (forwarded) return forwarded;
    return "unknown";
  }

  const rightmostForwarded = parseForwardedFor(
    headers.get("x-forwarded-for"),
    "last",
  );
  return rightmostForwarded ?? "unknown";
}
