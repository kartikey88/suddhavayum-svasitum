import { NextResponse } from "next/server";
import { z } from "zod";
import { logServerEvent } from "@/lib/logger";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const MAX_CSP_REPORT_BYTES = 4_096;
const MAX_REPORTS_PER_BATCH = 5;

const LegacyCspReportSchema = z.object({
  "csp-report": z.object({
    "violated-directive": z.string().max(200).optional(),
    "effective-directive": z.string().max(200).optional(),
    disposition: z.string().max(40).optional(),
    "status-code": z.number().int().min(0).max(999).optional(),
  }),
});

const ReportingApiItemSchema = z.object({
  type: z.string().max(64).optional(),
  body: z
    .object({
      effectiveDirective: z.string().max(200).optional(),
      disposition: z.string().max(40).optional(),
      statusCode: z.number().int().min(0).max(999).optional(),
    })
    .optional(),
});

function sanitizeDirective(value: string | undefined): string {
  if (!value) return "unknown";
  return value.replace(/[^a-zA-Z0-9\s:_-]/g, "").slice(0, 120) || "unknown";
}

export async function POST(request: Request) {
  const ip = getClientIp(request.headers);
  const rate = checkRateLimit(`csp-report:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many CSP reports." },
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
      { error: "Invalid report body." },
      { status: 400 },
    );
  }

  if (rawBody.length > MAX_CSP_REPORT_BYTES) {
    return NextResponse.json(
      { error: "CSP report payload is too large." },
      { status: 413 },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON report." },
      { status: 400 },
    );
  }

  const legacy = LegacyCspReportSchema.safeParse(parsedJson);
  if (legacy.success) {
    const report = legacy.data["csp-report"];
    const directive = sanitizeDirective(
      report["effective-directive"] ?? report["violated-directive"],
    );
    const disposition = sanitizeDirective(report.disposition);
    logServerEvent("warn", {
      category: "csp_violation",
      route: "/api/csp-report",
      code: "csp_violation_reported",
      ...(report["status-code"] !== undefined
        ? { status: report["status-code"] }
        : {}),
      detail: `${directive} (${disposition})`,
    });
    return new NextResponse(null, { status: 204 });
  }

  const reportingApi = z
    .array(ReportingApiItemSchema)
    .max(10)
    .safeParse(parsedJson);
  if (reportingApi.success && reportingApi.data.length > 0) {
    for (const item of reportingApi.data.slice(0, MAX_REPORTS_PER_BATCH)) {
      const directive = sanitizeDirective(item.body?.effectiveDirective);
      const disposition = sanitizeDirective(item.body?.disposition);
      logServerEvent("warn", {
        category: "csp_violation",
        route: "/api/csp-report",
        code: "csp_violation_reported",
        ...(item.body?.statusCode !== undefined
          ? { status: item.body.statusCode }
          : {}),
        detail: `${directive} (${disposition})`,
      });
    }
    return new NextResponse(null, { status: 204 });
  }

  return NextResponse.json(
    { error: "Unsupported CSP report format." },
    { status: 400 },
  );
}
