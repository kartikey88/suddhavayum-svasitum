# Air Quality Indicator Methodology

**Status: PLANNED — NOT IMPLEMENTED, NOT VERIFIED.**

Phase 1 does not fetch air-quality data and does not calculate an indicator. This
document records the required method and the verification work that must happen
in Phase 2. It must not be read as evidence that the calculation exists.

## Indicator label

The only permitted label is:

> EPA-breakpoint-based modelled indicator

Never label the result as:

- Official EPA AQI
- Official CPCB AQI
- Ground-monitoring AQI
- Regulatory AQI

The application does not implement CPCB AQI in this version.

## Important distinction

EPA particulate-matter breakpoints are defined using 24-hour concentration
averaging. A custom rolling average of modelled hourly values is **not**
equivalent to a regulatory 24-hour block average.

Keep these concepts distinct:

- Regulatory 24-hour block averages.
- Custom rolling 24-hour averages.
- EPA NowCast.
- Instantaneous hourly model estimates.

## Planned method

1. Retrieve historical and current hourly PM2.5 and PM10 from Open-Meteo Air
   Quality (CAMS model output).
2. Select the correct rolling window using the household timezone.
3. Exclude future forecast values from historical averages.
4. Validate timestamps and reject invalid or out-of-order observations.
5. Identify missing observations; do not silently fill them.
6. Calculate a rolling mean only when the completeness rule is satisfied.
7. Calculate PM2.5 and PM10 sub-indices independently.
8. Set the overall indicator to the maximum valid sub-index. Never average the
   pollutant sub-indices.
9. Apply documented concentration truncation before breakpoint lookup.
10. Apply documented index rounding.
11. Return “Indicator unavailable” when completeness is not met.
12. Expose the method, window, sample count, timestamps, and completeness in the
    response and UI.

## Completeness rule

The planned application-level engineering assumption is:

- At least 18 valid hourly observations out of the 24-hour window.

This is an explicitly labelled application assumption. It does **not**
automatically establish EPA regulatory data completeness. The UI must not imply
regulatory completeness.

If fewer than the configured minimum observations are available, the indicator
is unavailable.

## Breakpoints

Phase 2 must transcribe and verify the current official EPA breakpoint tables
before writing the implementation. Sources to verify:

- Current applicable EPA guidance.
- 40 CFR Part 58, Appendix G.
- Current EPA technical assistance documentation.
- PM2.5 and PM10 breakpoint tables.
- Concentration units.
- Category ranges.
- Truncation rules.
- Rounding rules.

The project specification provides the following **unverified cross-check
values** for the 2024 category upper bounds. They are recorded here only as a
verification aid and must not be implemented until checked against the official
sources.

| Pollutant | Unverified upper bounds (µg/m³)      |
| --------- | ------------------------------------ |
| PM2.5     | 9.0, 35.4, 55.4, 125.4, 225.4, 325.4 |
| PM10      | 54, 154, 254, 354, 424, 604          |

If the official source differs, trust the official source, document the
difference, and report it.

Index categories:

| Category                       | Index range |
| ------------------------------ | ----------- |
| Good                           | 0–50        |
| Moderate                       | 51–100      |
| Unhealthy for Sensitive Groups | 101–150     |
| Unhealthy                      | 151–200     |
| Very Unhealthy                 | 201–300     |
| Hazardous                      | 301–500     |

Do not clamp an out-of-range concentration into a lower category without applying
the documented official calculation policy. The behavior above the highest
breakpoint must be specified and tested.

## Data freshness

- Freshness thresholds belong in one central configuration module.
- Observation age uses the provider timestamp, not merely the retrieval
  timestamp.
- The latest valid observation is identified explicitly.
- If the latest observation is too old, the data is marked `STALE`.
- A stale reading is never displayed as current.
- A cached response is not automatically called `LIVE`.

Planned statuses: `LIVE`, `CACHED`, `STALE`, `DEMO`, `UNAVAILABLE`.

## Data provenance and display

The dashboard must display:

- City and resolved location.
- Air-quality indicator and category.
- PM2.5 and PM10.
- Provider timestamp and retrieval timestamp.
- Data age and freshness.
- Data source.
- Model/product information where available.
- Cache status.
- The statement: “Air quality values are modelled estimates, not readings from
  a local ground monitoring station.”
- The attribution: “Air quality data by Open-Meteo.com (CAMS)”.

Record, where available: model/domain, spatial resolution, requested
coordinates, returned grid/location information, provider timestamp, retrieval
timestamp, timezone, and data age. Do not hardcode a spatial resolution unless it
is verified for the actual returned CAMS product. Do not describe model grid
points as physical monitoring stations.

## Testing requirements for Phase 2

- Every pollutant breakpoint, lower and upper boundary.
- Hazardous ranges and above-range behavior.
- Truncation and rounding.
- Maximum sub-index selection (not averaging).
- Rolling-window calculation and timezone boundaries.
- Missing observations and the 18-of-24 completeness policy.
- Invalid measurements.
- Forecast exclusion.
- Stale observation handling.
- Historical/current/forecast separation.
- Provider failure states: timeout, 429, 5xx, malformed JSON, missing fields.
- No fabricated observations and no false official-AQI claim.

Until those tests exist and pass, the scientific implementation remains
**NOT VERIFIED**.
