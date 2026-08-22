import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { averageDuration, successPercent } from "@/lib/browser-test-metrics";
import { prisma } from "@/lib/prisma";
import { deriveStatus } from "@/lib/status";
import { formatDate, formatResponseTime, formatUptime, uptimePercent } from "@/lib/monitor-metrics";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");
  const isMember = { memberships: { some: { user: { email: session.user.email } } } } as const;
  const monitors = await prisma.monitor.findMany({ where: { workspace: isMember }, orderBy: { createdAt: "desc" }, include: { checks: { orderBy: { checkedAt: "desc" }, take: 1 }, incidents: { where: { resolvedAt: null }, take: 1 } } });
  const monitorIds = monitors.map((monitor) => monitor.id);
  const allChecks = monitorIds.length ? await prisma.monitorCheck.findMany({ where: { monitorId: { in: monitorIds } }, select: { monitorId: true, isUp: true } }) : [];
  const incidents = await prisma.incident.findMany({ where: { OR: [{ monitor: { workspace: isMember } }, { browserTest: { workspace: isMember } }] }, include: { monitor: { select: { name: true } }, browserTest: { select: { name: true } } }, orderBy: { startedAt: "desc" }, take: 5 });
  const browserTests = await prisma.browserTest.findMany({ where: { workspace: isMember }, orderBy: { createdAt: "desc" }, include: { runs: { orderBy: { timestamp: "desc" }, take: 20 }, incidents: { where: { resolvedAt: null }, take: 1 } } });
  const grouped = new Map<string, { isUp: boolean }[]>();
  allChecks.forEach((check) => grouped.set(check.monitorId, [...(grouped.get(check.monitorId) ?? []), check]));
  const monitorStatuses = monitors.map((monitor) => deriveStatus(monitor.isActive, monitor.incidents.length > 0, monitor.checks[0]?.isUp));
  const operational = monitorStatuses.filter((s) => s.state === "up").length;
  const down = monitorStatuses.filter((s) => s.state === "down").length;

  return <main className="app-shell">
    <header className="app-nav"><Link href="/dashboard" className="brand">SitePulse</Link><div className="nav-right"><span className="account-dot" /><span>{session.user.email}</span><Link href="/browser-tests/new" className="text-button">New browser test</Link><Link href="/monitors/new" className="primary-button">Add monitor</Link></div></header>
    <section className="dashboard-intro"><div><p className="kicker">Overview</p><h1>Everything is in view.</h1><p>Availability and performance across your monitored websites.</p></div><p className="refresh-label">Live checks every 5 minutes</p></section>
    <section className="metric-grid"><Metric label="Total monitors" value={String(monitors.length)} /><Metric label="Operational" value={String(operational)} tone="good" /><Metric label="Down" value={String(down)} tone={down ? "bad" : undefined} /><Metric label="Overall uptime" value={formatUptime(uptimePercent(allChecks))} /></section>
    {monitors.length === 0 ? <EmptyState /> : <>
      <section className="section-heading"><div><p className="kicker">Monitors</p><h2>Website health</h2></div><span>{monitors.length} total</span></section>
      <section className="monitor-table"><div className="table-head"><span>Website</span><span>Status</span><span>Uptime</span><span>Response time</span><span>Last checked</span><span /></div>
        {monitors.map((monitor) => { const check = monitor.checks[0]; const { state, label } = deriveStatus(monitor.isActive, monitor.incidents.length > 0, check?.isUp); return <Link href={"/monitors/" + monitor.id} className="table-row" key={monitor.id}><span className="website-cell"><span className={"status-dot " + state} /><span><strong>{monitor.name}</strong><small>{new URL(monitor.url).hostname}</small></span></span><span className={"status-" + state}>{label}</span><span>{formatUptime(uptimePercent(grouped.get(monitor.id) ?? []))}</span><span>{formatResponseTime(check?.responseTimeMs)}</span><span className="muted">{formatDate(check?.checkedAt)}</span><span className="row-arrow">→</span></Link>; })}
      </section>
    </>}
    <section className="incident-section"><div className="section-heading"><div><p className="kicker">Incidents</p><h2>Recent activity</h2></div><span>{incidents.length ? "Latest 5" : "All clear"}</span></div>{incidents.length ? <div className="incident-list">{incidents.map((incident) => <article key={incident.id}><span className={incident.resolvedAt ? "incident-mark resolved" : "incident-mark"} /><div><strong>{incident.monitor?.name ?? incident.browserTest?.name}</strong><p>{incident.resolvedAt ? "Recovered" : "Investigating"} · Started {formatDate(incident.startedAt)}</p></div><span>{incident.resolvedAt ? "Resolved" : "Open"}</span></article>)}</div> : <p className="quiet-state">No incidents yet. We’ll show outages here when they occur.</p>}</section>
    <section className="section-heading"><div><p className="kicker">Browser tests</p><h2>Scripted user journeys</h2></div><span>{browserTests.length} total</span></section>
    {browserTests.length === 0 ? <p className="quiet-state">No browser tests yet. <Link href="/browser-tests/new">Create one</Link> to check a full user flow, not just uptime.</p> : <section className="monitor-table"><div className="table-head"><span>Test</span><span>Status</span><span>Success rate</span><span>Avg. duration</span><span>Last run</span><span /></div>
      {browserTests.map((test) => { const run = test.runs[0]; const { state, label } = deriveStatus(test.isActive, test.incidents.length > 0, run?.success); return <Link href={"/browser-tests/" + test.id} className="table-row" key={test.id}><span className="website-cell"><span className={"status-dot " + state} /><span><strong>{test.name}</strong></span></span><span className={"status-" + state}>{label}</span><span>{formatUptime(successPercent(test.runs))}</span><span>{formatResponseTime(averageDuration(test.runs))}</span><span className="muted">{formatDate(run?.timestamp)}</span><span className="row-arrow">→</span></Link>; })}
    </section>}
  </main>;
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) { return <article className="metric"><span>{label}</span><strong className={tone}>{value}</strong></article>; }
function EmptyState() { return <section className="empty-monitor-state"><span className="empty-orbit"><i /></span><p className="kicker">Your workspace is ready</p><h2>Start with a website.</h2><p>SitePulse will check availability, record performance, and keep an incident timeline for you.</p><Link href="/monitors/new" className="primary-button">Add your first monitor</Link></section>; }
