export type CheckResult = { statusCode: number | null; responseTimeMs: number | null; isUp: boolean; errorMessage: string | null };
type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export const isSuccessfulStatus = (statusCode: number) => statusCode >= 200 && statusCode < 400;

function describeNetworkError(error: unknown) {
  if (error instanceof DOMException && error.name === "TimeoutError") return "Request timed out";
  if (error instanceof Error) {
    const code = (error as Error & { cause?: { code?: string } }).cause?.code;
    if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "DNS lookup failed";
    if (code && ["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH"].includes(code)) return "Connection failed";
    if (code?.startsWith("ERR_TLS") || code === "CERT_HAS_EXPIRED" || code === "DEPTH_ZERO_SELF_SIGNED_CERT") return "TLS/SSL validation failed";
    return error.message.slice(0, 500);
  }
  return "Request failed";
}

export async function checkMonitorUrl(url: string, fetcher: FetchLike = fetch): Promise<CheckResult> {
  const startedAt = performance.now();
  try {
    const response = await fetcher(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "User-Agent": "SitePulse/1.0" } });
    return { statusCode: response.status, responseTimeMs: Math.round(performance.now() - startedAt), isUp: isSuccessfulStatus(response.status), errorMessage: null };
  } catch (error) {
    return { statusCode: null, responseTimeMs: Math.round(performance.now() - startedAt), isUp: false, errorMessage: describeNetworkError(error) };
  }
}

export type Transition = "NONE" | "DOWN" | "RECOVERY";

// A single failed check reports DEGRADED (the caller derives this for display), not DOWN — an
// incident only opens once `consecutiveFailures` reaches the configured threshold. This absorbs
// transient blips instead of alerting on the first bad check.
export function determineTransition(isUp: boolean, hasOpenIncident: boolean, consecutiveFailures: number, failureThreshold: number): Transition {
  if (!isUp && !hasOpenIncident && consecutiveFailures >= failureThreshold) return "DOWN";
  if (isUp && hasOpenIncident) return "RECOVERY";
  return "NONE";
}

export function isDue(lastCheckedAt: Date | null, intervalSeconds: number, now = Date.now()) { return !lastCheckedAt || now - lastCheckedAt.getTime() >= intervalSeconds * 1_000; }
