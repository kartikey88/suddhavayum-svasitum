export type ContentSecurityPolicyOptions = {
  nonce: string;
  isDev: boolean;
  isHttps: boolean;
};

/**
 * Build the document Content Security Policy.
 *
 * Production scripts require a per-request nonce and use `strict-dynamic`.
 * `upgrade-insecure-requests` is only emitted for HTTPS requests so that
 * local production verification over HTTP is not broken.
 */
export function buildContentSecurityPolicy({
  nonce,
  isDev,
  isHttps,
}: ContentSecurityPolicyOptions): string {
  const scriptSrc = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (isDev) {
    scriptSrc.push("'unsafe-eval'");
  }

  const styleSrc = ["'self'", isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`];

  const connectSrc = ["'self'"];
  if (isDev) {
    connectSrc.push("ws:", "wss:");
  }

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    `style-src ${styleSrc.join(" ")}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
    "worker-src 'self' blob:",
    "report-uri /api/csp-report",
  ];

  if (isHttps) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}
