# AGENTS.md — Permanent Project Instructions

These instructions apply to every future OpenCode session in this repository.
Read them together with `MASTER_SPEC.md.txt` and
`docs/IMPLEMENTATION_PLAN.md`.

## Project identity

- Display name: `śuddhavāyuṁ śvasitum`
- Repository/package/deployment slug: `suddhavayum-svasitum`
- Stack: Next.js App Router, React, TypeScript strict, Tailwind CSS, Vitest,
  Playwright, axe, ESLint, Prettier, GitHub Actions.
- Deployment target: one Vercel-compatible Next.js project. Do not deploy
  without explicit user approval.

## Current status

- Phase 1 (foundation) is implemented and verified as recorded in
  `docs/EFFICIENCY.md` and the Phase 1 report.
- Phases 2–5 are **planned and not implemented**.
- Do not start Phase 2 without explicit user approval after the Phase 1 exit
  gate report.

## Phase control

1. Implement exactly one authorized phase at a time.
2. A phase is complete only when its exit gate has been executed and verified.
3. After each phase, report files created/changed, commands executed, real test
   results, bugs found/fixed, remaining limitations, NOT VERIFIED items, Git
   diff summary, and gate status.
4. Stop and wait for explicit approval. Never continue automatically.
5. Never add features from a future phase to make a demo look complete.

## Architecture

- `src/app/` — App Router routes, layouts, metadata, loading/error/not-found
  states. Server Components are the default.
- `src/components/` — small presentational and accessible primitives. Client
  Components are used only where browser state or events are required.
- `src/lib/` — pure, typed domain logic and shared configuration. Keep business
  logic out of components.
- `src/proxy.ts` — request-time CSP nonce and security response headers.
- `tests/e2e/` — Playwright journeys, security-header checks, CSP checks, axe.
- `docs/` — methodology and implementation documentation.
- Route handlers will live under `src/app/api/` when required by Phases 2–3.
- No database. No authentication. No accounts. No server-side household profile
  or impact history.

## Naming conventions

- Files and directories: kebab-case (`site-header.tsx`, `impact-methodology.ts`).
- React components: PascalCase; one primary component per file.
- Functions and variables: camelCase.
- Constants: SCREAMING_SNAKE_CASE only for true constants.
- Types and Zod schemas: PascalCase (`HouseholdProfile`, `ProfileSchema`).
- Browser storage keys: `suddhavayum.<domain>.v<schemaVersion>`.
- Action IDs and other stable domain identifiers: snake_case, exactly as
  specified.

## Coding rules

- TypeScript strict mode is mandatory. Do not weaken `tsconfig.json`.
- Avoid `any`; avoid unsafe type assertions. Validate untrusted data at runtime.
- No `dangerouslySetInnerHTML` anywhere. Render user or model text as text.
- No inline `style` attributes or inline `<style>` blocks; the production CSP
  is nonce-based. Use Tailwind classes and CSS variables.
- No duplicate business logic. Put shared calculations in `src/lib/` and test
  them directly.
- No silent error suppression. If a failure is intentionally tolerated, state
  the fallback in a comment and in the UI where it matters.
- No TODO-only implementations or fake functionality.
- Prefer small modules with single responsibilities.
- Keep client JavaScript small; do not add a state-management library.
- Do not add dependencies without a documented need.

## Environmental data rules

- Allowed providers: Open-Meteo Geocoding API and Open-Meteo Air Quality API.
  Do not add another air-quality provider without explicit approval.
- Use a fixed upstream host allowlist. Never fetch arbitrary user URLs.
- Validate every upstream response with Zod. Tolerate unknown extra fields but
  require all fields the application uses.
- Keep historical observations, current model output, and forecasts separate.
  Label their temporal meaning.
- Use provider timestamps, not retrieval timestamps alone, for data age.
- Never fabricate history. Never silently replace a failed live request with
  demo data.
- Display the required disclosure: “Air quality values are modelled estimates,
  not readings from a local ground monitoring station.”
- Attribute data as “Air quality data by Open-Meteo.com (CAMS)” when live data
  is shown.
- Do not call the indicator official EPA AQI, official CPCB AQI, regulatory AQI,
  or ground-monitoring AQI. Use “EPA-breakpoint-based modelled indicator”.
- Verify breakpoint tables against current official EPA sources before
  implementation. Do not hardcode spatial resolution unless verified for the
  actual returned CAMS product.

## AI safety rules

- Core principle: **code decides, AI explains**.
- Deterministic code owns measurements, calculations, candidate-action
  selection, and safety policy. The model may only explain approved actions.
- Send only normalized profile facts, validated environmental facts, freshness
  metadata, approved candidate actions, and approved guidance.
- Validate model output with Zod. Reject unknown action IDs, invented
  measurements, percentages, savings, distances, citations, or medical claims.
- Treat model text as untrusted. Render as text only.
- Keep system instructions separate from user-controlled data. Never interpolate
  user data into system instructions.
- Maximum one repair request, retaining the original facts, profile, candidate
  list, restrictions, and schema.
- On any AI failure, return a deterministic rule-based fallback and display
  “AI unavailable — showing rule-based guidance.” Never claim Gemini generated
  fallback content.
- Never diagnose, prescribe, promise protection, invent medical conditions, or
  recommend outdoor exercise in dangerous air. For chest pain, severe
  breathlessness, or fainting, advise urgent medical care.
- Do not expose API keys, raw prompts, or sensitive logs.

## Security requirements

- `GEMINI_API_KEY` is server-only. Never use `NEXT_PUBLIC_` for secrets. Never
  log or return credentials.
- CSP is generated per request in `src/proxy.ts` with a fresh server-generated
  nonce. Never trust a client-supplied nonce. Nonce-bearing HTML must not be
  cached; the proxy sets `Cache-Control: no-store`.
- Do not weaken production CSP (`unsafe-inline`, `unsafe-eval`) to make a build
  pass. Fix the actual incompatibility.
- Security headers are defined in `next.config.ts`; verify them in production.
- Use fixed upstream hosts and validate redirects. Block localhost, private,
  link-local, and cloud-metadata destinations.
- Rate limits must be server-side. In-memory counters are best-effort only;
  Vercel serverless instances do not share memory. Do not claim global
  protection without a durable shared limiter.
- No accounts, no medical data, no geolocation. “Delete my data” must remove all
  keys for which `isAppOwnedStorageKey` returns true and reset the UI.

## Testing requirements

- Every calculation and validation rule needs unit tests with boundary cases.
- Mock external APIs in deterministic tests. Do not depend on live providers in
  the default test suite.
- Playwright must cover complete user journeys, all routes, security headers,
  CSP violations, theme switching, 320px layout, and 404 handling.
- Run axe on every route in light and dark themes. Fix real violations; do not
  suppress them without documented justification.
- Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and
  `npm run test:e2e` before claiming a phase gate.
- Record only executed results. Use PASS, FAIL, PARTIAL, or NOT VERIFIED.

## Git safety

- Inspect `git status` and existing user changes before editing.
- Never reset Git history, force-push, delete user files, or run destructive
  cleanup without explicit approval.
- Keep commits focused on the authorized phase.
- Do not commit `.env` files, credentials, generated reports, or build output.
- Review the diff before reporting a phase complete.

## Phase approval

Phase 1 is complete only after the user approves its exit-gate report. Phase 2
must not begin before that approval. The same rule applies to every later phase.
