export function uptimePercent(checks: { isUp: boolean }[]) {
  if (!checks.length) return null;
  return (checks.filter((check) => check.isUp).length / checks.length) * 100;
}

export function formatUptime(value: number | null) {
  return value === null ? "—" : `${value.toFixed(value === 100 ? 0 : 2)}%`;
}

export function formatResponseTime(value: number | null | undefined) {
  return value == null ? "—" : `${value} ms`;
}

export function formatDate(value: Date | null | undefined) {
  return value ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(value) : "Not checked yet";
}
