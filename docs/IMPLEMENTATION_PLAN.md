# Implementation Plan

Status legend: **Implemented** = present in the repository. **Verified** =
executed successfully. **Planned** = specified but not built. **NOT VERIFIED** =
not executed or insufficient evidence.

## Current phase status

| Phase | Scope                                                       | Implementation | Verification                                    |
| ----- | ----------------------------------------------------------- | -------------- | ----------------------------------------------- |
| 1     | Foundation, routes, layout, theme, tooling, CI, headers/CSP | Implemented    | See `docs/EFFICIENCY.md` and the Phase 1 report |
| 2     | Environmental data, geocoding, AQI, dashboard               | Planned        | NOT VERIFIED                                    |
| 3     | AI daily plan                                               | Planned        | NOT VERIFIED                                    |
| 4     | Impact tracker                                              | Planned        | NOT VERIFIED                                    |
| 5     | Final hardening                                             | Planned        | NOT VERIFIED                                    |

No environmental data is fetched, no AI provider is called, and no impact
calculation exists in Phase 1.

## Repository structure

```text
.
├── AGENTS.md
├── README.md
├── SECURITY.md
├── MASTER_SPEC.md.txt
├── docs/
│   ├── AI_DESIGN.md
│   ├── EFFICIENCY.md
│   ├── IMPACT_METHODOLOGY.md
│   ├── IMPLEMENTATION_PLAN.md
│   └── aqi.md
├── public/
│   └── theme-init.js
├── src/
│   ├── app/
│   │   ├── about/page.tsx
│   │   ├── impact/page.tsx
│   │   ├── setup/page.tsx
│   │   ├── today/page.tsx
│   │   ├── error.tsx
│   │   ├── globals.css
│   │   ├── icon.svg
│   │   ├── layout.tsx
│   │   ├── loading.tsx
│   │   ├── not-found.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── button-link.tsx
│   │   ├── card.tsx
│   │   ├── container.tsx
│   │   ├── feature-card.tsx
│   │   ├── page-intro.tsx
│   │   ├── site-footer.tsx
│   │   ├── site-header.tsx
│   │   ├── site-nav.tsx
│   │   ├── skip-link.tsx
│   │   ├── status-message.tsx
│   │   └── theme-toggle.tsx
│   ├── lib/
│   │   ├── cn.ts
│   │   ├── csp.ts
│   │   ├── site.ts
│   │   ├── storage.ts
│   │   └── theme.ts
│   └── proxy.ts
├── tests/e2e/
│   ├── a11y.spec.ts
│   ├── runtime.ts
│   ├── security.spec.ts
│   ├── smoke.spec.ts
│   ├── theme.spec.ts
│   └── window.d.ts
├── .github/workflows/ci.yml
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── package-lock.json
├── playwright.config.ts
├── postcss.config.mjs
├── tsconfig.json
└── vitest.config.ts
```

Future route handlers will be added under `src/app/api/`. Future domain modules
will be added under `src/lib/` (for example `src/lib/air-quality/` and
`src/lib/ai/`). Do not create a separate backend service.

## Architecture

- **Rendering:** Next.js App Router. Server Components by default. Client
  Components only for theme switching and navigation active state in Phase 1.
- **Styling:** Tailwind CSS v4 with CSS variables for light and dark themes.
  Semantic HTML, visible focus, reduced-motion support, 320px minimum layout.
- **State:** React local state only. No global state library.
- **Persistence:** Browser `localStorage` only, with a shared key namespace and
  versioned schemas. No database, accounts, or authentication.
- **Server boundary:** Route handlers will validate input with Zod and call
  fixed upstream hosts. Secrets remain server-side.
- **CSP:** `src/proxy.ts` generates a fresh nonce per document request and sets
  the CSP plus `Cache-Control: no-store`. The root layout opts into dynamic
  rendering with `connection()` and reads `x-nonce` for the one synchronous
  theme script.

## Module responsibilities

| Module                             | Responsibility                                                     | Phase            |
| ---------------------------------- | ------------------------------------------------------------------ | ---------------- |
| `src/app/layout.tsx`               | Document shell, metadata, font, skip link, landmarks, theme script | 1                |
| `src/app/*/page.tsx`               | Route-level content and metadata                                   | 1 (placeholders) |
| `src/components/*`                 | Accessible presentational primitives                               | 1                |
| `src/lib/site.ts`                  | Product identity, routes, navigation                               | 1                |
| `src/lib/theme.ts`                 | Theme type and resolution rules                                    | 1                |
| `src/lib/storage.ts`               | Storage namespace and app-owned key policy                         | 1                |
| `src/lib/csp.ts`                   | CSP directive construction                                         | 1                |
| `src/proxy.ts`                     | Nonce generation, CSP, cache policy                                | 1                |
| `src/lib/air-quality/*`            | Upstream schemas, freshness, AQI, cache                            | 2 (planned)      |
| `src/app/api/air-quality/route.ts` | Validated environmental data endpoint                              | 2 (planned)      |
| `src/lib/recommendations/*`        | Typed action catalog and deterministic engine                      | 3 (planned)      |
| `src/lib/ai/*`                     | Gemini provider, prompt, grounding, safety, fallback               | 3 (planned)      |
| `src/app/api/plan/route.ts`        | Validated plan endpoint and cost controls                          | 3 (planned)      |
| `src/lib/impact/*`                 | Versioned factors, formulas, totals                                | 4 (planned)      |

## Data flow (planned)

### Environmental data (Phase 2)

```text
Browser (/today)
  -> GET /api/air-quality?lat=...&lon=...&tz=...
  -> Zod request validation + coordinate ranges
  -> fixed-host Open-Meteo Air Quality request (5s timeout, one retry)
  -> Zod upstream validation
  -> freshness classification using provider timestamps
  -> rolling-window completeness check
  -> PM2.5 / PM10 sub-indices -> maximum valid sub-index
  -> one-hour server cache keyed by coordinates + parameters
  -> typed response with timestamps, source, model, cache status
  -> accessible dashboard + 24-hour table
```

A failed live request is returned as `UNAVAILABLE` or `STALE`; it is never
silently converted to `DEMO`. Demo mode uses an explicitly labelled synthetic
fixture and a persistent banner.

### AI plan (Phase 3)

```text
Validated profile + validated environmental facts
  -> deterministic recommendation engine
  -> approved candidate action IDs
  -> server-side Gemini request (facts and actions only)
  -> Zod schema validation
  -> grounding validation against input facts and catalog
  -> safety validation
  -> valid plan, or one repair, or deterministic fallback
```

Plan identity includes normalized profile version, observations, provider
timestamp, freshness, engine version, prompt version, and schema version.
Expired plans are not shown as current.

### Impact tracker (Phase 4)

```text
User action form
  -> Zod validation (distance meaning, occupancy, kWh, duplicates)
  -> versioned emission factor lookup
  -> documented formula
  -> estimated CO2e + uncertainty + assumptions
  -> versioned localStorage history
  -> daily totals in household timezone, weekly Monday-Sunday
```

## API contracts (planned, not implemented)

No API route handlers exist in Phase 1. The following contracts are placeholders
for later phases and must be finalized before implementation.

### `GET /api/air-quality` (Phase 2)

- Input: validated latitude, longitude, timezone, and requested variables.
- Output: typed observations, current values, forecast values, provider
  timestamp, retrieval timestamp, data age, freshness, source, model/product
  metadata, cache status.
- Errors: structured JSON with safe codes for 400, 429, 500, 502, 503, 504.
- Timeout: 5 seconds upstream; one retry for transient failures.
- Cache: one hour, keyed by coordinates and parameters.

### `POST /api/plan` (Phase 3)

- Input: validated normalized household profile and validated environmental
  facts, or a reference to a server-validated observation set.
- Output: validated plan, selected action IDs, provider/model metadata,
  generation time, validation status, fallback status.
- Errors: structured JSON; AI failures return a deterministic fallback with an
  explicit fallback flag.
- Limits: request size, token limits, per-IP limit, global daily budget,
  concurrency limit, kill switch.
- Cache: valid plan reuse only while inputs are unchanged and fresh.

## Environmental data flow and time policy

- Use provider timestamps for observation age. Retrieval time is shown
  separately.
- Keep historical observations, current model output, and forecasts distinct.
- Exclude future forecast values from historical averages.
- Use the household timezone for daily boundaries and Monday–Sunday weeks.
- Freshness thresholds will live in one central configuration module in Phase 2.

## AI data flow and trust boundaries

- Browser never sees the Gemini key or raw provider responses.
- Only normalized, necessary profile facts and validated environmental facts are
  sent to Gemini. Medical information is never collected.
- Model output is untrusted text. It is validated structurally, grounded against
  approved facts/actions, and rendered as text.
- The model cannot call tools, select URLs, access secrets, or change policy.

## Security boundaries

| Boundary          | Control                                                             |
| ----------------- | ------------------------------------------------------------------- |
| Browser → app     | Zod validation, request-size limits, same-origin APIs (later)       |
| App → Open-Meteo  | Fixed host allowlist, timeout, retry, response validation (Phase 2) |
| App → Gemini      | Server-only key, fixed endpoint, token/time limits (Phase 3)        |
| Browser storage   | Namespaced, versioned, runtime-validated, no secrets                |
| Document response | Per-request nonce CSP, no-store, security headers                   |
| Model output      | Text-only rendering, schema + grounding + safety validation         |

## Dependencies

| Dependency             | Version | Why                                      |
| ---------------------- | ------- | ---------------------------------------- |
| next                   | 16.4.6  | App Router, route handlers, proxy, build |
| react / react-dom      | 19.3.1  | UI runtime                               |
| tailwindcss            | 4.3.5   | Design system utilities                  |
| @tailwindcss/postcss   | 4.3.5   | Tailwind v4 PostCSS integration          |
| typescript             | 5.9.3   | Strict type checking                     |
| eslint                 | 9.39.5  | Linting                                  |
| eslint-config-next     | 16.4.6  | Next.js and TypeScript rules             |
| eslint-plugin-jsx-a11y | 6.10.2  | Accessibility lint rules                 |
| prettier               | 3.10.1  | Formatting                               |
| vitest                 | 5.1.2   | Unit tests                               |
| @playwright/test       | 1.65.1  | Browser journeys                         |
| @axe-core/playwright   | 4.14.1  | Accessibility checks                     |

Dependency notes:

- ESLint 9.39.5 is used because `eslint-plugin-jsx-a11y@6.10.2` does not declare
  support for ESLint 10. ESLint is a development-only tool and is not shipped to
  users. Revisit when jsx-a11y publishes ESLint 10 support.
- `next/font/google` downloads Noto Sans at build time and self-hosts it. A
  network connection is required for a cold build.
- No production dependency vulnerabilities were reported by `npm audit` at the
  time of Phase 1 verification. See `docs/EFFICIENCY.md`.

## Phase dependencies

- Phase 1 is the prerequisite for all later phases.
- Phase 2 (environmental data) must be complete before Phase 3 because the
  recommendation engine consumes validated environmental facts.
- Phase 3 must be complete before Phase 5 can test AI safety and cost controls.
- Phase 4 can be developed in parallel with Phase 3 in principle, but phase
  approval remains sequential.
- Phase 5 depends on all earlier phases and must not be used to retrofit missing
  functionality.

## Technical risks

| Risk                                 | Impact                              | Mitigation                                                                                         |
| ------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| Nonce CSP forces dynamic rendering   | No static CDN caching for documents | Accepted for strict CSP; verify production behavior; revisit SRI in Phase 5                        |
| Open-Meteo outages or rate limits    | Dashboard unavailable               | Timeout, one retry, explicit UNAVAILABLE/STALE states, one-hour cache                              |
| CAMS product/resolution misstatement | Scientific misinformation           | Inspect actual response metadata; do not hardcode resolution                                       |
| AQI breakpoint drift                 | Wrong category                      | Verify official EPA sources in Phase 2; test boundaries                                            |
| Gemini prompt injection              | Unsafe or fabricated plan           | Separate system/user data, allowlisted actions, grounding + safety validation, text-only rendering |
| AI cost abuse                        | Unexpected spend                    | Server-side limits, daily cap, concurrency limit, kill switch, shared limiter before production    |
| localStorage corruption              | Broken UI                           | Versioned schema + runtime validation + graceful reset                                             |
| Dependency advisories                | Supply-chain risk                   | Lockfile, CI audits, pinned actions, review before deployment                                      |
| Google Fonts build dependency        | Cold build fails offline            | Documented; self-hosted after build; consider vendoring font in Phase 5                            |

## Unresolved decisions

1. Whether to adopt experimental SRI instead of nonce CSP to restore static
   document caching. Requires production verification in Phase 5.
2. Which durable shared rate limiter to use on Vercel (platform control, Upstash,
   or another approved service). In-memory limits are insufficient.
3. Exact CAMS domain/product metadata available from the Open-Meteo response and
   how to present it without implying a ground station.
4. Which official emission-factor sources and vintages to use for each Phase 4
   action type.
5. Whether the AI daily plan is generated on demand or precomputed per profile +
   observation set. Must preserve plan freshness and deduplication.
6. Final production deployment configuration and domain. No deployment is
   authorized in Phase 1.

## Verification commands

```bash
npm ci
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run audit:prod
npm run audit:all
```

Actual Phase 1 results are recorded in `docs/EFFICIENCY.md` and the phase report.
