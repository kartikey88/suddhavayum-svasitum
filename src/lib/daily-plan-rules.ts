import type { AirQualitySnapshot, HourlyPoint } from "@/lib/air-quality-types";
import type { HouseholdProfile } from "@/lib/household-profile";

export type AirRiskTier = "low" | "moderate" | "high" | "unknown";

export type AqiSystemUsed = "US AQI" | "European AQI" | "Unavailable";

export type PrecautionCategory =
  | "outdoor_safety"
  | "exercise_activity"
  | "mask_protection"
  | "food_hydration"
  | "family_precautions";

export type PrecautionPriority = "high" | "medium" | "standard";

export type PrecautionItem = {
  id: string;
  category: PrecautionCategory;
  priority: PrecautionPriority;
  recommendation: string;
  reason: string;
};

export type DataFreshnessStatus = {
  currentStatus: "fresh" | "stale" | "missing";
  currentAgeHours: number | null;
  hourlyStatus: "available" | "incomplete" | "missing";
  summary: string;
};

export type DailyPlanSections = {
  morning: string;
  travel: string;
  outdoor: string;
  indoor: string;
  evening: string;
};

export type DailyPlanResult = {
  riskTier: AirRiskTier;
  aqiSystem: AqiSystemUsed;
  dataStatus: DataFreshnessStatus;
  source: "gemini" | "fallback";
  modelId: string | null;
  generatedAt: string;
  fallbackLabel: string | null;
  approvedActionIds: string[];
  sections: DailyPlanSections;
  precautions: PrecautionItem[];
  safetyNotice: string;
  snapshot: AirQualitySnapshot;
};

export const DAILY_PLAN_SAFETY_NOTICE =
  "This is informational guidance, not medical advice. People with existing medical conditions should follow their clinician's advice. For severe or persistent breathing difficulty, chest pain, or fainting, seek urgent medical care.";

export const FALLBACK_LABEL = "AI unavailable — showing rule-based guidance.";

const STALE_MEASUREMENT_MS = 3 * 60 * 60 * 1000;
const MIN_COMPLETE_HOURLY_POINTS = 6;

export function detectAqiSystem(snapshot: AirQualitySnapshot): AqiSystemUsed {
  if (snapshot.current.usAqi !== null) return "US AQI";
  if (snapshot.current.europeanAqi !== null) return "European AQI";
  return "Unavailable";
}

export function determineAirRiskTier(
  snapshot: AirQualitySnapshot,
): AirRiskTier {
  const { usAqi, europeanAqi } = snapshot.current;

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

  // Instantaneous/hourly PM2.5 is not converted into an AQI category because
  // AQI concentration breakpoints are defined over specific averaging periods.
  return "unknown";
}

export function assessDataFreshness(
  snapshot: AirQualitySnapshot,
  nowMs: number = Date.now(),
): DataFreshnessStatus {
  const aqiSystem = detectAqiSystem(snapshot);
  const hasCurrentReading =
    aqiSystem !== "Unavailable" ||
    snapshot.current.pm25 !== null ||
    snapshot.current.pm10 !== null;

  let currentStatus: DataFreshnessStatus["currentStatus"] = "missing";
  let currentAgeHours: number | null = null;

  if (hasCurrentReading && snapshot.providerTime) {
    const parsedMs = Date.parse(snapshot.providerTime);
    if (!Number.isNaN(parsedMs)) {
      const ageMs = Math.max(0, nowMs - parsedMs);
      currentAgeHours = Number((ageMs / (60 * 60 * 1000)).toFixed(1));
      currentStatus = ageMs > STALE_MEASUREMENT_MS ? "stale" : "fresh";
    } else {
      currentStatus = "stale";
    }
  } else if (hasCurrentReading) {
    currentStatus = "stale";
  }

  const validHourlyCount = countValidHourlyPoints(snapshot.hourly, aqiSystem);
  let hourlyStatus: DataFreshnessStatus["hourlyStatus"] = "missing";
  if (validHourlyCount >= MIN_COMPLETE_HOURLY_POINTS) {
    hourlyStatus = "available";
  } else if (snapshot.hourly.length > 0 && validHourlyCount > 0) {
    hourlyStatus = "incomplete";
  }

  const parts: string[] = [];
  if (currentStatus === "missing") {
    parts.push("Current AQI and pollutant readings are missing.");
  } else if (currentStatus === "stale") {
    parts.push(
      currentAgeHours !== null
        ? `Current measurement timestamp is ${currentAgeHours} hours old and may not reflect present conditions.`
        : "Current measurement timestamp is unavailable or unverified.",
    );
  } else {
    parts.push("Current modelled measurement is recent.");
  }

  if (hourlyStatus === "missing") {
    parts.push("Hourly forecast data is missing.");
  } else if (hourlyStatus === "incomplete") {
    parts.push("Hourly forecast is incomplete for timing comparisons.");
  }

  return {
    currentStatus,
    currentAgeHours,
    hourlyStatus,
    summary: parts.join(" "),
  };
}

function countValidHourlyPoints(
  hourly: HourlyPoint[],
  aqiSystem: AqiSystemUsed,
): number {
  return hourly.filter((pt) => {
    if (aqiSystem === "US AQI") return pt.usAqi !== null;
    if (aqiSystem === "European AQI") return pt.europeanAqi !== null;
    return pt.usAqi !== null || pt.europeanAqi !== null;
  }).length;
}

type LowerPollutionWindow = {
  timeLabel: string;
  windowAqi: number;
  currentAqi: number;
  aqiSystem: "US AQI" | "European AQI";
};

function findMeaningfulLowerWindow(
  snapshot: AirQualitySnapshot,
  aqiSystem: AqiSystemUsed,
): LowerPollutionWindow | null {
  if (aqiSystem === "Unavailable") return null;

  const currentAqi =
    aqiSystem === "US AQI"
      ? snapshot.current.usAqi
      : snapshot.current.europeanAqi;
  if (currentAqi === null) return null;

  const validPoints = snapshot.hourly
    .map((pt) => ({
      time: pt.time,
      value: aqiSystem === "US AQI" ? pt.usAqi : pt.europeanAqi,
    }))
    .filter(
      (pt): pt is { time: string; value: number } =>
        pt.value !== null && Number.isFinite(pt.value),
    );

  if (validPoints.length < MIN_COMPLETE_HOURLY_POINTS) {
    return null;
  }

  let best = validPoints[0];
  for (const pt of validPoints) {
    if (best && pt.value < best.value) {
      best = pt;
    }
  }
  if (!best) return null;

  const minImprovement = aqiSystem === "US AQI" ? 15 : 10;
  const improvement = currentAqi - best.value;
  if (improvement < minImprovement) {
    return null;
  }

  return {
    timeLabel: formatHourLabel(best.time),
    windowAqi: Math.round(best.value),
    currentAqi: Math.round(currentAqi),
    aqiSystem,
  };
}

function formatHourLabel(isoOrLocal: string): string {
  const parsed = new Date(isoOrLocal);
  if (Number.isNaN(parsed.getTime())) return isoOrLocal;
  return parsed.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function buildPollutantContext(snapshot: AirQualitySnapshot): string {
  const parts: string[] = [];
  if (snapshot.current.usAqi !== null) {
    parts.push(`US AQI ${Math.round(snapshot.current.usAqi)}`);
  } else if (snapshot.current.europeanAqi !== null) {
    parts.push(`European AQI ${Math.round(snapshot.current.europeanAqi)}`);
  }
  if (snapshot.current.pm25 !== null) {
    parts.push(`PM2.5 ${snapshot.current.pm25.toFixed(1)} µg/m³`);
  }
  if (snapshot.current.pm10 !== null) {
    parts.push(`PM10 ${snapshot.current.pm10.toFixed(1)} µg/m³`);
  }
  return parts.join(", ");
}

function isVeryHighPollution(
  snapshot: AirQualitySnapshot,
  aqiSystem: AqiSystemUsed,
): boolean {
  if (aqiSystem === "US AQI" && snapshot.current.usAqi !== null) {
    return snapshot.current.usAqi > 150;
  }
  if (aqiSystem === "European AQI" && snapshot.current.europeanAqi !== null) {
    return snapshot.current.europeanAqi > 80;
  }
  return false;
}

function buildTimeSections(
  profile: HouseholdProfile,
  riskTier: AirRiskTier,
  sensitiveHousehold: boolean,
  approvedActionIds: string[],
): DailyPlanSections {
  let morning: string;
  if (riskTier === "high") {
    approvedActionIds.push("keep_windows_closed_peak");
    morning =
      "Modelled air quality is elevated today. Keep outer doors and windows closed during morning traffic hours and delay airing out rooms until outdoor conditions improve or indoor smoke needs venting.";
  } else if (riskTier === "low" && profile.ventilationHabit !== "keep_closed") {
    approvedActionIds.push("brief_morning_ventilation");
    morning =
      "Modelled air quality is in a lower-risk band. You can briefly open windows for cross-ventilation before mid-morning traffic builds up.";
  } else {
    approvedActionIds.push("check_morning_conditions");
    morning =
      "Check the latest modelled AQI and particulate update before opening windows, and keep morning routines low-dust indoors.";
  }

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

  let outdoor: string;
  if (riskTier === "high") {
    approvedActionIds.push("move_exercise_indoors");
    outdoor = sensitiveHousehold
      ? "Avoid unnecessary outdoor stays and strenuous outdoor exercise today, especially for children and elderly household members. Shift active play or workouts indoors."
      : "Avoid strenuous outdoor workouts today; move exercise indoors and keep necessary outdoor trips brief.";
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
      "Provider AQI is currently unavailable. Keep outdoor exertion moderate until current AQI estimates are available.";
  }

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

  let evening: string;
  if (riskTier === "high" || profile.ventilationHabit === "keep_closed") {
    approvedActionIds.push("evening_indoor_rest");
    evening =
      "Keep windows closed during evening traffic and cooling inversions unless venting indoor cooking smoke or heat, and check the next morning's modelled update.";
  } else {
    approvedActionIds.push("evening_review_and_prep");
    evening =
      "Plan tomorrow's commute and outdoor schedule using the latest modelled forecast, and close windows if evening traffic or smoke increases.";
  }

  return { morning, travel, outdoor, indoor, evening };
}

type PrecautionContext = {
  profile: HouseholdProfile;
  riskTier: AirRiskTier;
  aqiSystem: AqiSystemUsed;
  dataStatus: DataFreshnessStatus;
  veryHigh: boolean;
  lowerWindow: LowerPollutionWindow | null;
  pollutantContext: string;
};

function buildPrecautions(
  ctx: PrecautionContext,
  approvedActionIds: string[],
): PrecautionItem[] {
  const {
    profile,
    riskTier,
    aqiSystem,
    dataStatus,
    veryHigh,
    lowerWindow,
    pollutantContext,
  } = ctx;
  const cityLabel = profile.city.name;
  const precautions: PrecautionItem[] = [];

  if (riskTier === "high") {
    approvedActionIds.push("precaution_reduce_unnecessary_outdoor");
    precautions.push({
      id: "outdoor_reduce_unnecessary",
      category: "outdoor_safety",
      priority: veryHigh ? "high" : "medium",
      recommendation:
        "Reduce unnecessary outdoor errands and choose indoor alternatives when practical, while balancing indoor ventilation and comfortable temperature.",
      reason: `${cityLabel} shows elevated modelled air pollution (${pollutantContext}).${dataStatus.currentStatus === "stale" ? ` Note: ${dataStatus.summary}` : ""}`,
    });
  } else if (riskTier === "unknown") {
    approvedActionIds.push("precaution_missing_aqi_caution");
    precautions.push({
      id: "outdoor_missing_aqi",
      category: "outdoor_safety",
      priority: "medium",
      recommendation:
        "Keep outdoor stays moderate and watch local visibility or odour cues until an official US or European AQI reading is available.",
      reason:
        pollutantContext.length > 0
          ? `Provider AQI is unavailable for ${cityLabel}; instantaneous readings (${pollutantContext}) provide particulate awareness only without an AQI category.`
          : `Current AQI and pollutant readings are missing for ${cityLabel}.`,
    });
  } else if (riskTier === "moderate") {
    approvedActionIds.push("precaution_pace_outdoor_time");
    precautions.push({
      id: "outdoor_pace_moderate",
      category: "outdoor_safety",
      priority: "medium",
      recommendation:
        "Limit prolonged time near busy roadways and take indoor breaks if irritation occurs, while keeping indoor spaces comfortably ventilated when smoke builds up indoors.",
      reason: `${cityLabel} is in a moderate ${aqiSystem} range (${pollutantContext}).`,
    });
  } else {
    approvedActionIds.push("precaution_low_risk_outdoor");
    precautions.push({
      id: "outdoor_low_risk",
      category: "outdoor_safety",
      priority: "standard",
      recommendation:
        "Normal outdoor errands are reasonable today; still avoid lingering next to idling traffic or construction dust.",
      reason: `${cityLabel} shows lower modelled pollution (${pollutantContext}).`,
    });
  }

  if (lowerWindow) {
    approvedActionIds.push("precaution_safer_outdoor_timing");
    precautions.push({
      id: "outdoor_timing_window",
      category: "outdoor_safety",
      priority: riskTier === "high" ? "high" : "medium",
      recommendation: `If you need to go outside, aim for around ${lowerWindow.timeLabel} when modelled ${lowerWindow.aqiSystem} dips to ~${lowerWindow.windowAqi} (not zero-risk, but meaningfully lower than current ${lowerWindow.currentAqi}).`,
      reason:
        "Complete hourly forecast indicates a meaningful lower-pollution window compared with the current reading.",
    });
  } else if (dataStatus.hourlyStatus !== "available") {
    approvedActionIds.push("precaution_hourly_unavailable");
    precautions.push({
      id: "outdoor_timing_missing_forecast",
      category: "outdoor_safety",
      priority: "standard",
      recommendation:
        "Avoid guessing a lower-pollution hour today and re-check the forecast before planning essential outdoor trips.",
      reason:
        dataStatus.hourlyStatus === "missing"
          ? "Hourly forecast data is missing, so safer timing windows cannot be verified."
          : "Hourly forecast has too few valid points to identify a reliable lower-pollution window.",
    });
  }

  if (riskTier === "high") {
    approvedActionIds.push("precaution_indoor_gentle_activity");
    precautions.push({
      id: "exercise_move_indoors",
      category: "exercise_activity",
      priority: "high",
      recommendation:
        "Move outdoor running or vigorous workouts indoors and switch to gentle indoor activities such as stretching, mobility work, or gentle yoga.",
      reason:
        "Heavy exertion increases breathing rate and particle intake during elevated pollution.",
    });
  } else if (
    riskTier === "moderate" ||
    profile.outdoorActivity === "active_exercise"
  ) {
    approvedActionIds.push("precaution_scale_outdoor_exercise");
    precautions.push({
      id: "exercise_scale_back",
      category: "exercise_activity",
      priority: "medium",
      recommendation:
        "Scale down high-intensity outdoor workouts or pair shorter outdoor walks with indoor stretching and gentle yoga.",
      reason:
        "Moderating exertion lowers total particulate dose while keeping daily movement consistent.",
    });
  } else {
    approvedActionIds.push("precaution_gentle_movement");
    precautions.push({
      id: "exercise_balanced",
      category: "exercise_activity",
      priority: "standard",
      recommendation:
        "Continue regular movement outdoors away from traffic, or choose indoor stretching and gentle yoga if weather or local smoke worsens.",
      reason: `Aligned with your ${profile.outdoorActivity.replace("_", " ")} activity preference and current modelled conditions.`,
    });
  }

  if (riskTier === "high" || riskTier === "unknown") {
    approvedActionIds.push("precaution_n95_ffp2_respirator");
    precautions.push({
      id: "mask_n95_ffp2",
      category: "mask_protection",
      priority: riskTier === "high" ? "high" : "medium",
      recommendation:
        "When going outside is necessary, wear a certified, well-fitting N95 or FFP2 respirator (tight seal around nose and chin); respirators reduce particle inhalation but do not eliminate all exposure.",
      reason:
        riskTier === "high"
          ? "Elevated fine particulates require a well-sealed respirator rather than loose cloth or surgical masks."
          : "Current AQI is unavailable, so a well-fitting N95/FFP2 respirator is a cautious option for essential roadside trips.",
    });
  } else {
    approvedActionIds.push("precaution_mask_traffic_corridors");
    precautions.push({
      id: "mask_commute_option",
      category: "mask_protection",
      priority: "standard",
      recommendation:
        "Keep a certified, well-fitting N95 or FFP2 respirator on hand for dusty roads or heavy traffic commutes; note that respirators reduce exposure but do not guarantee complete protection.",
      reason:
        "Traffic corridors and localized dust can exceed regional modelled averages.",
    });
  }

  approvedActionIds.push("precaution_balanced_nutrition_hydration");
  precautions.push({
    id: "food_balanced_hydration",
    category: "food_hydration",
    priority: "standard",
    recommendation:
      "Eat balanced meals with colourful vegetables, fruits, and adequate protein, and drink sufficient water throughout the day to stay well hydrated.",
    reason:
      "Supports general daily health and hydration; balanced meals do not detoxify lungs or reverse pollution damage.",
  });

  approvedActionIds.push("precaution_avoid_indoor_smoke");
  precautions.push({
    id: "food_avoid_smoke_sources",
    category: "food_hydration",
    priority:
      profile.cookingMethod === "solid_fuel_biomass" ? "high" : "medium",
    recommendation:
      "Avoid tobacco smoking, secondhand smoke, incense, and candles indoors, and vent cooking smoke directly outside.",
    reason:
      "Eliminating indoor combustion smoke prevents adding concentrated particles to indoor air.",
  });

  if (profile.hasChildren) {
    approvedActionIds.push("precaution_children_protection");
    precautions.push({
      id: "family_children",
      category: "family_precautions",
      priority: riskTier === "high" ? "high" : "medium",
      recommendation:
        "Keep children's active play indoors during elevated pollution, avoid roadside waiting areas, and ensure any child-sized respirator fits comfortably without restricting breathing.",
      reason:
        "Children breathe more air per kilogram of body weight and are more sensitive to airborne particulates.",
    });
  }

  if (profile.hasElderly) {
    approvedActionIds.push("precaution_elderly_protection");
    precautions.push({
      id: "family_elderly",
      category: "family_precautions",
      priority: riskTier === "high" ? "high" : "medium",
      recommendation:
        "Encourage elderly household members to rest indoors during high-pollution hours, stay hydrated, keep rooms comfortably ventilated when indoor heat/smoke rises, and follow their clinician's advice.",
      reason:
        "Older adults face higher cardiopulmonary sensitivity to fine particulate pollution.",
    });
  }

  if (!profile.hasChildren && !profile.hasElderly) {
    approvedActionIds.push("precaution_household_indoor_air");
    precautions.push({
      id: "family_household_indoor",
      category: "family_precautions",
      priority: "standard",
      recommendation: `Damp-mop floors instead of dry sweeping for your household of ${profile.householdSize}, and vent kitchen steam or cooking smoke outdoors.`,
      reason:
        "Reduces resuspended indoor dust and cooking particulates for everyone at home.",
    });
  }

  return precautions;
}

export function buildDeterministicPlan(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
  nowMs: number = Date.now(),
): {
  riskTier: AirRiskTier;
  aqiSystem: AqiSystemUsed;
  dataStatus: DataFreshnessStatus;
  approvedActionIds: string[];
  sections: DailyPlanSections;
  precautions: PrecautionItem[];
} {
  const riskTier = determineAirRiskTier(snapshot);
  const aqiSystem = detectAqiSystem(snapshot);
  const dataStatus = assessDataFreshness(snapshot, nowMs);
  const sensitiveHousehold = profile.hasChildren || profile.hasElderly;
  const approvedActionIds: string[] = [];

  const sections = buildTimeSections(
    profile,
    riskTier,
    sensitiveHousehold,
    approvedActionIds,
  );
  const precautions = buildPrecautions(
    {
      profile,
      riskTier,
      aqiSystem,
      dataStatus,
      veryHigh: isVeryHighPollution(snapshot, aqiSystem),
      lowerWindow: findMeaningfulLowerWindow(snapshot, aqiSystem),
      pollutantContext: buildPollutantContext(snapshot),
    },
    approvedActionIds,
  );

  return {
    riskTier,
    aqiSystem,
    dataStatus,
    approvedActionIds,
    sections,
    precautions,
  };
}
