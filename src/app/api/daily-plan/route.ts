import { NextResponse } from "next/server";
import { z } from "zod";
import { generatePersonalizedDailyPlan } from "@/lib/gemini";
import {
  COMMUTE_TYPES,
  COOKING_METHODS,
  OUTDOOR_ACTIVITIES,
  VENTILATION_HABITS,
} from "@/lib/household-profile";
import { fetchAirQualitySnapshot } from "@/lib/open-meteo";
import { logServerEvent } from "@/lib/logger";
import { isAllowedSameOriginRequest } from "@/lib/origin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const MAX_BODY_BYTES = 8_192;

const HouseholdProfileSchema = z.object({
  version: z.literal(1),
  city: z.object({
    id: z.number(),
    name: z.string().trim().min(1).max(120),
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    country: z.string().max(120).optional(),
    admin1: z.string().max(120).optional(),
    timezone: z.string().max(120).optional(),
  }),
  householdSize: z.number().int().min(1).max(20),
  hasChildren: z.boolean(),
  hasElderly: z.boolean(),
  commuteType: z.enum(COMMUTE_TYPES),
  outdoorActivity: z.enum(OUTDOOR_ACTIVITIES),
  cookingMethod: z.enum(COOKING_METHODS),
  ventilationHabit: z.enum(VENTILATION_HABITS),
  updatedAt: z.string().max(64),
});

const DailyPlanRequestSchema = z.object({
  profile: HouseholdProfileSchema,
});

export async function POST(request: Request) {
  const originCheck = isAllowedSameOriginRequest(request);
  if (!originCheck.allowed) {
    logServerEvent("warn", {
      category: "origin_rejected",
      route: "/api/daily-plan",
      code: originCheck.reason,
      status: 403,
    });
    return NextResponse.json(
      { error: "Cross-origin requests are not permitted." },
      { status: 403 },
    );
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    return NextResponse.json(
      { error: "Content-Type must be application/json." },
      { status: 415 },
    );
  }

  const ip = getClientIp(request.headers);
  const rate = checkRateLimit(`daily-plan:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    logServerEvent("warn", {
      category: "rate_limit",
      route: "/api/daily-plan",
      code: "rate_limit_exceeded",
      status: 429,
    });
    return NextResponse.json(
      { error: "Too many daily plan requests. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  if (rawBody.length > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Request payload is too large." },
      { status: 413 },
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = DailyPlanRequestSchema.safeParse(parsedBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Household profile is incomplete or invalid." },
      { status: 400 },
    );
  }

  try {
    // Always fetch validated air quality on the server; never trust browser values.
    const snapshot = await fetchAirQualitySnapshot(
      parsed.data.profile.city.latitude,
      parsed.data.profile.city.longitude,
    );
    const plan = await generatePersonalizedDailyPlan(
      parsed.data.profile,
      snapshot,
    );
    return NextResponse.json(plan, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    logServerEvent("error", {
      category: "api_error",
      route: "/api/daily-plan",
      code: "air_quality_upstream_failed",
      status: 502,
    });
    return NextResponse.json(
      {
        error:
          "Unable to fetch current air quality to build your daily plan. Please try again later.",
      },
      { status: 502 },
    );
  }
}
