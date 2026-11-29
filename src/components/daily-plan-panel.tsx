"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { ButtonLink } from "@/components/button-link";
import { Card } from "@/components/card";
import { StatusMessage } from "@/components/status-message";
import type {
  DailyPlanResult,
  PrecautionCategory,
  PrecautionPriority,
} from "@/lib/daily-plan-rules";
import {
  COMMUTE_LABELS,
  COOKING_METHOD_LABELS,
  OUTDOOR_ACTIVITY_LABELS,
  parseStoredHouseholdProfile,
  VENTILATION_LABELS,
} from "@/lib/household-profile";
import { ROUTES } from "@/lib/site";
import { STORAGE_KEYS } from "@/lib/storage";

type DailyPlanApiResponse = Omit<
  DailyPlanResult,
  "precautions" | "dataStatus" | "aqiSystem"
> & {
  precautions?: DailyPlanResult["precautions"];
  dataStatus?: DailyPlanResult["dataStatus"];
  aqiSystem?: DailyPlanResult["aqiSystem"];
  error?: string;
};

const PRECAUTION_CATEGORIES: Array<{
  key: PrecautionCategory;
  label: string;
}> = [
  { key: "outdoor_safety", label: "Outdoor Safety" },
  { key: "exercise_activity", label: "Exercise & Activity" },
  { key: "mask_protection", label: "Mask & Protection" },
  { key: "food_hydration", label: "Food & Hydration" },
  { key: "family_precautions", label: "Family Precautions" },
];

const PRIORITY_STYLES: Record<
  PrecautionPriority,
  { label: string; badgeClass: string }
> = {
  high: {
    label: "High priority",
    badgeClass:
      "border border-red-700/30 bg-red-600/15 text-red-900 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-100",
  },
  medium: {
    label: "Medium priority",
    badgeClass:
      "border border-amber-700/30 bg-amber-500/15 text-amber-950 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-100",
  },
  standard: {
    label: "Standard",
    badgeClass: "border border-border bg-surface-muted text-foreground",
  },
};

function formatGeneratedTimestamp(iso: string | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const SECTION_META: Array<{
  key: keyof DailyPlanResult["sections"];
  label: string;
}> = [
  { key: "morning", label: "Morning" },
  { key: "travel", label: "Travel" },
  { key: "outdoor", label: "Outdoor activities" },
  { key: "indoor", label: "Indoor activities" },
  { key: "evening", label: "Evening" },
];

function subscribeToStorage(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function getClientProfileRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.profile);
  } catch {
    return null;
  }
}

function getServerProfileRaw(): undefined {
  return undefined;
}

export function DailyPlanPanel() {
  const rawProfile = useSyncExternalStore<string | null | undefined>(
    subscribeToStorage,
    getClientProfileRaw,
    getServerProfileRaw,
  );
  const profile = useMemo(
    () =>
      rawProfile === undefined ? null : parseStoredHouseholdProfile(rawProfile),
    [rawProfile],
  );
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [plan, setPlan] = useState<DailyPlanApiResponse | null>(null);

  async function handleGeneratePlan() {
    if (!profile) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/daily-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile }),
      });
      const data = (await response.json()) as DailyPlanApiResponse;

      if (!response.ok) {
        setPlan(null);
        setErrorMessage(
          data.error ?? "Unable to generate a daily plan right now.",
        );
        return;
      }

      setPlan(data);
    } catch {
      setPlan(null);
      setErrorMessage(
        "Network error while generating your daily plan. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (rawProfile === undefined) {
    return null;
  }

  if (!profile) {
    return (
      <Card>
        <h2 className="text-xl font-bold tracking-tight">
          Personalized daily plan
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Complete household setup so we can combine your saved preferences with
          validated Open-Meteo air quality estimates.
        </p>
        <div className="mt-4">
          <ButtonLink href={ROUTES.setup}>Set up household profile</ButtonLink>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Feature 3 · Personalized daily plan
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">
              Daily guidance for {profile.city.name}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Household of {profile.householdSize} ·{" "}
              {profile.hasChildren ? "Children present · " : ""}
              {profile.hasElderly ? "Elderly members present · " : ""}
              {COMMUTE_LABELS[profile.commuteType]} ·{" "}
              {OUTDOOR_ACTIVITY_LABELS[profile.outdoorActivity]} ·{" "}
              {COOKING_METHOD_LABELS[profile.cookingMethod]} ·{" "}
              {VENTILATION_LABELS[profile.ventilationHabit]}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleGeneratePlan()}
              disabled={loading}
              className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-95 disabled:opacity-60"
            >
              {loading ? "Generating plan…" : "Generate daily plan"}
            </button>
            <ButtonLink href={ROUTES.setup} variant="secondary">
              Edit household
            </ButtonLink>
          </div>
        </div>
      </Card>

      {errorMessage ? (
        <StatusMessage variant="error" title="Daily plan unavailable">
          {errorMessage}
        </StatusMessage>
      ) : null}

      {plan ? (
        <div className="space-y-4">
          <StatusMessage
            variant="info"
            title={
              plan.source === "gemini"
                ? "Personalized guidance explained by Gemini"
                : (plan.fallbackLabel ??
                  "AI unavailable — showing rule-based guidance.")
            }
          >
            <p>
              Deterministic rules selected approved actions for a{" "}
              <span className="font-semibold">{plan.riskTier}</span> modelled
              air-risk level in {profile.city.name}
              {plan.aqiSystem && plan.aqiSystem !== "Unavailable"
                ? ` (${plan.aqiSystem})`
                : ""}
              .
            </p>
            <p className="mt-1 text-xs opacity-90">
              {plan.source === "gemini" && plan.modelId
                ? `Model: ${plan.modelId}`
                : "Source: Deterministic rules (no AI model used)"}
              {formatGeneratedTimestamp(plan.generatedAt)
                ? ` · Generated at ${formatGeneratedTimestamp(plan.generatedAt)}`
                : ""}
            </p>
          </StatusMessage>

          {plan.dataStatus &&
          (plan.dataStatus.currentStatus !== "fresh" ||
            plan.dataStatus.hourlyStatus !== "available") ? (
            <StatusMessage variant="warning" title="Data freshness & coverage">
              {plan.dataStatus.summary}
            </StatusMessage>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            {SECTION_META.map(({ key, label }) => (
              <Card key={key}>
                <h3 className="text-base font-semibold text-foreground">
                  {label}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {plan.sections[key]}
                </p>
              </Card>
            ))}
          </div>

          {plan.precautions && plan.precautions.length > 0 ? (
            <section
              aria-labelledby="todays-precautions-heading"
              className="space-y-4 pt-2"
            >
              <div>
                <h3
                  id="todays-precautions-heading"
                  className="text-lg font-bold tracking-tight text-foreground"
                >
                  Today&apos;s Precautions
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Prioritized household guidance grounded in your saved profile,
                  latest Open-Meteo readings, and hourly forecast.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {PRECAUTION_CATEGORIES.map(({ key, label }) => {
                  const items = (plan.precautions ?? []).filter(
                    (item) => item.category === key,
                  );
                  if (items.length === 0) return null;
                  return (
                    <Card key={key}>
                      <h4 className="text-base font-semibold text-foreground">
                        {label}
                      </h4>
                      <ul className="mt-3 space-y-3">
                        {items.map((item) => {
                          const priorityStyle = PRIORITY_STYLES[item.priority];
                          return (
                            <li
                              key={item.id}
                              className="rounded-md border border-border bg-background p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${priorityStyle.badgeClass}`}
                                >
                                  {priorityStyle.label}
                                </span>
                              </div>
                              <p className="mt-2 text-sm font-medium text-foreground">
                                {item.recommendation}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                Reason: {item.reason}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    </Card>
                  );
                })}
              </div>
            </section>
          ) : null}

          <StatusMessage variant="info" title="Safety notice">
            {plan.safetyNotice}
          </StatusMessage>
        </div>
      ) : null}
    </div>
  );
}
