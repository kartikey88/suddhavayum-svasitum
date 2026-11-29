# śuddhavāyuṁ śvasitum

A scientifically responsible family air-quality and low-emission habit planner built with Next.js App Router, strict TypeScript, and defense-in-depth security controls.

## Implemented features

All four core application features are implemented:

1. **Household onboarding (`/setup`)** — City lookup via Open-Meteo Geocoding with ranked disambiguation, household size, child/elderly composition, primary commute, outdoor activity, cooking method, and ventilation habits stored locally in versioned `localStorage` (`suddhavayum.profile.v1`), with single contextual Save / confirmed **Delete my data** controls (`isAppOwnedStorageKey`).
2. **Air-quality dashboard (`/today`)** — Server-side Open-Meteo Geocoding (`/api/geocode`) and Air Quality (`/api/air-quality`) routes with Zod response validation, a 10-minute in-memory cache (`LIVE` vs `CACHED`), US AQI & European AQI indicators, PM2.5/PM10, 24-hour modelled hourly output, provider timestamps, and required modelled-data disclosures.
3. **Personalized daily plan (`/today`, `POST /api/daily-plan`)** — Follows **“code decides, AI explains”**. Deterministic rules (`buildDeterministicPlan`) determine the air-risk tier, AQI system (`US AQI`, `European AQI`, or `Unavailable`), `providerTime`-based data freshness, approved actions, and **Today's Precautions** across five categories (`Outdoor Safety`, `Exercise & Activity`, `Mask & Protection`, `Food & Hydration`, `Family Precautions`). When `GEMINI_API_KEY` is configured server-side, Gemini explains only the pre-approved guidance and precaution IDs, validated with Zod and forbidden-pattern checks. On any missing key, error, or invalid output, the route returns a deterministic fallback labelled `AI unavailable — showing rule-based guidance.` with `modelId: null`.
4. **Environmental impact tracker (`/impact`)** — Local activity logging (`suddhavayum.impact.v1`) for public transport, carpooling, genuinely avoided vehicle trips, and electricity-saving actions. Separates transport `kg CO₂e` (UK DESNZ 2024 proxy factors) from electricity `kg CO₂` (CEA India FY 2024–25 and FY 2025–26 factors), preserves factor snapshots on historical records, and warns when a date falls outside verified CEA factor coverage.

### Homepage overview (`/`)

The homepage (`HomepageAqiDashboard`) provides an immediate modelled air-quality overview alongside navigation to the four features:

- **Modelled AQI summary cards & hourly chart:** Displays current modelled AQI, PM2.5/PM10, forecast min/max range, model/retrieval timestamps, and an interactive 24-hour modelled hourly bar chart (`buildHourlyAqiSummary`).
- **City selection:** Defaults to `New Delhi, Delhi, India` on first visit, centres on the saved household profile city when present, and persists homepage city searches in `sessionStorage` (`suddhavayum.homeCity.v1`).

## Routes

| Route     | Purpose                                                     |
| --------- | ----------------------------------------------------------- |
| `/`       | Modelled air-quality overview, hourly chart, and navigation |
| `/setup`  | Household onboarding and browser data deletion              |
| `/today`  | Modelled air-quality dashboard and daily plan               |
| `/impact` | Estimated CO₂e (transport) & CO₂ (electricity) log          |
| `/about`  | Methodology, sources, privacy, and limitations notes        |

## Tech stack & architecture

- **Framework:** Next.js `16.4.6` (App Router, Turbopack), React `19.3.1`, TypeScript `5.9.3` (`strict: true`), Tailwind CSS `4.3.5`, Zod `4.6.7`.
- **Architecture:**
  - `src/app/` — Server Components by default, metadata, error/not-found boundaries, and Route Handlers under `src/app/api/` (`/api/geocode`, `/api/air-quality`, `/api/daily-plan`, `/api/csp-report`).
  - `src/components/` — Accessible UI primitives and `"use client"` interactive islands only where browser state or events are required.
  - `src/lib/` — Pure, typed domain logic (`air-quality-types.ts`, `hourly-chart.ts`, `daily-plan-rules.ts`, `gemini.ts`, `open-meteo.ts`, `impact-factors.ts`, `impact-calculator.ts`, `household-profile.ts`, `rate-limit.ts`, `origin.ts`, `csp.ts`, `logger.ts`, `storage.ts`).
  - `src/proxy.ts` — Next.js 16 request proxy generating a per-request CSP nonce (`strict-dynamic`, no `unsafe-inline` in production), `report-uri /api/csp-report`, and `Cache-Control: no-store`.
  - `next.config.ts` — Security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`, `HSTS` in production) and `poweredByHeader: false`.

## Local setup

### Requirements

- Node.js `>= 20.9.0` (verified locally with Node `26.13.0` and npm `12.2.2`).
- Network access on first install and for `next/font` to download and self-host Noto Sans during a cold build.

### Quick start

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>.

### Environment variables

All environment variables are optional for local development; without `GEMINI_API_KEY`, `/api/daily-plan` returns the labelled deterministic fallback. See [`.env.example`](.env.example) for details.

| Variable         | Scope       | Purpose                                                                |
| ---------------- | ----------- | ---------------------------------------------------------------------- |
| `GEMINI_API_KEY` | Server-only | Optional Gemini API key for explaining approved daily-plan guidance    |
| `GEMINI_MODEL`   | Server-only | Optional Gemini model ID override (defaults to `gemini-2.5-flash`)     |
| `TRUST_PROXY`    | Server-only | Set `true` only behind a trusted reverse proxy that appends client IPs |
| `ALLOWED_ORIGIN` | Server-only | Canonical public origin (e.g. `https://example.com`) for `POST` checks |

Never prefix secrets with `NEXT_PUBLIC_`. Never commit `.env.local`.

## Scripts & testing

| Command                | Purpose                                         |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | Start development server                        |
| `npm run build`        | Production build                                |
| `npm run start`        | Start production server (after build)           |
| `npm run lint`         | ESLint with `jsx-a11y`, zero warnings allowed   |
| `npm run typecheck`    | Generate Next.js types and run `tsc --noEmit`   |
| `npm run test`         | Vitest unit test suite                          |
| `npm run test:watch`   | Vitest watch mode                               |
| `npm run test:e2e`     | Playwright E2E, security, and axe a11y suite    |
| `npm run format`       | Format with Prettier                            |
| `npm run format:check` | Check formatting                                |
| `npm run audit:prod`   | Production dependency audit (`high`/`critical`) |
| `npm run audit:all`    | Full dependency audit (`high`/`critical`)       |

`npm run test:e2e` runs against `next start` on `127.0.0.1:3107` and requires a prior `npm run build`.

## Data sources & scientific provenance

- **Air quality & geocoding:** Open-Meteo Geocoding API and Open-Meteo Air Quality API (CAMS modelled estimates, not ground monitoring station readings).
- **Transport emission factors (`kg CO₂e`):** UK DESNZ / DEFRA 2024 conversion factors (`average_car_vkm`, `average_petrol_car_vkm`, `local_bus_pkm`, `national_rail_pkm`, `light_rail_metro_pkm`), documented as international reference proxies.
- **Electricity grid factors (`kg CO₂`):** Central Electricity Authority (CEA), Ministry of Power, India — `0.710 kg CO₂/kWh` for FY 2024–25 (`2024-04-01` to `2025-03-31`) and `0.675 kg CO₂/kWh` for FY 2025–26 (`2025-04-01` to `2026-03-31`). Dates outside covered financial years are explicitly rejected rather than extrapolating expired factors.

## Privacy & safety

- No accounts, authentication, database, or server-side household/impact storage.
- No medical conditions collected and no browser geolocation API used.
- Versioned `localStorage` keys under the `suddhavayum.` namespace, cleared by **Delete my data**.
- Informational guidance only — not medical advice. For chest pain, severe breathlessness, or fainting, seek urgent medical care.

## Known limitations & unverified items

- **In-memory rate limiting and air-quality cache:** Best-effort per-instance memory only; Vercel serverless instances do not share memory, so global rate limiting is not claimed.
- **CEA factor coverage:** Bundled India electricity grid factors currently cover `2024-04-01` through `2026-03-31`.
- **Live upstream & deployment verification:** Automated tests mock Open-Meteo and Gemini responses deterministically. Live Gemini API latency, live Open-Meteo behavior, and a live Vercel production deployment are **NOT VERIFIED**.
- **Windows Playwright teardown:** In local Windows environments, all Playwright tests pass and report `ok`, though `webServer` process teardown can hang on exit (tracked in [`docs/EFFICIENCY.md`](docs/EFFICIENCY.md)).

## Deployment

The project targets a single Vercel-compatible Next.js deployment:

1. Configure `GEMINI_API_KEY` (optional), `GEMINI_MODEL` (optional), and `ALLOWED_ORIGIN` in the hosting environment.
2. Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and `npm run test:e2e`.
3. Deploy via Vercel or `next start` behind a TLS-terminating reverse proxy.

## Documentation

- [`AGENTS.md`](AGENTS.md) — engineering, security, and phase control rules.
- [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md) — architecture and module boundaries.
- [`docs/AI_DESIGN.md`](docs/AI_DESIGN.md) — AI safety architecture and implementation status.
- [`docs/IMPACT_METHODOLOGY.md`](docs/IMPACT_METHODOLOGY.md) — impact formulas, emission factors, and coverage rules.
- [`docs/EFFICIENCY.md`](docs/EFFICIENCY.md) — recorded build and verification results.
- [`SECURITY.md`](SECURITY.md) — threat model and controls.

## License

No license has been selected. Do not assume permission to redistribute.
