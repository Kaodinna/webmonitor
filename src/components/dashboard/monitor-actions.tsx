"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function MonitorActions({ monitorId, isActive }: { monitorId: string; isActive: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function update() {
    setBusy(true);
    const response = await fetch("/api/monitors/" + monitorId, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive: !isActive }) });
    setBusy(false);
    if (response.ok) router.refresh();
  }
  async function remove() {
    if (!confirm("Remove this monitor and its history?")) return;
    setBusy(true);
    const response = await fetch("/api/monitors/" + monitorId, { method: "DELETE" });
    if (response.ok) router.push("/dashboard"); else setBusy(false);
  }
  return <div className="monitor-actions"><button className="text-button" onClick={update} disabled={busy}>{isActive ? "Pause" : "Resume"}</button><button className="text-button danger" onClick={remove} disabled={busy}>Remove</button></div>;
}
