import type { AirQualitySnapshot } from "@/lib/air-quality-types";
import type { HouseholdProfile } from "@/lib/household-profile";

export type AirRiskTier = "low" | "moderate" | "high" | "unknown";

export type DailyPlanSections = {
  morning: string;
  travel: string;
  outdoor: string;
  indoor: string;
  evening: string;
};

export type DailyPlanResult = {
  riskTier: AirRiskTier;
  source: "gemini" | "fallback";
  modelId: string | null;
  generatedAt: string;
  fallbackLabel: string | null;
  approvedActionIds: string[];
  sections: DailyPlanSections;
  safetyNotice: string;
  snapshot: AirQualitySnapshot;
};

export const DAILY_PLAN_SAFETY_NOTICE =
  "This is informational guidance, not medical advice. For chest pain, severe breathlessness, or fainting, seek urgent medical care.";

export const FALLBACK_LABEL = "AI unavailable — showing rule-based guidance.";

export function determineAirRiskTier(
  snapshot: AirQualitySnapshot,
): AirRiskTier {
  const { usAqi, europeanAqi, pm25 } = snapshot.current;

  if (usAqi !== null) {
    if (usAqi <= 50) return "low";
    if (usAqi <= 100) return "moderate";
    return "high";
  }

  if (europeanAqi !== null) {
    if (europeanAqi <= 40) return "low";
    if (europeanAqi <= 60) return "moderate";
    return "high";
  }

  if (pm25 !== null) {
    if (pm25 <= 12) return "low";
    if (pm25 <= 35.4) return "moderate";
    return "high";
  }

  return "unknown";
}

export function buildDeterministicPlan(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
): {
  riskTier: AirRiskTier;
  approvedActionIds: string[];
  sections: DailyPlanSections;
} {
  const riskTier = determineAirRiskTier(snapshot);
  const sensitiveHousehold = profile.hasChildren || profile.hasElderly;
  const approvedActionIds: string[] = [];

  // Morning
  let morning: string;
  if (riskTier === "high") {
    approvedActionIds.push("keep_windows_closed_peak");
    morning =
      "Modelled air quality is elevated today. Keep outer doors and windows closed during morning traffic hours and delay airing out rooms until outdoor conditions improve.";
  } else if (riskTier === "low" && profile.ventilationHabit !== "keep_closed") {
    approvedActionIds.push("brief_morning_ventilation");
    morning =
      "Modelled particulate levels are relatively low. You can briefly open windows for cross-ventilation before mid-morning traffic builds up.";
  } else {
    approvedActionIds.push("check_morning_conditions");
    morning =
      "Check the latest modelled PM2.5 and AQI update before opening windows, and keep morning routines low-dust indoors.";
  }

  // Travel
  let travel: string;
  if (profile.commuteType === "walk_cycle") {
    approvedActionIds.push(
      riskTier === "high" ? "shift_away_from_roadside" : "use_quieter_routes",
    );
    travel =
      riskTier === "high"
        ? "With elevated modelled pollution, choose quieter side streets away from heavy traffic or switch to enclosed public transit if available."
        : "Favor shaded, lower-traffic streets for walking or cycling to reduce direct roadside exhaust exposure.";
  } else if (profile.commuteType === "private_vehicle") {
    approvedActionIds.push("prefer_transit_or_carpool");
    travel =
      "Where practical for your household, combine errands into one trip, carpool, or use public transit to lower local tailpipe emissions.";
  } else {
    approvedActionIds.push("maintain_low_emission_commute");
    travel =
      "Continue using lower-emission travel (public transit, carpool, or working from home) and avoid peak roadside congestion when possible.";
  }

  // Outdoor activities
  let outdoor: string;
  if (riskTier === "high") {
    approvedActionIds.push("move_exercise_indoors");
    outdoor = sensitiveHousehold
      ? "Avoid strenuous outdoor exercise today, especially for children and elderly household members. Shift active play or exercise indoors."
      : "Avoid intense outdoor workouts today; move vigorous exercise indoors and keep outdoor time brief.";
  } else if (riskTier === "moderate") {
    approvedActionIds.push("moderate_outdoor_exertion");
    outdoor = sensitiveHousehold
      ? "Keep outdoor activity gentle for children and elderly members, and take breaks indoors if anyone notices throat or eye irritation."
      : "Moderate outdoor activity is reasonable, though shortening intense exertion near busy roads helps reduce particle intake.";
  } else if (riskTier === "low") {
    approvedActionIds.push("normal_outdoor_activity");
    outdoor =
      "Modelled air quality is in a lower-risk range, so usual outdoor walks or exercise are reasonable away from heavy traffic.";
  } else {
    approvedActionIds.push("cautious_outdoor_activity");
    outdoor =
      "Provider AQI is currently unavailable. Keep outdoor exertion moderate until current particulate estimates are available.";
  }

  // Indoor activities
  let indoor: string;
  if (profile.cookingMethod === "solid_fuel_biomass") {
    approvedActionIds.push("ventilate_cooking_smoke");
    indoor =
      "Solid-fuel cooking can create high indoor smoke. Cook in a well-vented area, use a chimney or exhaust if available, and keep children and elderly members away from smoke.";
  } else if (profile.cookingMethod === "lpg_piped_gas") {
    approvedActionIds.push("use_exhaust_while_cooking");
    indoor =
      "Run your kitchen exhaust fan or open a nearby kitchen window briefly while cooking with gas, and avoid burning incense or candles indoors.";
  } else {
    approvedActionIds.push("reduce_indoor_dust_sources");
    indoor =
      "Keep indoor air cleaner by damp-mopping instead of dry sweeping and avoiding indoor smoke from incense, candles, or tobacco.";
  }

  // Evening
  let evening: string;
  if (riskTier === "high" || profile.ventilationHabit === "keep_closed") {
    approvedActionIds.push("evening_indoor_rest");
    evening =
      "Keep windows closed during evening traffic and cooling inversions, and check the next morning's modelled air quality before ventilating.";
  } else {
    approvedActionIds.push("evening_review_and_prep");
    evening =
      "Plan tomorrow's commute and outdoor schedule using the latest modelled forecast, and close windows if evening traffic or smoke increases.";
  }

  return {
    riskTier,
    approvedActionIds,
    sections: {
      morning,
      travel,
      outdoor,
      indoor,
      evening,
    },
  };
}
