import { NextResponse } from "next/server";
import { logServerEvent } from "@/lib/logger";
import { fetchGeocodingLocations, GeocodeQuerySchema } from "@/lib/open-meteo";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const ip = getClientIp(request.headers);
  const rate = checkRateLimit(`geocode:${ip}`);
  if (!rate.allowed) {
    logServerEvent("warn", {
      category: "rate_limit",
      route: "/api/geocode",
      code: "rate_limit_exceeded",
      status: 429,
    });
    return NextResponse.json(
      { error: "Too many location searches. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const { searchParams } = new URL(request.url);
  const countryParam = searchParams.get("country");
  const parsed = GeocodeQuerySchema.safeParse({
    q: searchParams.get("q") ?? "",
    ...(countryParam ? { country: countryParam } : {}),
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid city search query.",
      },
      { status: 400 },
    );
  }

  try {
    const locations = await fetchGeocodingLocations(
      parsed.data.q,
      fetch,
      parsed.data.country,
    );
    return NextResponse.json(
      { locations },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    logServerEvent("error", {
      category: "api_error",
      route: "/api/geocode",
      code: "geocoding_upstream_failed",
      status: 502,
    });
    return NextResponse.json(
      {
        error:
          "Location lookup is temporarily unavailable. Please try again later.",
      },
      { status: 502 },
    );
  }
}
