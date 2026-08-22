import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { BrowserTestActions } from "@/components/dashboard/browser-test-actions";
import { authOptions } from "@/lib/auth";
import { averageDuration, successPercent } from "@/lib/browser-test-metrics";
import { formatDate, formatResponseTime, formatUptime } from "@/lib/monitor-metrics";
import { prisma } from "@/lib/prisma";
import { deriveStatus } from "@/lib/status";
import type { BrowserTestStep } from "@/worker/browser-test-schema";

function describeStep(step: BrowserTestStep) {
  if (step.type === "navigate") return `Navigate to ${step.url}`;
  if (step.type === "click") return `Click ${step.selector}`;
  if (step.type === "fill") return `Fill ${step.selector} with "${step.value}"`;
  if (step.type === "assertText") return `Assert text "${step.text}"${step.selector ? ` in ${step.selector}` : ""}`;
  return `Assert URL is ${step.url}`;
}

export default async function BrowserTestDetailPage({ params }: { params: Promise<{ browserTestId: string }> }) {
  const session = await getServerSession(authOptions); if (!session?.user?.email) redirect("/login");
  const { browserTestId } = await params;
  const test = await prisma.browserTest.findFirst({ where: { id: browserTestId, workspace: { memberships: { some: { user: { email: session.user.email } } } } }, include: { runs: { orderBy: { timestamp: "desc" }, take: 60 }, incidents: { orderBy: { startedAt: "desc" }, take: 20 } } });
  if (!test) notFound();
  const steps = test.steps as unknown as BrowserTestStep[];
  const current = test.runs[0];
  const rate = successPercent(test.runs);
  const avgDuration = averageDuration(test.runs);
  const target = steps.find((step) => step.type === "navigate")?.url;
  const hasOpenIncident = Boolean(test.incidents[0] && !test.incidents[0].resolvedAt);
  const { state, label } = deriveStatus(test.isActive, hasOpenIncident, current?.success);

  return <main className="app-shell">
    <header className="app-nav"><Link href="/dashboard" className="brand">SitePulse</Link><div className="nav-right"><Link href="/dashboard" className="back-link">← All monitors</Link><Link href="/browser-tests/new" className="primary-button">New browser test</Link></div></header>
    <section className="detail-intro"><div><p className="kicker">Browser test</p><h1>{test.name}</h1>{target && <a href={target} target="_blank" rel="noreferrer">{target} ↗</a>}</div><div className="current-state"><span className={"status-dot " + state} /><div><span>{current ? label : "Waiting for first run"}</span><small>{formatDate(current?.timestamp)}</small></div></div></section>
    <section className="detail-metrics"><Metric label="Success rate" value={formatUptime(rate)} /><Metric label="Avg. duration" value={formatResponseTime(avgDuration)} /><Metric label="Runs recorded" value={String(test.runs.length)} /></section>
    <section className="panel-heading"><div><p className="kicker">Script</p><h2>What this test does</h2></div><span>{steps.length} steps</span></section>
    <ol className="step-preview">{steps.map((step, index) => <li key={index}>{index + 1}. {describeStep(step)}</li>)}</ol>
    <div className="detail-columns"><section><div className="panel-heading"><div><p className="kicker">History</p><h2>Recent runs</h2></div></div><div className="check-list">{test.runs.length ? test.runs.slice(0, 12).map((run) => { const isWorkerFailure = run.reason === "WORKER"; return <article key={run.id}><span className={"status-dot " + (run.success ? "up" : isWorkerFailure ? "unknown" : "down")} /><span>{run.success ? "Passed" : isWorkerFailure ? "Inconclusive — SitePulse error, not your site" : run.error ?? "Failed"}{run.screenshotRef && <> · <a href={`/api/browser-tests/${test.id}/runs/${run.id}/screenshot`} target="_blank" rel="noreferrer">Screenshot</a></>}</span><span>{formatResponseTime(run.durationMs)}</span><time>{formatDate(run.timestamp)}</time></article>; }) : <p className="quiet-state">No runs yet.</p>}</div></section><section><div className="panel-heading"><div><p className="kicker">Incidents</p><h2>Outage history</h2></div></div><div className="check-list">{test.incidents.length ? test.incidents.map((incident) => <article key={incident.id}><span className={"status-dot " + (incident.resolvedAt ? "up" : "down")} /><span>{incident.resolvedAt ? "Recovered" : "Open incident"}</span><time>{formatDate(incident.startedAt)}</time></article>) : <p className="quiet-state">No incidents recorded.</p>}</div></section></div>
    <section className="configure-panel"><div><p className="kicker">Configure test</p><h2>Test settings</h2><p>Runs every {Math.round(test.intervalSeconds / 60)} minutes. Alerts after {test.failureThreshold} consecutive failed {test.failureThreshold === 1 ? "run" : "runs"}. {test.isActive ? "This test is active." : "This test is paused."}</p></div><BrowserTestActions browserTestId={test.id} isActive={test.isActive} /></section>
  </main>;
}

function Metric({ label, value }: { label: string; value: string }) { return <article className="metric"><span>{label}</span><strong>{value}</strong></article>; }
