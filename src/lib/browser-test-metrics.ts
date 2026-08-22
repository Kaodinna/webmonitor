export function successPercent(runs: { success: boolean }[]) {
  if (!runs.length) return null;
  return (runs.filter((run) => run.success).length / runs.length) * 100;
}

export function averageDuration(runs: { durationMs: number }[]) {
  if (!runs.length) return null;
  return Math.round(runs.reduce((total, run) => total + run.durationMs, 0) / runs.length);
}
