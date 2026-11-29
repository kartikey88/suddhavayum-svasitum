import { describe, expect, it } from "vitest";
import { getIndiaGridFactorCoverageStatus } from "./impact-factors";
import {
  calculateAvoidedTripImpact,
  calculateCarpoolImpact,
  calculateEnergySavingImpact,
  calculatePublicTransportImpact,
  computeImpactSummaries,
  getMondayToSundayBounds,
  gramsToKg,
  isDuplicateImpactRecord,
  isValidIsoDate,
  roundKg,
  type ImpactRecord,
} from "./impact-calculator";

describe("unit conversions and rounding", () => {
  it("converts grams to kg and rounds predictably", () => {
    expect(gramsToKg(165.91)).toBe(0.16591);
    expect(roundKg(0.1 + 0.2, 3)).toBe(0.3);
  });

  it("validates calendar dates and computes Monday-Sunday bounds", () => {
    expect(isValidIsoDate("2026-11-27")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);

    // 2026-11-27 is a Friday -> Monday 2026-11-23 to Sunday 2026-11-29
    expect(getMondayToSundayBounds("2026-11-27")).toEqual({
      start: "2026-11-23",
      end: "2026-11-29",
    });
    // Sunday 2026-11-29 belongs to the same Mon-Sun week
    expect(getMondayToSundayBounds("2026-11-29")).toEqual({
      start: "2026-11-23",
      end: "2026-11-29",
    });
  });
});

describe("impact calculations", () => {
  it("calculates public transport avoided CO2e with compatible passenger-km baseline", () => {
    // 10 km * 1 passenger * (0.16591 - 0.10846) = 0.5745 -> 0.575 kg CO2e
    const bus = calculatePublicTransportImpact({
      mode: "bus",
      distanceKm: 10,
      passengers: 1,
    });
    expect(bus.estimatedAvoidedKg).toBe(0.575);
    expect(bus.factorSnapshot.metricUnit).toBe("kg CO2e");
    expect(bus.factorSnapshot.primaryFactorId).toBe("local_bus_pkm");
    expect(bus.factorSnapshot.primaryFactorValue).toBe(0.10846);
    expect(bus.factorSnapshot.baselineFactorId).toBe("average_car_vkm");

    // 10 km * 2 passengers * (0.16591 - 0.0286) = 2.7462 -> 2.746 kg CO2e
    const metro = calculatePublicTransportImpact({
      mode: "metro_light_rail",
      distanceKm: 10,
      passengers: 2,
    });
    expect(metro.estimatedAvoidedKg).toBe(2.746);
  });

  it("calculates carpool avoided CO2e", () => {
    // 20 km * 0.16591 * (3 - 1) = 6.6364 -> 6.636 kg
    const carpool = calculateCarpoolImpact({
      vehicleType: "average_car",
      distanceKm: 20,
      occupants: 3,
    });
    expect(carpool.estimatedAvoidedKg).toBe(6.636);
  });

  it("calculates genuinely avoided vehicle trip CO2e", () => {
    // 15 km * 0.1645 = 2.4675 -> 2.468 kg
    const avoided = calculateAvoidedTripImpact({
      vehicleType: "average_petrol_car",
      distanceKm: 15,
    });
    expect(avoided.estimatedAvoidedKg).toBe(2.468);
  });

  it("selects CEA electricity grid factor by Indian financial year and rejects uncovered dates", () => {
    // FY 2024-25 (2024-04-01 to 2025-03-31): 0.710 kg CO2/kWh
    const fy2425 = calculateEnergySavingImpact({
      kwhSaved: 10,
      date: "2025-03-31",
    });
    expect(fy2425.estimatedAvoidedKg).toBe(7.1);
    expect(fy2425.factorSnapshot.metricUnit).toBe("kg CO2");
    expect(fy2425.factorSnapshot.primaryFactorId).toBe(
      "india_grid_kwh_fy24_25",
    );
    expect(fy2425.factorSnapshot.primaryFactorValue).toBe(0.71);

    // FY 2025-26 (2025-04-01 to 2026-03-31): 0.675 kg CO2/kWh
    const fy2526 = calculateEnergySavingImpact({
      kwhSaved: 10,
      date: "2025-04-01",
    });
    expect(fy2526.estimatedAvoidedKg).toBe(6.75);
    expect(fy2526.factorSnapshot.metricUnit).toBe("kg CO2");
    expect(fy2526.factorSnapshot.primaryFactorId).toBe(
      "india_grid_kwh_fy25_26",
    );
    expect(fy2526.factorSnapshot.primaryFactorValue).toBe(0.675);

    // Uncovered dates must fail explicitly rather than silently using another year's factor
    expect(() =>
      calculateEnergySavingImpact({ kwhSaved: 10, date: "2024-03-31" }),
    ).toThrow(/No published CEA grid emission factor/);
    expect(() =>
      calculateEnergySavingImpact({ kwhSaved: 10, date: "2026-04-01" }),
    ).toThrow(/No published CEA grid emission factor/);

    expect(getIndiaGridFactorCoverageStatus("2025-11-27")).toBe("covered");
    expect(getIndiaGridFactorCoverageStatus("2024-03-31")).toBe(
      "before_coverage",
    );
    expect(getIndiaGridFactorCoverageStatus("2026-04-01")).toBe(
      "after_coverage",
    );
    expect(getIndiaGridFactorCoverageStatus("not-a-date")).toBe("invalid_date");
  });

  it("rejects negative, zero, NaN, Infinity, and excessive values", () => {
    expect(() =>
      calculatePublicTransportImpact({
        mode: "bus",
        distanceKm: -5,
        passengers: 1,
      }),
    ).toThrow();
    expect(() =>
      calculatePublicTransportImpact({
        mode: "bus",
        distanceKm: Number.NaN,
        passengers: 1,
      }),
    ).toThrow();
    expect(() =>
      calculateCarpoolImpact({
        vehicleType: "average_car",
        distanceKm: 10,
        occupants: 1,
      }),
    ).toThrow();
    expect(() =>
      calculateAvoidedTripImpact({
        vehicleType: "average_car",
        distanceKm: 5000,
      }),
    ).toThrow();
    expect(() =>
      calculateEnergySavingImpact({
        kwhSaved: Number.POSITIVE_INFINITY,
        date: "2025-11-27",
      }),
    ).toThrow();
    expect(() =>
      calculateEnergySavingImpact({ kwhSaved: 0, date: "2025-11-27" }),
    ).toThrow();
  });
});

describe("summaries and duplicate prevention", () => {
  it("separates CO2e transport totals from CO2-only electricity totals across day and week", () => {
    const energySnap = calculateEnergySavingImpact({
      kwhSaved: 1,
      date: "2025-11-27",
    }).factorSnapshot;
    const carpoolSnap = calculateCarpoolImpact({
      vehicleType: "average_car",
      distanceKm: 10,
      occupants: 2,
    }).factorSnapshot;

    const records: ImpactRecord[] = [
      {
        id: "1",
        activityType: "energy_saving",
        metricUnit: "kg CO2",
        date: "2026-11-27", // Friday (today)
        estimatedAvoidedKg: 2.5,
        summary: "today energy",
        details: { kwhSaved: 3.5 },
        factorSnapshot: energySnap,
        createdAt: "2026-11-27T10:00:00.000Z",
      },
      {
        id: "2",
        activityType: "energy_saving",
        metricUnit: "kg CO2",
        date: "2026-11-24", // Tuesday (same week)
        estimatedAvoidedKg: 1.5,
        summary: "this week energy",
        details: { kwhSaved: 2.1 },
        factorSnapshot: energySnap,
        createdAt: "2026-11-24T10:00:00.000Z",
      },
      {
        id: "3",
        activityType: "carpool",
        metricUnit: "kg CO2e",
        date: "2026-11-27", // Friday (today)
        estimatedAvoidedKg: 3.3,
        summary: "today carpool",
        details: { vehicleType: "average_car", distanceKm: 20, occupants: 2 },
        factorSnapshot: carpoolSnap,
        createdAt: "2026-11-27T11:00:00.000Z",
      },
      {
        id: "4",
        activityType: "carpool",
        metricUnit: "kg CO2e",
        date: "2026-11-22", // Previous Sunday (outside Mon-Sun week)
        estimatedAvoidedKg: 10.0,
        summary: "last week carpool",
        details: { vehicleType: "average_car", distanceKm: 60, occupants: 2 },
        factorSnapshot: carpoolSnap,
        createdAt: "2026-11-22T10:00:00.000Z",
      },
    ];

    expect(computeImpactSummaries(records, "2026-11-27")).toEqual({
      transportTotalKgCo2e: 13.3,
      transportDailyKgCo2e: 3.3,
      transportWeeklyKgCo2e: 3.3,
      energyTotalKgCo2: 4,
      energyDailyKgCo2: 2.5,
      energyWeeklyKgCo2: 4,
      recordCount: 4,
    });

    expect(
      isDuplicateImpactRecord(records, {
        activityType: "energy_saving",
        date: "2026-11-27",
        details: { kwhSaved: 3.5 },
      }),
    ).toBe(true);

    expect(
      isDuplicateImpactRecord(records, {
        activityType: "energy_saving",
        date: "2026-11-28",
        details: { kwhSaved: 3.5 },
      }),
    ).toBe(false);
  });
});
