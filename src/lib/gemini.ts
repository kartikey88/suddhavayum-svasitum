import { z } from "zod";
import type { AirQualitySnapshot } from "@/lib/air-quality-types";
import {
  buildDeterministicPlan,
  DAILY_PLAN_SAFETY_NOTICE,
  FALLBACK_LABEL,
  type DailyPlanResult,
  type DailyPlanSections,
  type PrecautionItem,
} from "@/lib/daily-plan-rules";
import type { HouseholdProfile } from "@/lib/household-profile";
import { logServerEvent } from "@/lib/logger";

const GEMINI_TIMEOUT_MS = 8_000;
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export const FORBIDDEN_PATTERNS = [
  /https?:\/\//i,
  /<[a-z/][^>]*>/i,
  /\bplants?\s+purify\b/i,
  /\bdiagnos(?:e|is)\b/i,
  /\bprescrib(?:e|ing)\b/i,
  /\bcure[sd]?\b/i,
  /\bdetox(?:ify|ifying|ification)?\b/i,
  /\bcleanse\s+(?:your\s+)?lungs?\b/i,
  /\bflush(?:es|ing)?\s+toxins?\b/i,
  /\breverse[sd]?\s+(?:lung\s+|pollution\s+)?damage\b/i,
  /\bguarantees?\b/i,
  /\b100%\s+protection\b/i,
  /\beliminates?\s+(?:all\s+)?exposure\b/i,
  /\bcompletely\s+safe\b/i,
  /\bcpcb\b/i,
];

const SectionTextSchema = z
  .string()
  .trim()
  .min(12)
  .max(450)
  .refine(
    (text) => !FORBIDDEN_PATTERNS.some((pattern) => pattern.test(text)),
    "Section text contains disallowed URLs, HTML, or medical/unverified claims.",
  );

const AiPrecautionOverrideSchema = z.object({
  id: z.string().trim().min(1).max(80),
  recommendation: SectionTextSchema,
  reason: SectionTextSchema,
});

export const AiDailyPlanSchema = z.object({
  morning: SectionTextSchema,
  travel: SectionTextSchema,
  outdoor: SectionTextSchema,
  indoor: SectionTextSchema,
  evening: SectionTextSchema,
  precautions: z.array(AiPrecautionOverrideSchema).max(20).optional(),
});

const GeminiResponseEnvelopeSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(
                z.object({
                  text: z.string().optional(),
                }),
              )
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

const SYSTEM_INSTRUCTION = [
  "You are an environmental health communication assistant for a family air-quality planner.",
  "Strict rules:",
  "1. Explain ONLY the approved deterministic guidance and precautions provided in the user payload.",
  "2. Never invent pollutant numbers, percentages, CO2e savings, distances, CPCB labels, or citations.",
  "3. Never diagnose medical conditions, prescribe medications, cure diseases, or guarantee mask protection.",
  "4. Never claim food, juice, supplements, or diets detoxify lungs or reverse pollution damage.",
  "5. Never claim indoor plants purify air effectively, and never describe any outdoor hour as completely safe.",
  "6. Never include URLs, markdown links, or HTML tags.",
  "7. Return valid JSON with the 5 string keys (morning, travel, outdoor, indoor, evening) and optional precautions array [{ id, recommendation, reason }] using ONLY the provided precaution IDs.",
].join("\n");

function mergeApprovedPrecautions(
  deterministicPrecautions: PrecautionItem[],
  aiPrecautions: z.infer<typeof AiPrecautionOverrideSchema>[] | undefined,
): PrecautionItem[] {
  if (!aiPrecautions || aiPrecautions.length === 0) {
    return deterministicPrecautions;
  }

  const allowedIds = new Set(deterministicPrecautions.map((item) => item.id));
  const overrides = new Map<
    string,
    { recommendation: string; reason: string }
  >();

  for (const item of aiPrecautions) {
    if (!allowedIds.has(item.id)) {
      throw new Error(`Unexpected precaution ID from model: ${item.id}`);
    }
    overrides.set(item.id, {
      recommendation: item.recommendation,
      reason: item.reason,
    });
  }

  return deterministicPrecautions.map((item) => {
    const override = overrides.get(item.id);
    if (!override) return item;
    return {
      ...item,
      recommendation: override.recommendation,
      reason: override.reason,
    };
  });
}

export async function generatePersonalizedDailyPlan(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
  fetchFn: typeof fetch = fetch,
): Promise<DailyPlanResult> {
  const deterministic = buildDeterministicPlan(profile, snapshot);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return {
      ...deterministic,
      source: "fallback",
      modelId: null,
      generatedAt: new Date().toISOString(),
      fallbackLabel: FALLBACK_LABEL,
      safetyNotice: DAILY_PLAN_SAFETY_NOTICE,
      snapshot,
    };
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const promptPayload = {
    city: profile.city.name,
    householdSize: profile.householdSize,
    hasChildren: profile.hasChildren,
    hasElderly: profile.hasElderly,
    commuteType: profile.commuteType,
    outdoorActivity: profile.outdoorActivity,
    cookingMethod: profile.cookingMethod,
    ventilationHabit: profile.ventilationHabit,
    airRiskTier: deterministic.riskTier,
    aqiSystem: deterministic.aqiSystem,
    dataStatus: deterministic.dataStatus,
    approvedGuidance: deterministic.sections,
    approvedPrecautions: deterministic.precautions.map((item) => ({
      id: item.id,
      category: item.category,
      priority: item.priority,
      recommendation: item.recommendation,
      reason: item.reason,
    })),
  };

  try {
    const response = await fetchFn(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Rewrite and clarify the approved guidance and precautions below for this household as calm, practical plain text JSON.\n${JSON.stringify(promptPayload)}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.3,
          maxOutputTokens: 1200,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini upstream failed with status ${response.status}`);
    }

    const raw: unknown = await response.json();
    const envelope = GeminiResponseEnvelopeSchema.parse(raw);
    const rawText =
      envelope.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";

    if (!rawText) {
      throw new Error("Empty Gemini response");
    }

    const parsedJson: unknown = JSON.parse(rawText);
    const parsedPlan = AiDailyPlanSchema.parse(parsedJson);
    const sections: DailyPlanSections = {
      morning: parsedPlan.morning,
      travel: parsedPlan.travel,
      outdoor: parsedPlan.outdoor,
      indoor: parsedPlan.indoor,
      evening: parsedPlan.evening,
    };
    const precautions = mergeApprovedPrecautions(
      deterministic.precautions,
      parsedPlan.precautions,
    );

    return {
      ...deterministic,
      source: "gemini",
      modelId: model,
      generatedAt: new Date().toISOString(),
      fallbackLabel: null,
      sections,
      precautions,
      safetyNotice: DAILY_PLAN_SAFETY_NOTICE,
      snapshot,
    };
  } catch {
    logServerEvent("warn", {
      category: "ai_fallback",
      route: "/api/daily-plan",
      code: "gemini_unavailable_or_invalid",
    });
    return {
      ...deterministic,
      source: "fallback",
      modelId: null,
      generatedAt: new Date().toISOString(),
      fallbackLabel: FALLBACK_LABEL,
      safetyNotice: DAILY_PLAN_SAFETY_NOTICE,
      snapshot,
    };
  }
}
