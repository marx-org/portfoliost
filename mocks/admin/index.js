import { requireAuth } from "../lib/auth.js"
import { nowIso, uuid } from "../lib/http.js"
import { DEMO_RATES, DEMO_FX_DATE } from "../lib/demo-fx.js"

// D55-4 — representative topology data for local development and mock-API
// tests. Services cover every health state (healthy/degraded/down/unknown) and
// every impl value so the visual review shows all node types.
const TOPOLOGY_SERVICES = [
  { name: "portfoliost-admin",       reachable: true,  impl: "real", version: "1.6.20", replicas: { desired: 2, ready: 2 }, restarts: 0 },
  { name: "portfoliost-users-auth",  reachable: true,  impl: "real", version: "1.6.20", replicas: { desired: 2, ready: 2 }, restarts: 0 },
  { name: "portfoliost-wallets",     reachable: true,  impl: "real", version: "1.6.20", replicas: { desired: 2, ready: 1 }, restarts: 0 },
  { name: "portfoliost-instruments", reachable: true,  impl: "real", version: "1.6.20", replicas: { desired: 1, ready: 1 }, restarts: 7 },
  { name: "openst",                  reachable: false, impl: "unknown", version: "unreachable" },
  { name: "cachest",                 reachable: true,  impl: "mock", version: "1.6.20", replicas: null, restarts: null },
]

const TOPOLOGY_TRAFFIC = [
  { name: "portfoliost-admin",       requestsPerMin: 4.2,  errorRate: 0,    p99LatencyMs: 110, source: "otel" },
  { name: "portfoliost-users-auth",  requestsPerMin: 28.0, errorRate: 0,    p99LatencyMs: 45,  source: "otel" },
  { name: "portfoliost-wallets",     requestsPerMin: 11.5, errorRate: 0.02, p99LatencyMs: 180, source: "otel" },
  { name: "portfoliost-instruments", requestsPerMin: 62.0, errorRate: 0,    p99LatencyMs: 90,  source: "otel" },
  { name: "openst",                  requestsPerMin: 0,    errorRate: 0,    p99LatencyMs: 0,   source: "none" },
  { name: "cachest",                 requestsPerMin: 30.0, errorRate: 0,    p99LatencyMs: 55,  source: "otel" },
]

const CACHEST_PROVIDERS = [
  { provider: "openst",                   p99LatencyMs: 320 },
  { provider: "alphavantage.co",          p99LatencyMs: 640 },
  { provider: "financialmodelingprep.com", p99LatencyMs: 380 },
  { provider: "dividendhistory.org",       p99LatencyMs: 520 },
]

const DATASETS = [
  "daily_world",
  "daily_us",
  "daily_uk",
  "daily_jp",
  "daily_hk",
  "daily_pl",
  "daily_hu",
  "daily_macro",
]

function isValidDataset(v) {
  return typeof v === "string" && DATASETS.includes(v)
}

// In-memory state for mock: pending uploads + job status per dataset
const uploads = new Map()    // uploadId → { dataset, size }
const jobStatus = new Map()  // dataset  → "Running" | "Succeeded" | "Failed" | null
const jobLog    = new Map()  // dataset  → { latestDate, importedAt, rowsDeleted }

// Pre-seed daily_us as already imported
jobLog.set("daily_us", { latestDate: "2026-08-28", importedAt: "2026-08-28T14:32:00Z", rowsDeleted: 142 })

export function register(app) {
  // GET /api/admin/currencies/rates — paged EUR-based reference rates (D47).
  // Mirrors the wallets module admin endpoint shape (AdminFxRatesResponse).
  app.get("/api/admin/currencies/rates", (ctx) => {
    if (!requireAuth(ctx)) return
    const page = Math.max(1, parseInt(ctx.query.page ?? "1", 10))
    const perPage = Math.min(200, Math.max(1, parseInt(ctx.query.per_page ?? "50", 10)))
    const quote = String(ctx.query.quote_currency ?? "").toUpperCase()
    const dateFrom = ctx.query.date_from
    const dateTo = ctx.query.date_to

    const all = Object.entries(DEMO_RATES)
      .filter(([ccy]) => !quote || ccy === quote)
      .map(([quoteCurrency, rate]) => ({
        date: DEMO_FX_DATE,
        baseCurrency: "EUR",
        quoteCurrency,
        rate,
      }))
      .filter((r) => (!dateFrom || r.date >= dateFrom) && (!dateTo || r.date <= dateTo))

    const total = all.length
    const totalPages = Math.ceil(total / perPage)
    const items = all.slice((page - 1) * perPage, page * perPage)
    ctx.res.json({ items, pagination: { total, page, per_page: perPage, total_pages: totalPages } })
  })

  // POST /api/admin/jobs/stooq-import/upload
  app.post("/api/admin/jobs/stooq-import/upload", (ctx) => {
    if (!requireAuth(ctx)) return

    // In the mock, FormData is parsed as body fields
    const dataset = ctx.body?.dataset
    if (!isValidDataset(dataset)) {
      return ctx.res.status(400).json({ error: `Invalid dataset. Must be one of: ${DATASETS.join(", ")}` })
    }

    const fileName = ctx.body?.fileName ?? "upload.zip"
    if (!String(fileName).toLowerCase().endsWith(".zip")) {
      return ctx.res.status(400).json({ error: "File must be a .zip archive" })
    }

    const uploadId = uuid()
    const sizeBytes = Number(ctx.body?.size ?? 100000)
    uploads.set(uploadId, { dataset, sizeBytes })
    ctx.res.json({ uploadId, dataset, sizeBytes })
  })

  // POST /api/admin/jobs/stooq-import/run
  app.post("/api/admin/jobs/stooq-import/run", (ctx) => {
    if (!requireAuth(ctx)) return

    const { dataset, uploadId } = ctx.body ?? {}
    if (!isValidDataset(dataset)) {
      return ctx.res.status(400).json({ error: "Invalid dataset" })
    }
    if (!uploadId || !uploads.has(uploadId)) {
      return ctx.res.status(404).json({ error: "Upload not found. Upload the file first." })
    }
    if (jobStatus.get(dataset) === "Running") {
      const jobName = `stooq-importer-${dataset.replace(/_/g, "-")}`
      return ctx.res.status(409).json({ error: `A ${jobName} job is already running` })
    }

    // Simulate: set Running, then auto-complete after 3 seconds (mock only)
    jobStatus.set(dataset, "Running")
    setTimeout(() => {
      jobStatus.set(dataset, "Succeeded")
      jobLog.set(dataset, {
        latestDate: new Date().toISOString().slice(0, 10),
        importedAt: nowIso(),
        rowsDeleted: Math.floor(Math.random() * 200),
      })
      uploads.delete(uploadId)
    }, 3000)

    const jobName = `stooq-importer-${dataset.replace(/_/g, "-")}`
    ctx.res.json({ jobName, namespace: "pfire", status: "Running" })
  })

  // GET /api/admin/jobs/stooq-import/status?dataset=...
  app.get("/api/admin/jobs/stooq-import/status", (ctx) => {
    if (!requireAuth(ctx)) return

    const dataset = ctx.query?.dataset
    if (!isValidDataset(dataset)) {
      return ctx.res.status(400).json({ error: "Invalid dataset" })
    }

    const status = jobStatus.get(dataset) ?? "NotFound"
    const jobName = `stooq-importer-${dataset.replace(/_/g, "-")}`
    const isRunning = status === "Running"
    ctx.res.json({
      dataset,
      jobName,
      status,
      details: { active: isRunning ? 1 : 0, succeeded: status === "Succeeded" ? 1 : 0, failed: status === "Failed" ? 1 : 0 },
    })
  })

  // GET /api/admin/jobs/stooq-import/log
  app.get("/api/admin/jobs/stooq-import/log", (ctx) => {
    if (!requireAuth(ctx)) return

    const log = DATASETS.map((dataset) => {
      const entry = jobLog.get(dataset)
      return {
        dataset,
        latestDate:  entry?.latestDate  ?? null,
        importedAt:  entry?.importedAt  ?? null,
        rowsDeleted: entry?.rowsDeleted ?? null,
      }
    })
    ctx.res.json(log)
  })

  // GET /api/admin/topology/status — live service health overlay (D55-4 / step 2).
  app.get("/api/admin/topology/status", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json({ services: TOPOLOGY_SERVICES, fetchedAt: nowIso() })
  })

  // GET /api/admin/topology/traffic — per-service request metrics overlay (D55-4 / step 3).
  app.get("/api/admin/topology/traffic", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json({ services: TOPOLOGY_TRAFFIC, cachestProviders: CACHEST_PROVIDERS, fetchedAt: nowIso() })
  })

  // GET /api/admin/recalc/status — recalculation queue fixture (pfire-docs #312).
  // Exercises every branch the Admin → Recalculation tab renders: an ACTIVE
  // pass, two queued positions, the mutation-coalescing grace window (the one
  // state the persisted status cannot show — it still reads `complete`), a
  // failed pass with its error message, and a portfolio with no persisted rows
  // yet. Deterministic ids/timestamps so e2e assertions are stable.
  app.get("/api/admin/recalc/status", (ctx) => {
    if (!requireAuth(ctx)) return
    const R = {
      top10:  "00000000-0000-4000-8000-000000000a10",
      ibkr:   "00000000-0000-4000-8000-000000000a11",
      ikeM:   "00000000-0000-4000-8000-000000000a12",
      xtb:    "00000000-0000-4000-8000-000000000a13",
      ikeB:   "00000000-0000-4000-8000-000000000a14",
      tmp:    "00000000-0000-4000-8000-000000000a15",
      virt:   "00000000-0000-4000-8000-000000000a16",
    }
    ctx.res.json({
      generatedAt: nowIso(),
      runner: {
        active: { portfolioId: R.top10, startedAt: "2026-12-16T21:40:12.000Z" },
        queued: [
          { portfolioId: R.ibkr, enqueuedAt: "2026-12-16T21:39:58.000Z" },
          { portfolioId: R.ikeM, enqueuedAt: "2026-12-16T21:39:58.000Z" },
          { portfolioId: R.virt, enqueuedAt: "2026-12-16T21:39:58.000Z" },
        ],
        gracePending: [R.xtb],
      },
      portfolios: [
        {
          portfolioId: R.top10,
          name: "Top10",
          backfill: { status: "pending", startedAt: "2026-12-16T21:40:12.000Z", completedAt: null, errorMessage: null },
          charting: { status: "stale", dirtyFrom: "2026-12-16", version: 12, updatedAt: "2026-12-16T21:39:55.000Z" },
        },
        {
          portfolioId: R.ibkr,
          name: "IBKR",
          backfill: { status: "complete", startedAt: "2026-12-16T09:12:03.000Z", completedAt: "2026-12-16T09:14:41.000Z", errorMessage: null },
          charting: { status: "complete", dirtyFrom: null, version: 11, updatedAt: "2026-12-16T09:14:44.000Z" },
        },
        {
          portfolioId: R.ikeM,
          name: "IKE Marek",
          backfill: { status: "complete", startedAt: "2026-12-16T09:14:41.000Z", completedAt: "2026-12-16T09:16:02.000Z", errorMessage: null },
          // Stale WITHOUT a date — markChartingDirty's mutation-driven case.
          charting: { status: "stale", dirtyFrom: null, version: 9, updatedAt: "2026-12-16T09:16:05.000Z" },
        },
        {
          // The #312 window itself: queued nowhere, active nowhere, and the
          // persisted row still reads complete until the pass starts.
          portfolioId: R.xtb,
          name: "XTB",
          backfill: { status: "complete", startedAt: "2026-12-16T09:16:02.000Z", completedAt: "2026-12-16T09:17:19.000Z", errorMessage: null },
          charting: { status: "stale", dirtyFrom: "2026-01-15", version: 8, updatedAt: "2026-12-16T21:39:50.000Z" },
        },
        {
          portfolioId: R.ikeB,
          name: "IKE Beata",
          backfill: {
            status: "failed",
            startedAt: "2026-12-16T09:17:19.000Z",
            completedAt: "2026-12-16T09:18:02.000Z",
            errorMessage: "instruments: price bars fetch failed after 3 retries",
          },
          charting: { status: "stale", dirtyFrom: "2026-12-15", version: 7, updatedAt: "2026-12-16T09:18:02.000Z" },
        },
        {
          // No persisted rows yet — the tab must say "No data", not invent a state.
          portfolioId: R.tmp,
          name: "MOCK_TMP_PORTFOLIO",
          backfill: null,
          charting: null,
        },
        {
          // pfire-docs #314 — a CONSOLIDATED (virtual) portfolio queued by a
          // member mutation. Virtuals drain alongside the real portfolios they
          // are built on. No chart facts: virtuals are label views and the
          // charting chain skips them by design, so the column reads "—"…
          // …except since #317 it carries the derivation marker instead.
          portfolioId: R.virt,
          name: "V: Core",
          backfill: { status: "complete", startedAt: "2026-12-16T09:16:02.000Z", completedAt: "2026-12-16T09:17:19.000Z", errorMessage: null },
          charting: null,
          derivedFrom: { members: 3, staleMembers: 1 },
        },
      ],
    })
  })

  // POST /api/admin/recalc/:portfolioId/recompute — force recompute
  // (pfire-docs #313). The real endpoint answers {backfillStatus:"pending"}:
  // queued through the serialized runner, not done. The panel reloads status
  // after the call; the mock mirrors the queued answer.
  app.post("/api/admin/recalc/:portfolioId/recompute", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json({ backfillStatus: "pending" })
  })
}
