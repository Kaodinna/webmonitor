@AGENTS.md

# CLAUDE.md — SitePulse

Source of truth for SitePulse, built from the v1.0 build-ready PRD (22 Aug 2026). Read this before making architectural decisions, adding dependencies, or changing scope. This supersedes the earlier proposal-based CLAUDE.md — the PRD is more specific and should win on any conflict.

## Product thesis

A website can return HTTP 200 while checkout, login, booking, forms, or payment integrations are broken. SitePulse continuously tests websites like a real customer: deterministic checks (HTTP/DNS/TLS/API/latency) plus Playwright browser journeys, with an AI layer for discovery, diagnosis, and repair suggestions.

**North star:** Know when something important on your website breaks — before your customers tell you.

**Key rule, never violate this:** Never tell a customer a website is fully working merely because an HTTP request succeeded. Infrastructure health and business-function health are always reported separately.

## Product principles

- Evidence first — every incident shows exactly what failed and why.
- AI assists; deterministic checks decide pass/fail. Always.
- Secure by default — monitored websites are untrusted execution targets.
- Progressive complexity — URL monitoring first, synthetic journeys second.
- Agency-friendly — one customer manages many client sites.

## Non-goals for MVP (do not build these)

- Testing every possible interaction on a site.
- Replacing a full QA department.
- Running destructive actions on production sites.
- Automatically changing customer websites.
- Guaranteeing a site is bug-free.
- Becoming a full APM product.

## Tech stack (exact — do not substitute without discussion)

- Next.js App Router + TypeScript
- Tailwind + shadcn/ui
- PostgreSQL + Prisma
- Redis + BullMQ
- Node.js workers (separate from web app)
- Playwright (isolated browser workers)
- Object storage for evidence (screenshots, traces)
- Transactional email
- Stripe Billing (Checkout + Customer Portal + webhooks)
- OpenAI Responses API, behind an internal provider-agnostic adapter
- Sentry/OpenTelemetry-compatible observability

## Repository layout

```
sitepulse/
  apps/web              — Next.js app + API routes
  apps/worker           — HTTP/DNS/TLS/API check workers
  apps/browser-worker   — Playwright journey execution, isolated/sandboxed
  packages/db           — Prisma schema + client
  packages/monitor-core — deterministic check logic
  packages/journey-engine — Playwright journey execution + assertions
  packages/ai           — provider-agnostic AI adapter (discovery/diagnosis/repair)
  packages/notifications
  packages/security      — SSRF guards, sandboxing helpers, credential encryption
  packages/shared
  prisma
  tests
  infra
  docs
```

Keep `apps/browser-worker` architecturally isolated from `apps/web` — it executes untrusted third-party pages and must be independently scalable, sandboxable, and resource-limited.

## Core architecture

```
Browser / Dashboard
      |
Next.js Web/API
      |
PostgreSQL/Prisma        Redis/BullMQ
                              |
                  +-----------+-----------+
                  |                       |
             HTTP Worker            Browser Worker
          (DNS/TLS/API)              (Playwright)
                  |                       |
                  +-----------+-----------+
                              |
                     Result / Evidence
                              |
                  +-----------+-----------+
                  |                       |
           Incident Engine           AI Workers
                  |                       |
            Notifications      OpenAI Responses API
```

## Non-negotiable AI principle

AI is never the sole source of truth for pass/fail. Deterministic assertions decide whether a test passed. AI's job is discovery, planning, diagnosis, explanation, incident clustering, and repair proposals — never grading the check itself.

AI safety rules:
- Bound AI inputs to sanitized evidence only.
- Never include secrets in prompts.
- Validate every AI output against a JSON schema before use.
- AI cannot execute arbitrary shell commands.
- AI cannot access private networks.
- Destructive browser actions are disabled by default.
- Repair proposals must pass deterministic validation before activation — never auto-apply an AI repair.
- Log model/version and evaluation metadata for every AI call.

### AI agents

| Agent | Input | Output |
|---|---|---|
| Discovery | Site evidence | Candidate critical journeys (JSON, with confidence + rationale) |
| Journey planner | User goal + evidence | Structured Playwright plan |
| Diagnosis | Failure evidence + baseline | Probable cause + confidence + customer impact |
| Summarizer | Incident events | Human-readable incident summary |
| Repair | Failed step + new evidence | Proposed updated step (requires customer approval before activation) |

Prompt rules:
- **Discovery:** reason only from supplied website evidence; prefer high-value non-destructive journeys; never invent selectors; return only the schema; mark uncertainty explicitly.
- **Diagnosis:** separate facts from hypotheses; use only supplied evidence; state confidence; never claim an unsupported root cause.
- **Repair:** propose changes only; validate deterministically in a sandbox; require explicit customer approval before activation.

## Data model (core entities)

User · Workspace · Membership · Monitor · MonitorCheck · Journey · JourneyStep · JourneyRun · Evidence · Incident · IncidentEvent · AiAnalysis · Notification · ApiCredential · UsageRecord · Subscription

Key indexes: `MonitorCheck(monitorId, checkedAt DESC)`, `JourneyRun(journeyId, startedAt DESC)`, `Incident(workspaceId, status, startedAt DESC)`, `UsageRecord(workspaceId, metric, period)`, `Evidence(runId, type)`.

Retention starting point: 7 days free, 30 days starter, 90 days pro, 365 days agency. Screenshots/traces should retain for less time than aggregate metrics to control storage cost.

## Failure state machine

```
UP -> failed run -> DEGRADED -> confirmed failures -> DOWN
DOWN -> successful recovery -> RECOVERED -> UP
```

False-positive controls:
- Configurable consecutive-failure threshold before opening an incident, especially for critical journeys.
- Distinguish target failure from SitePulse worker failure (reason codes).
- Maintenance windows suppress alerting.
- Compare against a recent successful baseline before declaring failure.

Notification anti-spam: exactly one initial alert per incident, one recovery notification, optional escalation after a configurable duration, group related failures into a single incident rather than re-alerting.

## Security requirements — mandatory from day one, not hardening added later

SitePulse executes browser sessions against untrusted, internet-accessible targets. Treat this threat model as core scope:

- Block localhost, loopback, private/link-local ranges, and cloud metadata endpoints.
- Validate DNS and resolved IPs before connecting; re-check redirect destinations (a redirect can point at a private IP even if the original URL didn't).
- Isolate browser workers in restricted containers.
- Limit CPU, memory, execution time, and page count per run.
- No arbitrary filesystem access from browser workers.
- Short-lived signed execution tokens for worker jobs.
- Encrypt credentials at rest (API credentials, journey test-login secrets).
- Rate-limit monitor creation and execution to prevent abuse.
- Require domain ownership verification before advanced scanning features.
- Audit sensitive actions.
- Sanitize HTML, logs, and screenshots before storage/display.

Production safety: read-only browser execution by default, no real payments/orders ever triggered, no destructive form submissions, test credentials only for authenticated journeys, explicit allowlists for domains/environments.

## MVP delivery plan — build in this order

**Phase 0 — Foundation:** repo/CI, Next.js shell, Postgres/Prisma, auth/workspaces, basic deployment.

**Phase 1 — HTTP monitoring:** monitor CRUD, immediate checks, scheduler, history, uptime, incident engine, email alerts.

**Phase 2 — Browser journeys:** Playwright worker, journey model, manual builder, assertions, screenshots/traces.

**Phase 3 — AI:** discovery, natural-language planner, diagnosis, incident summaries, repair proposals with deterministic validation.

**Phase 4 — Monetization:** Stripe, usage limits, plan enforcement, customer portal.

**Phase 5 — Growth:** agency workspaces, client reports, Slack/webhooks, multi-region, status pages, public API.

**Recommended first slice — do this before anything else:** signup → add URL → check → dashboard → incident → email alert. Do not build out the full architecture before this path works end-to-end.

## API surface (initial)

```
POST   /api/monitors
GET    /api/monitors
GET    /api/monitors/:id
PATCH  /api/monitors/:id
DELETE /api/monitors/:id
POST   /api/monitors/:id/check
POST   /api/journeys
POST   /api/journeys/discover
POST   /api/journeys/:id/run
GET    /api/incidents
GET    /api/incidents/:id
POST   /api/incidents/:id/acknowledge
POST   /api/ai/diagnose
GET    /api/usage
POST   /api/billing/checkout
POST   /api/billing/webhook
```

## Pricing (server-enforced, never trust client-side plan state)

| Feature | Free | Starter $5 | Pro $15 | Agency $39 |
|---|---|---|---|---|
| Monitors | 1 | 10 | 50 | 200 |
| HTTP interval | 10m | 5m | 1m | 1m |
| Journeys | 1 | 5 | 25 | 100 |
| Journey interval | 30m | 15m | 5m | 1m |
| History | 7d | 30d | 90d | 365d |
| AI discovery/diagnosis | Limited | Yes | Yes | Yes |
| Team members | 1 | 1 | 5 | 20 |
| Webhooks | – | – | Yes | Yes |

Cost discipline: major variable costs are browser execution, storage, email, DB/queue infra, and AI. Do not call AI on every successful check — invoke it mainly for discovery, confirmed incidents, and repair workflows. Keep healthy-site monitoring cheap.

## Testing requirements

- Unit tests: monitoring logic, assertions, retries, state transitions.
- Integration tests: database, Redis, notifications.
- Browser tests: against a controlled fixture site.
- E2E: signup → monitor → incident → recovery.
- Security tests: SSRF, redirects, authz, tenant isolation.
- AI evals: against a fixed dataset (precision/recall on discovery, schema-valid rate, known-root-cause agreement on diagnosis, unsupported-claim/hallucination rate, validated-repair rate, cost per discovery/incident).

**Fixture site (build early, use throughout):** must contain a working checkout, a broken checkout, a slow API, a missing button, a JS error, a 500 endpoint, a redirect loop, a changed selector, and latency scenarios. CI runs SitePulse against these fixtures rather than real third-party sites.

## Acceptance criteria (build-ready — use these as Definition of Done)

| ID | Requirement | Acceptance |
|---|---|---|
| AC-01 | Create monitor | Valid URL gets first result |
| AC-02 | Downtime | 500 fixture opens incident |
| AC-03 | Recovery | Recovered fixture closes incident |
| AC-04 | Latency | Slow fixture records/flags latency |
| AC-05 | Journey | Passing fixture completes |
| AC-06 | Journey failure | Failure includes step + evidence |
| AC-07 | Evidence | Screenshot/trace securely viewable |
| AC-08 | AI discovery | Schema-valid candidate journey |
| AC-09 | AI diagnosis | Diagnosis cites supplied evidence |
| AC-10 | AI repair | Repair passes deterministic validation |
| AC-11 | SSRF | Private targets blocked |
| AC-12 | Tenant isolation | Workspace A cannot read Workspace B |
| AC-13 | Billing | Limits enforced server-side |
| AC-14 | Notifications | Exactly one initial alert per incident |
| AC-15 | Idempotency | Retries do not duplicate incidents |

## Deployment gates (every deploy)

Typecheck → lint → unit tests → integration tests → browser fixture suite → security tests → migration review → worker health checks → post-deploy smoke test.

Reliability requirements: automated DB backups with tested restores, idempotent queue jobs, evidence artifacts (screenshots/traces) treated as evidence with defined retention — never the primary source of uptime truth.

## SLO targets

Scheduled jobs 99.9% within window · HTTP execution 99.9% · Browser execution 99.5% · Alert delivery 99% within 2 minutes · Dashboard 99.9%.

## Working agreement for implementation agents (Claude Code / Codex)

Before each milestone: inspect existing code, explain which files will change, implement, run tests/typecheck/lint, summarize changes, list risks.

- Never silently change architecture or substitute a stack component.
- Never treat an LLM response as deterministic test truth.
- Multi-tenant isolation, SSRF protection, and browser sandboxing are non-negotiable — do not defer them to "later hardening."
- No destructive browser actions by default, ever.
- Every core service needs tests before being considered done.

## Milestone order (for implementation agents)

1. Architecture/schema
2. Auth/workspaces
3. Monitor CRUD
4. HTTP worker
5. Scheduler
6. Incident engine
7. Notifications
8. Playwright worker
9. Journey engine
10. Evidence storage
11. AI discovery
12. AI diagnosis
13. Stripe
14. Security hardening
15. E2E tests
16. Production deployment

## Success metrics to keep visible

Activation ≥60% (first monitor created) · time-to-value <3 minutes · alert precision ≥95% actionable/confirmed · paid conversion 5–10% of activated users · 90-day paid retention ≥70% · websites-per-paid-account trending up (this is the agency/freelancer expansion loop the business model depends on).
