# Environmental Impact Methodology

**Status: IMPLEMENTED — VERIFIED BY UNIT AND E2E TESTS.**

Implemented in `src/lib/impact-factors.ts`, `src/lib/impact-calculator.ts`,
`src/lib/impact-storage.ts`, and `src/components/impact-tracker.tsx`.
Transport savings (`kg CO₂e`, UK DESNZ 2024 proxy factors) and electricity
savings (`kg CO₂`, CEA India FY 2024–25 and FY 2025–26 factors) are kept
strictly separate. Bundled CEA electricity factors currently cover
`2024-04-01` through `2026-03-31`; dates outside covered financial years are
rejected with an explicit UI warning rather than extrapolating expired factors.

## Action types

1. Public transit trip.
2. Carpool trip.
3. Avoided vehicle trip.
4. Energy-saving action.

## Labels

Every impact number must say **Estimated**. Never say measured or guaranteed.

The UI must show the calculation details, baseline, emission factor, source,
assumptions, and uncertainty for each logged action.

## Formulas

### Public transit

```text
Estimated avoided CO2e =
  distance × (private-vehicle baseline per passenger-km
              - transit emissions per passenger-km)
```

Both factors must use compatible system boundaries and units. The private-vehicle
baseline must state its occupancy assumption.

### Carpool

If the vehicle factor is per vehicle-km:

```text
Baseline    = distance × vehicle factor × number of occupants
Alternative = distance × vehicle factor
Estimated avoided CO2e = baseline - alternative
```

This assumes each occupant would otherwise have made the same journey in a
separate vehicle. The assumption must be disclosed.

### Avoided vehicle trip

```text
Estimated avoided CO2e =
  genuinely avoided distance × vehicle emission factor
```

Only count a trip that genuinely did not happen. Do not count a trip that was
replaced by another mode without accounting for the replacement.

### Energy saving

```text
Estimated avoided CO2e =
  kWh saved × applicable grid emission factor
```

The user must provide the kWh. Do not invent saved energy.

## Factor data requirements

Store versioned factors in a structured data file. Each factor must contain:

- Value.
- Unit.
- Source.
- Publication year.
- Geography.
- System boundary.
- Functional unit.
- Version.
- Uncertainty range.
- Applicability notes.

Prefer official government and recognized scientific sources. Do not fabricate
sources or citations.

If no reliable factor is available:

- Mark it `ASSUMPTION`.
- Show the assumption.
- Show a defensible range if supportable.
- Explain its limitations.
- Do not imply measured savings.

## Validation

Define whether distance is one-way or round trip. Prevent:

- Negative values.
- Impossible values.
- Duplicate logs.
- Double counting.
- Incompatible emission boundaries.
- Invalid occupancy.
- Invalid unit conversions.

A journey cannot be simultaneously logged as public transit and as an avoided
vehicle trip for the same baseline.

## Time (Implemented using browser local calendar dates)

Daily totals follow the browser's local calendar date (`getLocalIsoDate()`).
Weekly totals use Monday through Sunday (`getMondayToSundayBounds()`).
_Note:_ Using the household city's IANA timezone instead of the browser's local
timezone is not implemented.

## History

Store history locally in versioned localStorage. No account system. No
server-side storage of household action history. “Delete my data” must remove all
application-owned keys.

## Testing requirements for Phase 4

- Every formula with hand-calculated examples.
- Unit conversion.
- Occupancy assumptions.
- Baseline compatibility.
- Uncertainty display.
- Daily and weekly totals.
- Duplicate prevention and double-count prevention.
- Timezone boundaries.
- Missing factors.
- All values labelled estimated.
