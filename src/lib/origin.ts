export type OriginCheckOptions = {
  nodeEnv?: string;
  allowedOrigin?: string;
  trustProxy?: boolean;
};

function normalizeOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function resolveExpectedOrigin(
  request: Request,
  trustProxy: boolean,
): string | null {
  const forwardedHost = trustProxy
    ? request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
    : undefined;
  const host = forwardedHost || request.headers.get("host")?.trim();
  if (!host) {
    return normalizeOrigin(request.url);
  }

  let protocol = "http";
  try {
    const reqUrl = new URL(request.url);
    protocol = reqUrl.protocol.replace(":", "");
  } catch {
    protocol = "http";
  }

  if (trustProxy) {
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();
    if (forwardedProto === "http" || forwardedProto === "https") {
      protocol = forwardedProto;
    }
  }

  return normalizeOrigin(`${protocol}://${host}`);
}

/**
 * Validate that a state-changing or quota-consuming POST request originates
 * from the application itself.
 *
 * Policy:
 * - If `Origin` is present, it must strictly match the expected deployment
 *   origin (or `ALLOWED_ORIGIN` if configured).
 * - If `Sec-Fetch-Site` is present and not `"same-origin"`, reject.
 * - If `Origin` is missing in production, reject; in local development/test
 *   environments (`NODE_ENV !== "production"`), allow missing `Origin` only
 *   when `Sec-Fetch-Site` is absent or `"same-origin"`.
 */
export function isAllowedSameOriginRequest(
  request: Request,
  options?: OriginCheckOptions,
): { allowed: boolean; reason: string } {
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV;
  const isProd = nodeEnv === "production";
  const trustProxy =
    options?.trustProxy ??
    (process.env.VERCEL === "1" || process.env.TRUST_PROXY === "true");
  const configuredOrigin = normalizeOrigin(
    options?.allowedOrigin ?? process.env.ALLOWED_ORIGIN ?? null,
  );

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim();
  if (secFetchSite && secFetchSite !== "same-origin") {
    return { allowed: false, reason: "cross_site_fetch_metadata" };
  }

  const rawOrigin = request.headers.get("origin");
  if (!rawOrigin) {
    if (isProd) {
      return { allowed: false, reason: "missing_origin" };
    }
    return { allowed: true, reason: "dev_missing_origin_allowed" };
  }

  const requestOrigin = normalizeOrigin(rawOrigin);
  if (!requestOrigin) {
    return { allowed: false, reason: "invalid_origin" };
  }

  if (configuredOrigin) {
    if (requestOrigin === configuredOrigin) {
      return { allowed: true, reason: "matches_configured_origin" };
    }
    return { allowed: false, reason: "origin_mismatch" };
  }

  const expectedOrigin = resolveExpectedOrigin(request, trustProxy);
  if (expectedOrigin && requestOrigin === expectedOrigin) {
    return { allowed: true, reason: "matches_request_origin" };
  }

  return { allowed: false, reason: "origin_mismatch" };
}
