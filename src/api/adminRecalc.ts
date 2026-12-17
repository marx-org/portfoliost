import { http } from "./client"

// ── Local mirror of the wallets recalc-status contract (pfire-docs #312) ─────
// The shape source of truth is @marx-org/contracts `RecalcStatus` — what the
// wallets route (`GET /internal/recalc-status`) types its response against —
// passed through unchanged by the admin proxy (`GET /api/admin/recalc/status`).
// Same local-mirror pattern as the sheets-sync / price-audit clients in
// adminJobs.ts.

export interface RecalcStatusRunnerTask {
  portfolioId: string
  enqueuedAt: string
}

export interface RecalcStatusRunner {
  /** The one pass running cluster-wide, or null when the runner is idle. */
  active: { portfolioId: string; startedAt: string } | null
  /** FIFO queue behind the active pass (at most one slot per portfolio). */
  queued: RecalcStatusRunnerTask[]
  /** Portfolios whose mutation-coalescing grace timer has not fired yet. */
  gracePending: string[]
}

export interface RecalcStatusBackfill {
  /** Persisted status — written at PASS START, so it lags the queue by design. */
  status: "pending" | "complete" | "failed"
  startedAt: string | null
  completedAt: string | null
  errorMessage: string | null
}

export interface RecalcStatusCharting {
  status: "pending" | "complete" | "failed" | "stale"
  /** Earliest date whose chart facts are stale; null when current. */
  dirtyFrom: string | null
  version: number
  updatedAt: string
}

/**
 * pfire-docs #317 — what a VIRTUAL portfolio's chart is derived from. Virtuals
 * own no chart facts (their charts are built at read time from the members'
 * facts), so they emit no stale warning of their own; this is the marker that
 * shows the derivation instead. `members` = the real portfolios whose positions
 * carry the virtual's label (the set the recalc cascade arms); `staleMembers` =
 * how many of those currently have stale chart facts. Null for real portfolios.
 * A missing field (mid-deploy older wallets) must be treated as null.
 */
export interface RecalcStatusDerivedFrom {
  members: number
  staleMembers: number
}

export interface RecalcStatusPortfolio {
  portfolioId: string
  name: string
  /** Null when the portfolio has no persisted backfill row yet. */
  backfill: RecalcStatusBackfill | null
  /** Null when the portfolio has never been projected. */
  charting: RecalcStatusCharting | null
  /** Virtual portfolios only (#317); null for real portfolios. */
  derivedFrom?: RecalcStatusDerivedFrom | null
}

export interface RecalcStatus {
  generatedAt: string
  runner: RecalcStatusRunner
  portfolios: RecalcStatusPortfolio[]
}

/**
 * Recalculation status for the Admin → Recalculation tab. The runner fields
 * are the only queue truth: the persisted `backfill.status` is written when a
 * pass STARTS, so during the grace/queue window it still reads `complete`.
 * Derive the displayed state from `runner` first, metadata second.
 */
export function getRecalcStatus(): Promise<RecalcStatus> {
  return http.get<RecalcStatus>("/api/admin/recalc/status")
}

/** pfire-docs #313 — force a recalculation pass for one portfolio. */
export interface RecomputeResponse {
  /** "queued" semantics: the pass runs through the serialized runner. */
  backfillStatus: "pending" | "complete" | "failed"
}

/**
 * Force a recalculation pass. Default mode is the FULL delete+rebuild
 * (destructive — confirm before calling); `upsert` is the additive re-value
 * with the pricing tail. Resolves once the pass is QUEUED, not when it is
 * done — poll getRecalcStatus() for the drain.
 */
export function recomputePortfolio(portfolioId: string, mode: "full" | "upsert" = "full"): Promise<RecomputeResponse> {
  const query = mode === "upsert" ? "?mode=upsert" : ""
  return http.post<RecomputeResponse>(`/api/admin/recalc/${portfolioId}/recompute${query}`)
}
