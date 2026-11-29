import {
  EMISSION_FACTORS,
  IMPACT_FACTOR_SET_VERSION,
  resolveIndiaGridFactorForDate,
  type EmissionFactorId,
} from "@/lib/impact-factors";

export const IMPACT_ACTIVITIES = [
  "public_transport",
  "carpool",
  "avoided_trip",
  "energy_saving",
] as const;

export type ImpactActivityType = (typeof IMPACT_ACTIVITIES)[number];

export const TRANSIT_MODES = ["bus", "metro_light_rail", "rail"] as const;

export type TransitMode = (typeof TRANSIT_MODES)[number];

export const VEHICLE_TYPES = ["average_car", "average_petrol_car"] as const;

export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const ACTIVITY_LABELS: Record<ImpactActivityType, string> = {
  public_transport: "Public transport",
  carpool: "Carpooling",
  avoided_trip: "Genuinely avoided vehicle trip",
  energy_saving: "Energy-saving action",
};

export const TRANSIT_MODE_LABELS: Record<TransitMode, string> = {
  bus: "Local bus",
  metro_light_rail: "Metro / light rail",
  rail: "Suburban / national rail",
};

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  average_car: "Average passenger car",
  average_petrol_car: "Average petrol car",
};

export const MAX_DISTANCE_KM = 2000;
export const MAX_PASSENGERS = 10;
export const MAX_CARPOOL_OCCUPANTS = 8;
export const MAX_KWH_SAVED = 500;

export type ImpactMetricUnit = "kg CO2e" | "kg CO2";

export type ImpactFactorSnapshot = {
  factorSetVersion: string;
  metricUnit: ImpactMetricUnit;
  primaryFactorId: EmissionFactorId;
  primaryFactorValue: number;
  primaryFactorUnit: string;
  baselineFactorId?: EmissionFactorId;
  baselineFactorValue?: number;
  sourceSummary: string;
  assumptions: string;
};

export type ImpactRecord = {
  id: string;
  activityType: ImpactActivityType;
  metricUnit: ImpactMetricUnit;
  date: string;
  estimatedAvoidedKg: number;
  summary: string;
  details: {
    distanceKm?: number;
    passengers?: number;
    occupants?: number;
    transitMode?: TransitMode;
    vehicleType?: VehicleType;
    kwhSaved?: number;
    note?: string;
  };
  factorSnapshot: ImpactFactorSnapshot;
  createdAt: string;
};

export type ImpactSummaries = {
  transportTotalKgCo2e: number;
  transportDailyKgCo2e: number;
  transportWeeklyKgCo2e: number;
  energyTotalKgCo2: number;
  energyDailyKgCo2: number;
  energyWeeklyKgCo2: number;
  recordCount: number;
};

export function roundKg(value: number, decimals = 3): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function gramsToKg(grams: number): number {
  return roundKg(grams / 1000, 6);
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function getLocalIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getMondayToSundayBounds(isoDate: string): {
  start: string;
  end: string;
} {
  const [y = 1970, m = 1, d = 1] = isoDate.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = target.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(target);
  monday.setUTCDate(target.getUTCDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10),
  };
}

function resolveTransitFactorId(mode: TransitMode): EmissionFactorId {
  switch (mode) {
    case "bus":
      return "local_bus_pkm";
    case "metro_light_rail":
      return "light_rail_metro_pkm";
    case "rail":
      return "national_rail_pkm";
  }
}

function resolveVehicleFactorId(vehicleType: VehicleType): EmissionFactorId {
  return vehicleType === "average_petrol_car"
    ? "average_petrol_car_vkm"
    : "average_car_vkm";
}

export function calculatePublicTransportImpact(input: {
  mode: TransitMode;
  distanceKm: number;
  passengers: number;
}): {
  estimatedAvoidedKg: number;
  factorSnapshot: ImpactFactorSnapshot;
} {
  if (
    !Number.isFinite(input.distanceKm) ||
    input.distanceKm <= 0 ||
    input.distanceKm > MAX_DISTANCE_KM
  ) {
    throw new Error(`Distance must be between 0 and ${MAX_DISTANCE_KM} km.`);
  }
  if (
    !Number.isInteger(input.passengers) ||
    input.passengers < 1 ||
    input.passengers > MAX_PASSENGERS
  ) {
    throw new Error(
      `Passengers must be a whole number between 1 and ${MAX_PASSENGERS}.`,
    );
  }

  const transitFactor = EMISSION_FACTORS[resolveTransitFactorId(input.mode)];
  const baselineCar = EMISSION_FACTORS.average_car_vkm;

  // ASSUMPTION: Single-occupant private car baseline (1 passenger per vehicle)
  // so vehicle-km converts 1:1 to baseline passenger-km.
  // Do not clamp negative net savings to zero; report signed net change honestly.
  const perPkmAvoided = baselineCar.value - transitFactor.value;
  const estimatedAvoidedKg = roundKg(
    input.distanceKm * input.passengers * perPkmAvoided,
    3,
  );

  return {
    estimatedAvoidedKg,
    factorSnapshot: {
      factorSetVersion: IMPACT_FACTOR_SET_VERSION,
      metricUnit: "kg CO2e",
      primaryFactorId: transitFactor.id,
      primaryFactorValue: transitFactor.value,
      primaryFactorUnit: transitFactor.unit,
      baselineFactorId: baselineCar.id,
      baselineFactorValue: baselineCar.value,
      sourceSummary: `${transitFactor.sourceOrganization} (${transitFactor.year})`,
      assumptions:
        "ASSUMPTION: Compares transit per passenger-km against a single-occupant private car baseline (1.0 passenger/vehicle). Not every transit trip replaces a private car journey.",
    },
  };
}

export function calculateCarpoolImpact(input: {
  vehicleType: VehicleType;
  distanceKm: number;
  occupants: number;
}): {
  estimatedAvoidedKg: number;
  factorSnapshot: ImpactFactorSnapshot;
} {
  if (
    !Number.isFinite(input.distanceKm) ||
    input.distanceKm <= 0 ||
    input.distanceKm > MAX_DISTANCE_KM
  ) {
    throw new Error(`Distance must be between 0 and ${MAX_DISTANCE_KM} km.`);
  }
  if (
    !Number.isInteger(input.occupants) ||
    input.occupants < 2 ||
    input.occupants > MAX_CARPOOL_OCCUPANTS
  ) {
    throw new Error(
      `Carpool occupants must be a whole number between 2 and ${MAX_CARPOOL_OCCUPANTS}.`,
    );
  }

  const vehicleFactor =
    EMISSION_FACTORS[resolveVehicleFactorId(input.vehicleType)];

  // Baseline = distance * factor * occupants; Alternative = distance * factor * 1
  const avoidedVehicles = input.occupants - 1;
  const estimatedAvoidedKg = roundKg(
    input.distanceKm * vehicleFactor.value * avoidedVehicles,
    3,
  );

  return {
    estimatedAvoidedKg,
    factorSnapshot: {
      factorSetVersion: IMPACT_FACTOR_SET_VERSION,
      metricUnit: "kg CO2e",
      primaryFactorId: vehicleFactor.id,
      primaryFactorValue: vehicleFactor.value,
      primaryFactorUnit: vehicleFactor.unit,
      sourceSummary: `${vehicleFactor.sourceOrganization} (${vehicleFactor.year})`,
      assumptions:
        "ASSUMPTION: Assumes each additional carpool occupant would otherwise have driven the same distance in a separate vehicle.",
    },
  };
}

export function calculateAvoidedTripImpact(input: {
  vehicleType: VehicleType;
  distanceKm: number;
}): {
  estimatedAvoidedKg: number;
  factorSnapshot: ImpactFactorSnapshot;
} {
  if (
    !Number.isFinite(input.distanceKm) ||
    input.distanceKm <= 0 ||
    input.distanceKm > MAX_DISTANCE_KM
  ) {
    throw new Error(`Distance must be between 0 and ${MAX_DISTANCE_KM} km.`);
  }

  const vehicleFactor =
    EMISSION_FACTORS[resolveVehicleFactorId(input.vehicleType)];
  const estimatedAvoidedKg = roundKg(input.distanceKm * vehicleFactor.value, 3);

  return {
    estimatedAvoidedKg,
    factorSnapshot: {
      factorSetVersion: IMPACT_FACTOR_SET_VERSION,
      metricUnit: "kg CO2e",
      primaryFactorId: vehicleFactor.id,
      primaryFactorValue: vehicleFactor.value,
      primaryFactorUnit: vehicleFactor.unit,
      sourceSummary: `${vehicleFactor.sourceOrganization} (${vehicleFactor.year})`,
      assumptions:
        "Applies only to trips genuinely avoided (not shifted to another time or mode).",
    },
  };
}

export function calculateEnergySavingImpact(input: {
  kwhSaved: number;
  date: string;
}): {
  estimatedAvoidedKg: number;
  factorSnapshot: ImpactFactorSnapshot;
} {
  if (
    !Number.isFinite(input.kwhSaved) ||
    input.kwhSaved <= 0 ||
    input.kwhSaved > MAX_KWH_SAVED
  ) {
    throw new Error(
      `Electricity saved must be between 0 and ${MAX_KWH_SAVED} kWh.`,
    );
  }
  if (!isValidIsoDate(input.date)) {
    throw new Error("Select a valid calendar date in YYYY-MM-DD format.");
  }

  const gridFactor = resolveIndiaGridFactorForDate(input.date);
  if (!gridFactor) {
    throw new Error(
      `No published CEA grid emission factor is available for ${input.date}. Published factors cover FY 2024–25 (2024-04-01 to 2025-03-31) and FY 2025–26 (2025-04-01 to 2026-03-31).`,
    );
  }

  const estimatedAvoidedKg = roundKg(input.kwhSaved * gridFactor.value, 3);

  return {
    estimatedAvoidedKg,
    factorSnapshot: {
      factorSetVersion: IMPACT_FACTOR_SET_VERSION,
      metricUnit: "kg CO2",
      primaryFactorId: gridFactor.id as EmissionFactorId,
      primaryFactorValue: gridFactor.value,
      primaryFactorUnit: gridFactor.unit,
      sourceSummary: `${gridFactor.sourceOrganization} (${gridFactor.year})`,
      assumptions: gridFactor.assumptions,
    },
  };
}

export function isDuplicateImpactRecord(
  existing: readonly ImpactRecord[],
  candidate: Pick<ImpactRecord, "activityType" | "date" | "details">,
): boolean {
  return existing.some(
    (record) =>
      record.activityType === candidate.activityType &&
      record.date === candidate.date &&
      record.details.distanceKm === candidate.details.distanceKm &&
      record.details.passengers === candidate.details.passengers &&
      record.details.occupants === candidate.details.occupants &&
      record.details.transitMode === candidate.details.transitMode &&
      record.details.vehicleType === candidate.details.vehicleType &&
      record.details.kwhSaved === candidate.details.kwhSaved,
  );
}

export function resolveRecordMetricUnit(
  record: Pick<ImpactRecord, "activityType" | "metricUnit">,
): ImpactMetricUnit {
  if (record.metricUnit === "kg CO2" || record.metricUnit === "kg CO2e") {
    return record.metricUnit;
  }
  return record.activityType === "energy_saving" ? "kg CO2" : "kg CO2e";
}

export function computeImpactSummaries(
  records: readonly ImpactRecord[],
  todayIsoDate: string = getLocalIsoDate(),
): ImpactSummaries {
  const { start, end } = getMondayToSundayBounds(todayIsoDate);
  let transportTotal = 0;
  let transportDaily = 0;
  let transportWeekly = 0;
  let energyTotal = 0;
  let energyDaily = 0;
  let energyWeekly = 0;

  for (const record of records) {
    if (!Number.isFinite(record.estimatedAvoidedKg)) continue;
    const unit = resolveRecordMetricUnit(record);
    const isToday = record.date === todayIsoDate;
    const isThisWeek = record.date >= start && record.date <= end;

    if (unit === "kg CO2") {
      energyTotal += record.estimatedAvoidedKg;
      if (isToday) energyDaily += record.estimatedAvoidedKg;
      if (isThisWeek) energyWeekly += record.estimatedAvoidedKg;
    } else {
      transportTotal += record.estimatedAvoidedKg;
      if (isToday) transportDaily += record.estimatedAvoidedKg;
      if (isThisWeek) transportWeekly += record.estimatedAvoidedKg;
    }
  }

  return {
    transportTotalKgCo2e: roundKg(transportTotal, 2),
    transportDailyKgCo2e: roundKg(transportDaily, 2),
    transportWeeklyKgCo2e: roundKg(transportWeekly, 2),
    energyTotalKgCo2: roundKg(energyTotal, 2),
    energyDailyKgCo2: roundKg(energyDaily, 2),
    energyWeeklyKgCo2: roundKg(energyWeekly, 2),
    recordCount: records.length,
  };
}
