import { z } from "zod";
import type { AirQualitySnapshot } from "@/lib/air-quality-types";
import {
  buildDeterministicPlan,
  DAILY_PLAN_SAFETY_NOTICE,
  FALLBACK_LABEL,
  type DailyPlanResult,
  type DailyPlanSections,
} from "@/lib/daily-plan-rules";
import type { HouseholdProfile } from "@/lib/household-profile";
import { logServerEvent } from "@/lib/logger";

const GEMINI_TIMEOUT_MS = 8_000;
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

const FORBIDDEN_PATTERNS = [
  /https?:\/\//i,
  /<[a-z/][^>]*>/i,
  /\bplants?\s+purify\b/i,
  /\bdiagnos(?:e|is)\b/i,
  /\bprescrib(?:e|ing)\b/i,
  /\bcure[sd]?\b/i,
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

export const AiDailyPlanSchema = z.object({
  morning: SectionTextSchema,
  travel: SectionTextSchema,
  outdoor: SectionTextSchema,
  indoor: SectionTextSchema,
  evening: SectionTextSchema,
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
  "1. Explain ONLY the approved deterministic guidance provided in the user payload.",
  "2. Never invent pollutant numbers, percentages, CO2e savings, distances, or citations.",
  "3. Never diagnose medical conditions, prescribe medications, or guarantee health outcomes.",
  "4. Never claim indoor plants purify air effectively.",
  "5. Never include URLs, markdown links, or HTML tags.",
  "6. Return valid JSON with exactly these 5 string keys: morning, travel, outdoor, indoor, evening.",
].join("\n");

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
    approvedGuidance: deterministic.sections,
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
                text: `Rewrite and clarify the approved guidance below for this household as calm, practical plain text JSON.\n${JSON.stringify(promptPayload)}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.3,
          maxOutputTokens: 700,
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
    const sections: DailyPlanSections = AiDailyPlanSchema.parse(parsedJson);

    return {
      ...deterministic,
      source: "gemini",
      modelId: model,
      generatedAt: new Date().toISOString(),
      fallbackLabel: null,
      sections,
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
