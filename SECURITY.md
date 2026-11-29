# Security

This document describes the security model for `śuddhavāyuṁ śvasitum`. It
distinguishes controls that are implemented and verified in Phase 1 from controls
that are planned for later phases. It is not a security certification.

## Reporting

No public vulnerability disclosure channel has been configured yet. Do not
publish credentials or exploitable details in a public issue.

## Threat model

| Threat                         | Attack                                                                     | Mitigation                                                                                                                                                                                                               | Residual risk                                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Secret exposure                | Gemini key read from browser bundle, logs, or API response                 | Key is server-only; never use `NEXT_PUBLIC_`; no AI integration exists yet; bundle inspection is part of verification; Phase 3 adds server-only provider code                                                            | Environment misconfiguration before Phase 3; no automated secret scanner yet                                          |
| XSS from model or user text    | Inject HTML/script through AI output or profile text                       | No `dangerouslySetInnerHTML`; React text rendering; model output will be schema-validated and rendered as text; no AI integration yet                                                                                    | Future rendering code could regress; Playwright and CSP tests must be maintained                                      |
| CSP bypass                     | Inline script injection or policy weakened to `unsafe-inline`              | Per-request server nonce; `strict-dynamic`; production `script-src` and `style-src` require nonce; no `unsafe-eval`; Playwright records `securitypolicyviolation` events                                                 | Browser extensions and injected developer tooling can alter behavior; CSP is not a substitute for output encoding     |
| Nonce reuse                    | Cached HTML served with another request's nonce                            | `Cache-Control: no-store` on document responses; fresh nonce per request; proxy excludes prefetch requests; nonce freshness tested                                                                                       | A future reverse proxy could override cache headers if misconfigured                                                  |
| Clickjacking                   | Site embedded in an attacker frame                                         | `frame-ancestors 'none'`; `X-Frame-Options: DENY`                                                                                                                                                                        | Very old browsers may ignore one header; both are sent                                                                |
| MIME sniffing                  | Script disguised as another content type                                   | `X-Content-Type-Options: nosniff`                                                                                                                                                                                        | None known for modern browsers                                                                                        |
| SSRF                           | Application fetches attacker-controlled URLs or metadata endpoints         | No outbound user-controlled fetch in Phase 1; Phase 2 must use fixed Open-Meteo hosts, validate redirects, and block localhost/private/link-local/metadata ranges                                                        | Planned upstream integration is not yet implemented or tested                                                         |
| Abuse and cost exhaustion      | Flood AI or data endpoints                                                 | No AI endpoint exists yet; Phase 3/5 must add server-side per-IP limits, daily cap, global budget, concurrency limit, request-size limits, token limits, and a kill switch                                               | In-memory limits on Vercel are not globally reliable; a durable shared limiter is required before production AI       |
| Prompt injection               | User-controlled text changes system instructions or selects unsafe actions | System instructions will be separate from user data; only approved action IDs accepted; grounding and safety validation; no tools, network access, or secrets for the model                                              | Phase 3 implementation and adversarial tests are not complete                                                         |
| Medical harm                   | Application diagnoses, prescribes, or promises protection                  | No medical advice; no medical data collected; planned safety rules forbid diagnosis, medication, invented conditions, outdoor exercise in dangerous air, and health promises; urgent-care guidance for red-flag symptoms | Users may still delay care; the UI must keep the limitation prominent                                                 |
| Privacy loss                   | Profile or impact history stored or sent unnecessarily                     | No accounts, no database, no server-side profile history; localStorage only when implemented; no geolocation; AI receives only normalized necessary facts with disclosure                                                | Browser storage is accessible to anyone with device access; users can clear it with “Delete my data” when implemented |
| Corrupt or outdated local data | Tampered localStorage breaks the app or injects content                    | Versioned schema and runtime validation on read (Phase 2); graceful reset; shared app-owned key namespace                                                                                                                | Phase 2 validation is not implemented yet                                                                             |
| Dependency compromise          | Vulnerable or malicious package                                            | Exact versions, lockfile, `npm ci`, pinned GitHub Actions, production and full audits in CI, review before deployment                                                                                                    | Audit databases lag disclosures; no SBOM or provenance attestation yet                                                |
| Cache poisoning                | Shared cache stores personalized or nonce-bearing HTML                     | Documents are `no-store`; no personalization on the server in Phase 1; future APIs must set explicit cache policy                                                                                                        | CDN configuration is not verified because deployment is not authorized                                                |
| CSRF                           | Cross-site state-changing request                                          | No state-changing endpoints in Phase 1; future POST endpoints must validate `Origin`/`Content-Type`, use same-origin requests, and avoid cookie-authenticated state                                                      | No implementation or test yet                                                                                         |
| Error information leakage      | Stack traces, upstream bodies, secrets, or paths returned to clients       | No API handlers in Phase 1; future errors must be structured and safe; client error boundary logs only a digest                                                                                                          | Future handlers could regress; tests must cover error responses                                                       |

## Implemented controls (Phase 1)

- Production CSP with a fresh nonce per document request:
  `default-src 'self'`, nonce + `strict-dynamic` scripts, nonce styles, no
  `unsafe-inline` or `unsafe-eval`, `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'`, `frame-ancestors 'none'`, `font-src 'self'`,
  `connect-src 'self'`.
- `Cache-Control: no-store` on document responses.
- Security headers: `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy` (geolocation disabled),
  `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`,
  `X-DNS-Prefetch-Control`, `X-Permitted-Cross-Domain-Policies`, and HSTS in
  production.
- `poweredByHeader: false`.
- No secrets, accounts, database, geolocation, or medical data in Phase 1.
- Exact dependency versions and a lockfile.
- CI runs `npm ci`, lint, typecheck, unit tests, production build, Playwright,
  axe, and dependency audits. GitHub Actions are pinned to commit SHAs.
- CSP, security headers, nonce freshness, and CSP violations are tested against
  the production server.

## Planned controls (not implemented)

- Server-side input validation and request-size limits for API routes.
- Fixed-host upstream fetching with redirect and private-address blocking.
- Durable shared rate limiting, daily AI budget, concurrency limits, and kill
  switch.
- Zod validation and grounding/safety checks for AI output.
- Versioned localStorage validation and “Delete my data”.
- Secret scanning and full dependency-review workflow.
- Deployment-level cache and header verification.

## Security limitations

- No deployment has been performed, so platform-level headers, CDN caching, and
  production TLS behavior are **NOT VERIFIED**.
- In-memory rate limiting would not be reliable on Vercel serverless; no such
  limiter is claimed.
- CSP cannot protect against a compromised server, malicious browser extension,
  or same-origin injection that obtains the nonce.
- Dependency audits are point-in-time checks, not a guarantee.
