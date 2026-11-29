export type LogLevel = "info" | "warn" | "error";

export type ServerLogEvent = {
  category:
    | "api_error"
    | "rate_limit"
    | "origin_rejected"
    | "validation_error"
    | "ai_fallback"
    | "csp_violation";
  route: string;
  code: string;
  status?: number;
  detail?: string;
};

/**
 * Emit a structured, privacy-conscious server log entry.
 * Never pass API keys, prompts, household data, or raw request bodies.
 */
export function logServerEvent(level: LogLevel, event: ServerLogEvent): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    category: event.category,
    route: event.route,
    code: event.code,
    ...(event.status !== undefined ? { status: event.status } : {}),
    ...(event.detail ? { detail: event.detail } : {}),
  };

  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
