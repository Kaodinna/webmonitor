import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { MonitorActions } from "@/components/dashboard/monitor-actions";
import { authOptions } from "@/lib/auth";
import { formatDate, formatResponseTime, formatUptime, uptimePercent } from "@/lib/monitor-metrics";
import { prisma } from "@/lib/prisma";
import { deriveStatus } from "@/lib/status";

export default async function MonitorDetailPage({ params }: { params: Promise<{ monitorId: string }> }) {
  const session = await getServerSession(authOptions); if (!session?.user?.email) redirect("/login");
  const { monitorId } = await params;
  const monitor = await prisma.monitor.findFirst({ where: { id: monitorId, workspace: { memberships: { some: { user: { email: session.user.email } } } } }, include: { checks: { orderBy: { checkedAt: "desc" }, take: 60 }, incidents: { orderBy: { startedAt: "desc" }, take: 20 } } });
  if (!monitor) notFound();
  const current = monitor.checks[0]; const uptime = uptimePercent(monitor.checks); const points = [...monitor.checks].reverse(); const max = Math.max(...points.map((check) => check.responseTimeMs ?? 0), 1);
  const hasOpenIncident = Boolean(monitor.incidents[0] && !monitor.incidents[0].resolvedAt);
  const { state, label } = deriveStatus(monitor.isActive, hasOpenIncident, current?.isUp);
  return <main className="app-shell">
    <header className="app-nav"><Link href="/dashboard" className="brand">SitePulse</Link><div className="nav-right"><Link href="/dashboard" className="back-link">← All monitors</Link><Link href="/monitors/new" className="primary-button">Add monitor</Link></div></header>
    <section className="detail-intro"><div><p className="kicker">Monitor</p><h1>{monitor.name}</h1><a href={monitor.url} target="_blank" rel="noreferrer">{monitor.url} ↗</a></div><div className="current-state"><span className={"status-dot " + state} /><div><span>{current ? label : "Waiting for first check"}</span><small>{formatDate(current?.checkedAt)}</small></div></div></section>
    <section className="detail-metrics"><Metric label="Uptime" value={formatUptime(uptime)} /><Metric label="Response time" value={formatResponseTime(current?.responseTimeMs)} /><Metric label="Checks recorded" value={String(monitor.checks.length)} /></section>
    <section className="chart-panel"><div className="panel-heading"><div><p className="kicker">Performance</p><h2>Response time</h2></div><span>Last {monitor.checks.length} checks</span></div>{points.length ? <div className="bar-chart">{points.map((check) => <span key={check.id} title={formatResponseTime(check.responseTimeMs)} className={check.isUp ? "chart-bar" : "chart-bar failed"} style={{ height: Math.max(6, ((check.responseTimeMs ?? max) / max) * 100) + "%" }} />)}</div> : <p className="quiet-state">Performance data will appear after the first check.</p>}</section>
    <div className="detail-columns"><section><div className="panel-heading"><div><p className="kicker">History</p><h2>Recent checks</h2></div></div><div className="check-list">{monitor.checks.length ? monitor.checks.slice(0, 12).map((check) => <article key={check.id}><span className={"status-dot " + (check.isUp ? "up" : "down")} /><span>{check.isUp ? "Operational" : check.errorMessage ?? "Check failed"}</span><span>{formatResponseTime(check.responseTimeMs)}</span><time>{formatDate(check.checkedAt)}</time></article>) : <p className="quiet-state">No checks yet.</p>}</div></section><section><div className="panel-heading"><div><p className="kicker">Incidents</p><h2>Outage history</h2></div></div><div className="check-list">{monitor.incidents.length ? monitor.incidents.map((incident) => <article key={incident.id}><span className={"status-dot " + (incident.resolvedAt ? "up" : "down")} /><span>{incident.resolvedAt ? "Recovered" : "Open incident"}</span><time>{formatDate(incident.startedAt)}</time></article>) : <p className="quiet-state">No incidents recorded.</p>}</div></section></div>
    <section className="configure-panel"><div><p className="kicker">Configure monitor</p><h2>Monitoring settings</h2><p>Checks run every {Math.round(monitor.intervalSeconds / 60)} minutes. Alerts after {monitor.failureThreshold} consecutive failed {monitor.failureThreshold === 1 ? "check" : "checks"}. {monitor.isActive ? "This monitor is active." : "This monitor is paused."}</p></div><MonitorActions monitorId={monitor.id} isActive={monitor.isActive} /></section>
  </main>;
}

function Metric({ label, value }: { label: string; value: string }) { return <article className="metric"><span>{label}</span><strong>{value}</strong></article>; }
