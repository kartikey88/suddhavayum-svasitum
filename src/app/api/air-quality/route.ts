import { NextResponse } from "next/server";
import { logServerEvent } from "@/lib/logger";
import {
  AirQualityQuerySchema,
  fetchAirQualitySnapshot,
} from "@/lib/open-meteo";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const ip = getClientIp(request.headers);
  const rate = checkRateLimit(`air-quality:${ip}`);
  if (!rate.allowed) {
    logServerEvent("warn", {
      category: "rate_limit",
      route: "/api/air-quality",
      code: "rate_limit_exceeded",
      status: 429,
    });
    return NextResponse.json(
      { error: "Too many air-quality requests. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = AirQualityQuerySchema.safeParse({
    lat: searchParams.get("lat"),
    lon: searchParams.get("lon"),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Valid latitude and longitude coordinates are required." },
      { status: 400 },
    );
  }

  try {
    const snapshot = await fetchAirQualitySnapshot(
      parsed.data.lat,
      parsed.data.lon,
    );

    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    logServerEvent("error", {
      category: "api_error",
      route: "/api/air-quality",
      code: "air_quality_upstream_failed",
      status: 502,
    });
    return NextResponse.json(
      {
        error:
          "Air quality data is temporarily unavailable. Please try again later.",
      },
      { status: 502 },
    );
  }
}
