// Down means a confirmed incident is open (the failure streak reached the threshold). Degraded
// means the most recent run failed but hasn't reached that threshold yet — still worth surfacing,
// but not yet alert-worthy. This mirrors the UP -> DEGRADED -> DOWN state machine.
export function deriveStatus(isActive: boolean, hasOpenIncident: boolean, latestSuccess: boolean | undefined) {
  if (!isActive) return { state: "paused", label: "Paused" };
  if (hasOpenIncident) return { state: "down", label: "Down" };
  if (latestSuccess === true) return { state: "up", label: "Operational" };
  if (latestSuccess === false) return { state: "degraded", label: "Degraded" };
  return { state: "unknown", label: "Pending" };
}
