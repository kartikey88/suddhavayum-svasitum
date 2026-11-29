"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { Card } from "@/components/card";
import { StatusMessage } from "@/components/status-message";
import {
  ACTIVITY_LABELS,
  calculateAvoidedTripImpact,
  calculateCarpoolImpact,
  calculateEnergySavingImpact,
  calculatePublicTransportImpact,
  computeImpactSummaries,
  getLocalIsoDate,
  IMPACT_ACTIVITIES,
  isDuplicateImpactRecord,
  isValidIsoDate,
  MAX_CARPOOL_OCCUPANTS,
  MAX_DISTANCE_KM,
  MAX_KWH_SAVED,
  MAX_PASSENGERS,
  resolveRecordMetricUnit,
  TRANSIT_MODES,
  TRANSIT_MODE_LABELS,
  VEHICLE_TYPES,
  VEHICLE_TYPE_LABELS,
  type ImpactActivityType,
  type ImpactRecord,
  type TransitMode,
  type VehicleType,
} from "@/lib/impact-calculator";
import {
  CEA_FACTOR_COVERAGE_END,
  CEA_FACTOR_COVERAGE_START,
  EMISSION_FACTORS,
  getIndiaGridFactorCoverageStatus,
  resolveIndiaGridFactorForDate,
} from "@/lib/impact-factors";
import {
  clearImpactHistory,
  parseStoredImpactHistory,
  saveImpactHistory,
} from "@/lib/impact-storage";
import { STORAGE_KEYS } from "@/lib/storage";

const ENERGY_ACTION_NOTES = [
  "Switched off unused cooling or appliances",
  "Reduced water-heater runtime",
  "Used natural daylight instead of artificial lighting",
  "Other measured electricity reduction",
] as const;

const STORAGE_CHANGE_EVENT = "suddhavayum-impact-change";

function subscribeToImpactStorage(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(STORAGE_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(STORAGE_CHANGE_EVENT, onStoreChange);
  };
}

function notifyImpactStorageChanged(): void {
  window.dispatchEvent(new Event(STORAGE_CHANGE_EVENT));
}

function getClientImpactRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.impact);
  } catch {
    return null;
  }
}

function getServerImpactRaw(): undefined {
  return undefined;
}

export function ImpactTracker() {
  const rawImpact = useSyncExternalStore<string | null | undefined>(
    subscribeToImpactStorage,
    getClientImpactRaw,
    getServerImpactRaw,
  );

  const parsedHistory = useMemo(
    () =>
      rawImpact === undefined
        ? { records: [], recoveredFromCorruption: false }
        : parseStoredImpactHistory(rawImpact),
    [rawImpact],
  );

  const todayIso = getLocalIsoDate();
  const summaries = useMemo(
    () => computeImpactSummaries(parsedHistory.records, todayIso),
    [parsedHistory.records, todayIso],
  );

  const [activityType, setActivityType] =
    useState<ImpactActivityType>("public_transport");
  const [date, setDate] = useState(todayIso);
  const [transitMode, setTransitMode] = useState<TransitMode>("bus");
  const [vehicleType, setVehicleType] = useState<VehicleType>("average_car");
  const [distanceKm, setDistanceKm] = useState("10");
  const [passengers, setPassengers] = useState("1");
  const [occupants, setOccupants] = useState("2");
  const [kwhSaved, setKwhSaved] = useState("2");
  const [energyNote, setEnergyNote] = useState<string>(ENERGY_ACTION_NOTES[0]);
  const [confirmAvoidedTrip, setConfirmAvoidedTrip] = useState(false);

  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [status, setStatus] = useState<{
    variant: "info" | "warning" | "success" | "error";
    title: string;
    message: string;
  } | null>(null);

  if (rawImpact === undefined) {
    return (
      <StatusMessage variant="info" title="Loading impact history">
        Reading locally stored activity records…
      </StatusMessage>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);

    if (!isValidIsoDate(date)) {
      setStatus({
        variant: "error",
        title: "Invalid date",
        message: "Select a valid calendar date in YYYY-MM-DD format.",
      });
      return;
    }

    try {
      let estimatedAvoidedKg = 0;
      let factorSnapshot: ImpactRecord["factorSnapshot"];
      let summary = "";
      let details: ImpactRecord["details"] = {};

      if (activityType === "public_transport") {
        const dist = Number(distanceKm);
        const pax = Number(passengers);
        const result = calculatePublicTransportImpact({
          mode: transitMode,
          distanceKm: dist,
          passengers: pax,
        });
        estimatedAvoidedKg = result.estimatedAvoidedKg;
        factorSnapshot = result.factorSnapshot;
        summary = `${TRANSIT_MODE_LABELS[transitMode]} · ${dist} km · ${pax} passenger${pax === 1 ? "" : "s"}`;
        details = {
          transitMode,
          distanceKm: dist,
          passengers: pax,
        };
      } else if (activityType === "carpool") {
        const dist = Number(distanceKm);
        const occ = Number(occupants);
        const result = calculateCarpoolImpact({
          vehicleType,
          distanceKm: dist,
          occupants: occ,
        });
        estimatedAvoidedKg = result.estimatedAvoidedKg;
        factorSnapshot = result.factorSnapshot;
        summary = `Carpool (${VEHICLE_TYPE_LABELS[vehicleType]}) · ${dist} km · ${occ} occupants`;
        details = {
          vehicleType,
          distanceKm: dist,
          occupants: occ,
        };
      } else if (activityType === "avoided_trip") {
        if (!confirmAvoidedTrip) {
          setStatus({
            variant: "error",
            title: "Confirmation required",
            message:
              "Confirm that this trip was genuinely avoided and not shifted to another time.",
          });
          return;
        }
        const dist = Number(distanceKm);
        const result = calculateAvoidedTripImpact({
          vehicleType,
          distanceKm: dist,
        });
        estimatedAvoidedKg = result.estimatedAvoidedKg;
        factorSnapshot = result.factorSnapshot;
        summary = `Avoided trip (${VEHICLE_TYPE_LABELS[vehicleType]}) · ${dist} km`;
        details = {
          vehicleType,
          distanceKm: dist,
        };
      } else {
        if (resolveIndiaGridFactorForDate(date) === null) {
          const coverage = getIndiaGridFactorCoverageStatus(date);
          setStatus({
            variant: "warning",
            title: "CEA factor coverage unavailable",
            message:
              coverage === "after_coverage"
                ? `Bundled CEA electricity grid factors currently cover ${CEA_FACTOR_COVERAGE_START} through ${CEA_FACTOR_COVERAGE_END}. Newer dates cannot be logged until an official CEA factor is published and bundled; existing historical records remain unchanged.`
                : `Bundled CEA electricity grid factors cover ${CEA_FACTOR_COVERAGE_START} through ${CEA_FACTOR_COVERAGE_END}. Select a date in a covered financial year.`,
          });
          return;
        }
        const kwh = Number(kwhSaved);
        const result = calculateEnergySavingImpact({ kwhSaved: kwh, date });
        estimatedAvoidedKg = result.estimatedAvoidedKg;
        factorSnapshot = result.factorSnapshot;
        summary = `${kwh} kWh saved · ${energyNote}`;
        details = {
          kwhSaved: kwh,
          note: energyNote,
        };
      }

      if (
        isDuplicateImpactRecord(parsedHistory.records, {
          activityType,
          date,
          details,
        })
      ) {
        setStatus({
          variant: "error",
          title: "Duplicate entry prevented",
          message:
            "An identical activity record for this date already exists in your history.",
        });
        return;
      }

      const newRecord: ImpactRecord = {
        id: crypto.randomUUID(),
        activityType,
        metricUnit: factorSnapshot.metricUnit,
        date,
        estimatedAvoidedKg,
        summary,
        details,
        factorSnapshot,
        createdAt: new Date().toISOString(),
      };

      const updated = [newRecord, ...parsedHistory.records];
      if (!saveImpactHistory(updated)) {
        setStatus({
          variant: "error",
          title: "Could not save activity",
          message: "Browser localStorage is unavailable.",
        });
        return;
      }

      notifyImpactStorageChanged();
      setConfirmAvoidedTrip(false);
      const unitLabel =
        factorSnapshot.metricUnit === "kg CO2" ? "kg CO₂" : "kg CO₂e";
      setStatus({
        variant: "success",
        title: "Activity recorded",
        message:
          estimatedAvoidedKg > 0
            ? `Estimated ${estimatedAvoidedKg.toFixed(2)} ${unitLabel} avoided added to your local history.`
            : `Recorded with estimated net change of ${estimatedAvoidedKg.toFixed(2)} ${unitLabel} (no net reduction under the baseline).`,
      });
    } catch (error) {
      setStatus({
        variant: "error",
        title: "Invalid activity input",
        message:
          error instanceof Error
            ? error.message
            : "Check your input values and try again.",
      });
    }
  }

  function handleDeleteRecord(id: string) {
    const updated = parsedHistory.records.filter((item) => item.id !== id);
    saveImpactHistory(updated);
    notifyImpactStorageChanged();
    setStatus({
      variant: "info",
      title: "Record removed",
      message: "The selected activity was deleted from your local history.",
    });
  }

  function handleConfirmClearAll() {
    clearImpactHistory();
    notifyImpactStorageChanged();
    setConfirmClearAll(false);
    setStatus({
      variant: "info",
      title: "Impact history cleared",
      message:
        "All impact records have been removed. Your household profile was kept intact.",
    });
  }

  return (
    <div className="space-y-8">
      <blockquote className="border-l-4 border-accent bg-surface p-4 text-sm">
        <p className="font-medium text-foreground">
          These figures are estimates based on documented emission factors and
          the information you provide. They are not direct measurements or
          guaranteed environmental reductions.
        </p>
      </blockquote>

      {parsedHistory.recoveredFromCorruption ? (
        <StatusMessage variant="info" title="Corrupted impact records ignored">
          Some malformed records in browser storage could not be validated and
          were excluded safely.
        </StatusMessage>
      ) : null}

      <section aria-labelledby="overview-heading" className="space-y-4">
        <div>
          <h2
            id="overview-heading"
            className="text-xl font-bold tracking-tight"
          >
            Estimated impact overview
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Transport estimates use kg CO₂e (DESNZ 2024) and electricity
            estimates use kg CO₂ only (CEA FY 2024–25 and FY 2025–26). They are
            reported separately and never combined.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Transport total (estimated)
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight">
              {summaries.transportTotalKgCo2e.toFixed(2)} kg CO₂e
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Today: {summaries.transportDailyKgCo2e.toFixed(2)} · Week
              (Mon–Sun): {summaries.transportWeeklyKgCo2e.toFixed(2)}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Electricity total (estimated)
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight">
              {summaries.energyTotalKgCo2.toFixed(2)} kg CO₂
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Today: {summaries.energyDailyKgCo2.toFixed(2)} · Week (Mon–Sun):{" "}
              {summaries.energyWeeklyKgCo2.toFixed(2)}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Today ({todayIso})
            </p>
            <p className="mt-2 text-base font-bold tracking-tight">
              {summaries.transportDailyKgCo2e.toFixed(2)} kg CO₂e ·{" "}
              {summaries.energyDailyKgCo2.toFixed(2)} kg CO₂
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Local calendar date
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recorded actions
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight">
              {summaries.recordCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Stored in this browser
            </p>
          </Card>
        </div>
      </section>

      {status ? (
        <StatusMessage variant={status.variant} title={status.title}>
          {status.message}
        </StatusMessage>
      ) : null}

      <Card>
        <h2 className="text-xl font-bold tracking-tight">
          Log an environmental action
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="impact-activity-type"
                className="block text-sm font-semibold text-foreground"
              >
                Activity category
              </label>
              <select
                id="impact-activity-type"
                value={activityType}
                onChange={(event) => {
                  setActivityType(event.target.value as ImpactActivityType);
                  setStatus(null);
                }}
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {IMPACT_ACTIVITIES.map((type) => (
                  <option key={type} value={type}>
                    {ACTIVITY_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="impact-date"
                className="block text-sm font-semibold text-foreground"
              >
                Date
              </label>
              <input
                id="impact-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
          </div>

          {activityType === "public_transport" ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="transit-mode"
                  className="block text-sm font-semibold text-foreground"
                >
                  Transport mode
                </label>
                <select
                  id="transit-mode"
                  value={transitMode}
                  onChange={(event) =>
                    setTransitMode(event.target.value as TransitMode)
                  }
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                >
                  {TRANSIT_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {TRANSIT_MODE_LABELS[mode]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="transit-distance"
                  className="block text-sm font-semibold text-foreground"
                >
                  Distance (km)
                </label>
                <input
                  id="transit-distance"
                  type="number"
                  step="0.1"
                  min="0.1"
                  max={MAX_DISTANCE_KM}
                  value={distanceKm}
                  onChange={(event) => setDistanceKm(event.target.value)}
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>

              <div>
                <label
                  htmlFor="transit-passengers"
                  className="block text-sm font-semibold text-foreground"
                >
                  Household passengers
                </label>
                <input
                  id="transit-passengers"
                  type="number"
                  min={1}
                  max={MAX_PASSENGERS}
                  value={passengers}
                  onChange={(event) => setPassengers(event.target.value)}
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
            </div>
          ) : null}

          {activityType === "carpool" ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="carpool-vehicle"
                  className="block text-sm font-semibold text-foreground"
                >
                  Vehicle type
                </label>
                <select
                  id="carpool-vehicle"
                  value={vehicleType}
                  onChange={(event) =>
                    setVehicleType(event.target.value as VehicleType)
                  }
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                >
                  {VEHICLE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {VEHICLE_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="carpool-distance"
                  className="block text-sm font-semibold text-foreground"
                >
                  Distance (km)
                </label>
                <input
                  id="carpool-distance"
                  type="number"
                  step="0.1"
                  min="0.1"
                  max={MAX_DISTANCE_KM}
                  value={distanceKm}
                  onChange={(event) => setDistanceKm(event.target.value)}
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>

              <div>
                <label
                  htmlFor="carpool-occupants"
                  className="block text-sm font-semibold text-foreground"
                >
                  Total occupants
                </label>
                <input
                  id="carpool-occupants"
                  type="number"
                  min={2}
                  max={MAX_CARPOOL_OCCUPANTS}
                  value={occupants}
                  onChange={(event) => setOccupants(event.target.value)}
                  className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
            </div>
          ) : null}

          {activityType === "avoided_trip" ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="avoided-vehicle"
                    className="block text-sm font-semibold text-foreground"
                  >
                    Vehicle type avoided
                  </label>
                  <select
                    id="avoided-vehicle"
                    value={vehicleType}
                    onChange={(event) =>
                      setVehicleType(event.target.value as VehicleType)
                    }
                    className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    {VEHICLE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {VEHICLE_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="avoided-distance"
                    className="block text-sm font-semibold text-foreground"
                  >
                    Avoided trip distance (km)
                  </label>
                  <input
                    id="avoided-distance"
                    type="number"
                    step="0.1"
                    min="0.1"
                    max={MAX_DISTANCE_KM}
                    value={distanceKm}
                    onChange={(event) => setDistanceKm(event.target.value)}
                    className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={confirmAvoidedTrip}
                  onChange={(event) =>
                    setConfirmAvoidedTrip(event.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 rounded border-border"
                />
                <span>
                  I confirm this trip was genuinely avoided and not shifted to
                  another time or already logged.
                </span>
              </label>
            </div>
          ) : null}

          {activityType === "energy_saving" ? (
            <div className="space-y-4">
              {(() => {
                const coverageStatus = isValidIsoDate(date)
                  ? getIndiaGridFactorCoverageStatus(date)
                  : "invalid_date";
                if (coverageStatus === "covered") {
                  return null;
                }
                if (coverageStatus === "after_coverage") {
                  return (
                    <StatusMessage
                      variant="warning"
                      title="CEA electricity factor coverage ends 2026-03-31"
                    >
                      Bundled CEA India grid factors cover FY 2024–25 (
                      {CEA_FACTOR_COVERAGE_START} to 2025-03-31, 0.710 kg
                      CO₂/kWh) and FY 2025–26 (2025-04-01 to{" "}
                      {CEA_FACTOR_COVERAGE_END}, 0.675 kg CO₂/kWh). Dates after{" "}
                      {CEA_FACTOR_COVERAGE_END} cannot be logged without
                      inventing or extrapolating an unpublished factor. Your
                      previously recorded history and factor snapshots remain
                      preserved below.
                    </StatusMessage>
                  );
                }
                if (coverageStatus === "before_coverage") {
                  return (
                    <StatusMessage
                      variant="warning"
                      title="Date precedes bundled CEA factor coverage"
                    >
                      Bundled CEA India grid factors begin on{" "}
                      {CEA_FACTOR_COVERAGE_START} (FY 2024–25). Select a date
                      between {CEA_FACTOR_COVERAGE_START} and{" "}
                      {CEA_FACTOR_COVERAGE_END} to log an electricity-saving
                      action.
                    </StatusMessage>
                  );
                }
                return (
                  <StatusMessage
                    variant="warning"
                    title="Enter a valid calendar date"
                  >
                    Select a valid date in YYYY-MM-DD format within{" "}
                    {CEA_FACTOR_COVERAGE_START} to {CEA_FACTOR_COVERAGE_END}.
                  </StatusMessage>
                );
              })()}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="energy-kwh"
                    className="block text-sm font-semibold text-foreground"
                  >
                    Electricity saved (kWh)
                  </label>
                  <input
                    id="energy-kwh"
                    type="number"
                    step="0.1"
                    min="0.1"
                    max={MAX_KWH_SAVED}
                    value={kwhSaved}
                    onChange={(event) => setKwhSaved(event.target.value)}
                    className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>

                <div>
                  <label
                    htmlFor="energy-note"
                    className="block text-sm font-semibold text-foreground"
                  >
                    Action description
                  </label>
                  <select
                    id="energy-note"
                    value={energyNote}
                    onChange={(event) => setEnergyNote(event.target.value)}
                    className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    {ENERGY_ACTION_NOTES.map((note) => (
                      <option key={note} value={note}>
                        {note}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : null}

          <div>
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95"
            >
              Record estimated impact
            </button>
          </div>
        </form>
      </Card>

      <section aria-labelledby="history-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="history-heading" className="text-xl font-bold tracking-tight">
            Activity history
          </h2>
          {parsedHistory.records.length > 0 ? (
            confirmClearAll ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmClearAll}
                  className="rounded-md bg-danger px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                >
                  Confirm clear impact history
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-muted"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="rounded-md border border-danger/40 bg-background px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger/10"
              >
                Clear impact history
              </button>
            )
          ) : null}
        </div>

        {parsedHistory.records.length === 0 ? (
          <StatusMessage title="No activities recorded yet">
            Log a public transport trip, carpool, genuinely avoided trip, or
            electricity-saving action above to see estimated transport CO₂e and
            electricity CO₂ savings.
          </StatusMessage>
        ) : (
          <ul className="space-y-3">
            {parsedHistory.records.map((record) => {
              const unitLabel =
                resolveRecordMetricUnit(record) === "kg CO2"
                  ? "kg CO₂"
                  : "kg CO₂e";
              return (
                <li key={record.id}>
                  <Card>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {ACTIVITY_LABELS[record.activityType]}
                          </span>
                          <span className="rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                            {record.date}
                          </span>
                        </div>
                        <p className="text-sm text-foreground">
                          {record.summary}
                        </p>
                        <p className="text-xs font-semibold text-accent">
                          {record.estimatedAvoidedKg > 0
                            ? `Estimated ${record.estimatedAvoidedKg.toFixed(2)} ${unitLabel} avoided`
                            : `Estimated net change: ${record.estimatedAvoidedKg.toFixed(2)} ${unitLabel} (no net reduction)`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Factor: {record.factorSnapshot.primaryFactorValue}{" "}
                          {record.factorSnapshot.primaryFactorUnit} (
                          {record.factorSnapshot.sourceSummary}) ·{" "}
                          {record.factorSnapshot.assumptions}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteRecord(record.id)}
                        aria-label={`Delete ${ACTIVITY_LABELS[record.activityType]} record from ${record.date}`}
                        className="rounded-md border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-surface-muted"
                      >
                        Delete
                      </button>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Card>
        <h2 className="text-lg font-bold tracking-tight">
          Documented emission factors &amp; assumptions
        </h2>
        <div className="mt-3 space-y-3 text-xs text-muted-foreground">
          {Object.values(EMISSION_FACTORS).map((factor) => (
            <div
              key={factor.id}
              className="border-b border-border/60 pb-2 last:border-b-0 last:pb-0"
            >
              <p className="font-semibold text-foreground">
                {factor.name}: {factor.value} {factor.unit}
              </p>
              <p>
                Source: {factor.sourceOrganization} — {factor.sourceReference} (
                {factor.year}) · Geography: {factor.geography} · Boundary:{" "}
                {factor.boundary}
              </p>
              <p>{factor.assumptions}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
