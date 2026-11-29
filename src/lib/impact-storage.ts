import {
  IMPACT_ACTIVITIES,
  isValidIsoDate,
  TRANSIT_MODES,
  VEHICLE_TYPES,
  type ImpactRecord,
} from "@/lib/impact-calculator";
import { STORAGE_KEYS } from "@/lib/storage";

type StoredImpactEnvelope = {
  version: 1;
  records: ImpactRecord[];
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isValidImpactRecord(value: unknown): value is ImpactRecord {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;

  if (typeof item.id !== "string" || item.id.length === 0) return false;
  if (
    typeof item.activityType !== "string" ||
    !(IMPACT_ACTIVITIES as readonly string[]).includes(item.activityType)
  ) {
    return false;
  }
  if (
    item.metricUnit !== undefined &&
    item.metricUnit !== "kg CO2e" &&
    item.metricUnit !== "kg CO2"
  ) {
    return false;
  }
  if (typeof item.date !== "string" || !isValidIsoDate(item.date)) return false;
  if (!isFiniteNumber(item.estimatedAvoidedKg)) return false;
  if (item.activityType !== "public_transport" && item.estimatedAvoidedKg < 0) {
    return false;
  }
  if (typeof item.summary !== "string" || item.summary.length === 0) {
    return false;
  }
  if (typeof item.details !== "object" || item.details === null) return false;
  const details = item.details as Record<string, unknown>;
  if (
    details.transitMode !== undefined &&
    (typeof details.transitMode !== "string" ||
      !(TRANSIT_MODES as readonly string[]).includes(details.transitMode))
  ) {
    return false;
  }
  if (
    details.vehicleType !== undefined &&
    (typeof details.vehicleType !== "string" ||
      !(VEHICLE_TYPES as readonly string[]).includes(details.vehicleType))
  ) {
    return false;
  }

  if (typeof item.factorSnapshot !== "object" || item.factorSnapshot === null) {
    return false;
  }
  const snap = item.factorSnapshot as Record<string, unknown>;
  if (
    typeof snap.factorSetVersion !== "string" ||
    typeof snap.primaryFactorId !== "string" ||
    !isFiniteNonNegative(snap.primaryFactorValue) ||
    typeof snap.primaryFactorUnit !== "string" ||
    typeof snap.sourceSummary !== "string" ||
    typeof snap.assumptions !== "string"
  ) {
    return false;
  }

  return typeof item.createdAt === "string";
}

export function parseStoredImpactHistory(raw: string | null): {
  records: ImpactRecord[];
  recoveredFromCorruption: boolean;
} {
  if (!raw) {
    return { records: [], recoveredFromCorruption: false };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { records: [], recoveredFromCorruption: true };
    }

    const envelope = parsed as Record<string, unknown>;
    if (envelope.version !== 1 || !Array.isArray(envelope.records)) {
      return { records: [], recoveredFromCorruption: true };
    }

    const validRecords: ImpactRecord[] = [];
    let droppedAny = false;
    for (const item of envelope.records) {
      if (isValidImpactRecord(item)) {
        validRecords.push(item);
      } else {
        droppedAny = true;
      }
    }

    return {
      records: validRecords,
      recoveredFromCorruption: droppedAny,
    };
  } catch {
    return { records: [], recoveredFromCorruption: true };
  }
}

export function loadImpactHistory(): {
  records: ImpactRecord[];
  recoveredFromCorruption: boolean;
} {
  if (typeof window === "undefined") {
    return { records: [], recoveredFromCorruption: false };
  }
  try {
    return parseStoredImpactHistory(
      window.localStorage.getItem(STORAGE_KEYS.impact),
    );
  } catch {
    return { records: [], recoveredFromCorruption: false };
  }
}

export function saveImpactHistory(records: ImpactRecord[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    const envelope: StoredImpactEnvelope = {
      version: 1,
      records,
    };
    window.localStorage.setItem(STORAGE_KEYS.impact, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

export function clearImpactHistory(): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.impact);
    return true;
  } catch {
    return false;
  }
}
