export const IMPACT_FACTOR_SET_VERSION = "2024-2025.v2";

export type EmissionFactor = {
  readonly id: string;
  readonly name: string;
  readonly value: number;
  readonly unit:
    "kg CO2e / vehicle-km" | "kg CO2e / passenger-km" | "kg CO2 / kWh";
  readonly geography: string;
  readonly sourceOrganization: string;
  readonly sourceReference: string;
  readonly year: number;
  readonly boundary: string;
  readonly assumptions: string;
  readonly uncertaintyNote: string;
};

export const EMISSION_FACTORS = {
  average_car_vkm: {
    id: "average_car_vkm",
    name: "Average passenger car (unknown fuel)",
    value: 0.16591,
    unit: "kg CO2e / vehicle-km",
    geography: "UK fleet average (used as international reference proxy)",
    sourceOrganization:
      "UK Department for Energy Security and Net Zero (DESNZ) / DEFRA",
    sourceReference:
      "Greenhouse gas reporting: conversion factors 2024 (Passenger vehicles)",
    year: 2024,
    boundary: "Direct tailpipe (Tank-to-Wheel)",
    assumptions:
      "UK average passenger car across fuel types; used as a documented proxy where local Indian fleet-wide CO2e/km factors are not bundled.",
    uncertaintyNote:
      "Actual vehicle emissions vary with engine size, fuel type, congestion, and driving style.",
  },
  average_petrol_car_vkm: {
    id: "average_petrol_car_vkm",
    name: "Average petrol passenger car",
    value: 0.1645,
    unit: "kg CO2e / vehicle-km",
    geography: "UK fleet average (used as international reference proxy)",
    sourceOrganization:
      "UK Department for Energy Security and Net Zero (DESNZ) / DEFRA",
    sourceReference:
      "Greenhouse gas reporting: conversion factors 2024 (Passenger vehicles)",
    year: 2024,
    boundary: "Direct tailpipe (Tank-to-Wheel)",
    assumptions:
      "UK average petrol passenger car; excludes upstream Well-to-Tank fuel production emissions.",
    uncertaintyNote:
      "Varies with vehicle age, engine displacement, and urban stop-and-go traffic.",
  },
  local_bus_pkm: {
    id: "local_bus_pkm",
    name: "Average local bus",
    value: 0.10846,
    unit: "kg CO2e / passenger-km",
    geography: "UK fleet average (used as international reference proxy)",
    sourceOrganization:
      "UK Department for Energy Security and Net Zero (DESNZ) / DEFRA",
    sourceReference:
      "Greenhouse gas reporting: conversion factors 2024 (Business travel - land, Scope 3)",
    year: 2024,
    boundary: "Direct tailpipe (Tank-to-Wheel), per passenger-km",
    assumptions:
      "Uses 2024 DESNZ average local bus occupancy (0.10846 kg CO2e/passenger-km); excludes upstream Well-to-Tank emissions.",
    uncertaintyNote:
      "Per-passenger emissions depend strongly on actual bus load factor.",
  },
  national_rail_pkm: {
    id: "national_rail_pkm",
    name: "Rail / suburban train",
    value: 0.03546,
    unit: "kg CO2e / passenger-km",
    geography: "UK rail average (used as international reference proxy)",
    sourceOrganization:
      "UK Department for Energy Security and Net Zero (DESNZ) / DEFRA",
    sourceReference:
      "Greenhouse gas reporting: conversion factors 2024 (Business travel - land)",
    year: 2024,
    boundary: "Direct operational emissions, per passenger-km",
    assumptions:
      "Uses average rail occupancy embedded in the DESNZ 2024 factor.",
    uncertaintyNote:
      "Local electric vs diesel traction mix affects real-world emissions.",
  },
  light_rail_metro_pkm: {
    id: "light_rail_metro_pkm",
    name: "Metro / light rail / tram",
    value: 0.0286,
    unit: "kg CO2e / passenger-km",
    geography: "UK light rail average (used as international reference proxy)",
    sourceOrganization:
      "UK Department for Energy Security and Net Zero (DESNZ) / DEFRA",
    sourceReference:
      "Greenhouse gas reporting: conversion factors 2024 (Business travel - land)",
    year: 2024,
    boundary: "Direct operational emissions, per passenger-km",
    assumptions:
      "Uses average light-rail occupancy embedded in the DESNZ 2024 factor.",
    uncertaintyNote:
      "Actual metro emissions depend on local electricity grid carbon intensity.",
  },
  india_grid_kwh_fy24_25: {
    id: "india_grid_kwh_fy24_25",
    name: "All-India weighted average electricity grid (FY 2024–25)",
    value: 0.71,
    unit: "kg CO2 / kWh",
    geography: "India (National Grid)",
    sourceOrganization:
      "Central Electricity Authority (CEA), Ministry of Power",
    sourceReference:
      "CO2 Baseline Database for the Indian Power Sector, Version 21.0 / 22.0 (FY 2024–25)",
    year: 2025,
    boundary:
      "Direct generation CO2 (excludes transmission & distribution losses)",
    assumptions:
      "Applies the All-India weighted average grid factor (0.710 t CO2/MWh = 0.710 kg CO2/kWh) for FY 2024–25 (2024-04-01 to 2025-03-31).",
    uncertaintyNote:
      "Marginal time-of-day generation mix and state-level grid intensity can differ from the annual national average.",
  },
  india_grid_kwh_fy25_26: {
    id: "india_grid_kwh_fy25_26",
    name: "All-India weighted average electricity grid (FY 2025–26)",
    value: 0.675,
    unit: "kg CO2 / kWh",
    geography: "India (National Grid)",
    sourceOrganization:
      "Central Electricity Authority (CEA), Ministry of Power",
    sourceReference:
      "CO2 Baseline Database for the Indian Power Sector, Version 22.0 (published August 2026, FY 2025–26)",
    year: 2026,
    boundary:
      "Direct generation CO2 (excludes transmission & distribution losses)",
    assumptions:
      "Applies the All-India weighted average grid factor (0.675 t CO2/MWh = 0.675 kg CO2/kWh) for FY 2025–26 (2025-04-01 to 2026-03-31).",
    uncertaintyNote:
      "Marginal time-of-day generation mix and state-level grid intensity can differ from the annual national average.",
  },
} as const satisfies Record<string, EmissionFactor>;

export type EmissionFactorId = keyof typeof EMISSION_FACTORS;

export const CEA_FACTOR_COVERAGE_START = "2024-04-01";
export const CEA_FACTOR_COVERAGE_END = "2026-03-31";

export type IndiaGridCoverageStatus =
  "covered" | "before_coverage" | "after_coverage" | "invalid_date";

export function resolveIndiaGridFactorForDate(
  isoDate: string,
): EmissionFactor | null {
  if (isoDate >= "2024-04-01" && isoDate <= "2025-03-31") {
    return EMISSION_FACTORS.india_grid_kwh_fy24_25;
  }
  if (isoDate >= "2025-04-01" && isoDate <= "2026-03-31") {
    return EMISSION_FACTORS.india_grid_kwh_fy25_26;
  }
  return null;
}

export function getIndiaGridFactorCoverageStatus(
  isoDate: string,
): IndiaGridCoverageStatus {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return "invalid_date";
  }
  if (resolveIndiaGridFactorForDate(isoDate) !== null) {
    return "covered";
  }
  return isoDate > CEA_FACTOR_COVERAGE_END
    ? "after_coverage"
    : "before_coverage";
}
