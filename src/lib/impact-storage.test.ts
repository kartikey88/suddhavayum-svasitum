import { describe, expect, it } from "vitest";
import { calculateEnergySavingImpact } from "./impact-calculator";
import { parseStoredImpactHistory } from "./impact-storage";

describe("parseStoredImpactHistory", () => {
  it("parses valid stored records and preserves historical factor snapshots", () => {
    const snap = calculateEnergySavingImpact({
      kwhSaved: 2,
      date: "2025-02-15",
    }).factorSnapshot;
    const historicalRecord = {
      id: "rec-1",
      activityType: "energy_saving",
      date: "2026-11-27",
      estimatedAvoidedKg: 1.42,
      summary: "2 kWh saved",
      details: { kwhSaved: 2 },
      factorSnapshot: {
        ...snap,
        factorSetVersion: "2023.v0",
        primaryFactorValue: 0.71,
      },
      createdAt: "2026-11-27T10:00:00.000Z",
    };

    const result = parseStoredImpactHistory(
      JSON.stringify({ version: 1, records: [historicalRecord] }),
    );
    expect(result.recoveredFromCorruption).toBe(false);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]?.factorSnapshot.factorSetVersion).toBe("2023.v0");
  });

  it("recovers gracefully from corrupt JSON, wrong version, or invalid records", () => {
    expect(parseStoredImpactHistory(null)).toEqual({
      records: [],
      recoveredFromCorruption: false,
    });
    expect(parseStoredImpactHistory("{bad-json")).toEqual({
      records: [],
      recoveredFromCorruption: true,
    });
    expect(
      parseStoredImpactHistory(JSON.stringify({ version: 2, records: [] })),
    ).toEqual({
      records: [],
      recoveredFromCorruption: true,
    });

    const snap = calculateEnergySavingImpact({
      kwhSaved: 1,
      date: "2025-02-15",
    }).factorSnapshot;
    const mixed = parseStoredImpactHistory(
      JSON.stringify({
        version: 1,
        records: [
          { id: "bad", activityType: "unknown" },
          {
            id: "good",
            activityType: "energy_saving",
            date: "2026-11-27",
            estimatedAvoidedKg: 0.71,
            summary: "1 kWh saved",
            details: { kwhSaved: 1 },
            factorSnapshot: snap,
            createdAt: "2026-11-27T10:00:00.000Z",
          },
        ],
      }),
    );
    expect(mixed.recoveredFromCorruption).toBe(true);
    expect(mixed.records).toHaveLength(1);
    expect(mixed.records[0]?.id).toBe("good");
  });
});
