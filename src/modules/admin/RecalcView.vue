<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import {
  getRecalcStatus,
  recomputePortfolio,
  type RecalcStatus,
  type RecalcStatusDerivedFrom,
  type RecalcStatusPortfolio,
} from "@/api/adminRecalc"
import { formatDate, formatDateTime } from "@/utils/format"

// pfire-docs #312 — Admin → Recalculation.
//
// The recalc drain is serialized cluster-wide (one pass at a time) and its
// queue lives in the wallets pod's memory; the persisted backfill status is
// written at PASS START, so during the grace/queue window the DB still reads
// `complete`. The displayed state is therefore DERIVED from the runner fields
// first and the persisted metadata only as fallback — metadata alone is never
// queue truth. Polls every 5s while anything is pending/running; otherwise a
// manual refresh button (the table is then static until the next mutation).

const { t } = useI18n()

const status = ref<RecalcStatus | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
/** Portfolio with a recompute request in flight (buttons busy/disabled) + its mode. */
const recomputing = ref<{ id: string; mode: "full" | "upsert" } | null>(null)

// ── Derived rows ─────────────────────────────────────────────────────────────

type RowState = "active" | "queued" | "pending" | "complete" | "failed" | "unknown"

interface RecalcRow {
  portfolio: RecalcStatusPortfolio
  state: RowState
  /** 1-based position in the runner queue; null when not queued. */
  queuePosition: number | null
  /** True while the portfolio's coalescing grace timer has not fired yet. */
  gracePending: boolean
  /** When the active pass started (ISO), for the ACTIVE row. */
  activeStartedAt: string | null
  /**
   * Charting facts state. `staleSince` = stale from a known date; `stale` =
   * stale with NO date — markChartingDirty without a fromDate means "affected
   * date unknown, full rebuild pending", and PROD shows it is the common
   * mutation-driven case (found 2026-12-17 rendering "stale since —");
   * `current` = published and clean; `none` = never projected.
   */
  chartState: "staleSince" | "stale" | "current" | "none"
  chartDirtyFrom: string | null
  /** pfire-docs #317 — virtual portfolios only: what the chart derives from. */
  derivedFrom: RecalcStatusDerivedFrom | null
  lastCompleted: string | null
}

const rows = computed<RecalcRow[]>(() => {
  const s = status.value
  if (!s) return []
  const queuedIndex = new Map(s.runner.queued.map((q, i) => [q.portfolioId, i + 1]))
  const grace = new Set(s.runner.gracePending)
  return s.portfolios.map((p) => {
    const isActive = s.runner.active?.portfolioId === p.portfolioId
    const position = queuedIndex.get(p.portfolioId) ?? null
    const inGrace = grace.has(p.portfolioId)
    // Runner truth first; persisted status only as the fallback. A portfolio
    // with no persisted row and nothing in flight has no state to claim.
    const state: RowState = isActive
      ? "active"
      : position !== null || inGrace
        ? "queued"
        : p.backfill === null
          ? "unknown"
          : p.backfill.status
    return {
      portfolio: p,
      state,
      queuePosition: position,
      gracePending: inGrace,
      activeStartedAt: isActive && s.runner.active ? s.runner.active.startedAt : null,
      chartState:
        p.charting === null
          ? "none"
          : p.charting.dirtyFrom !== null
            ? "staleSince"
            : p.charting.status === "stale"
              ? "stale"
              : "current",
      chartDirtyFrom: p.charting?.dirtyFrom ?? null,
      derivedFrom: p.derivedFrom ?? null,
      lastCompleted: p.backfill?.completedAt ?? null,
    }
  })
})

function badge(row: RecalcRow): { label: string; cls: string } {
  switch (row.state) {
    case "active":
      return { label: t("recalc.stateActive"), cls: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300" }
    case "queued":
      return { label: t("recalc.stateQueued"), cls: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" }
    case "pending":
      return { label: t("recalc.statePending"), cls: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" }
    case "complete":
      return { label: t("recalc.stateComplete"), cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" }
    case "failed":
      return { label: t("recalc.stateFailed"), cls: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" }
    default:
      return { label: t("recalc.stateUnknown"), cls: "bg-surface-2 text-muted" }
  }
}

// ── Polling ──────────────────────────────────────────────────────────────────

/** Anything in flight keeps the table live; a settled fleet does not. */
const anyBusy = computed(() => {
  const s = status.value
  if (!s) return false
  if (s.runner.active !== null || s.runner.queued.length > 0 || s.runner.gracePending.length > 0) return true
  return s.portfolios.some((p) => p.backfill?.status === "pending")
})

const POLL_MS = 5000
let pollTimer: ReturnType<typeof setInterval> | null = null

function syncPolling() {
  if (anyBusy.value && pollTimer === null) {
    pollTimer = setInterval(load, POLL_MS)
  } else if (!anyBusy.value && pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

async function load() {
  error.value = null
  try {
    status.value = await getRecalcStatus()
  } catch (e) {
    // A failed poll keeps the last good table; the banner says it is stale.
    error.value = e instanceof Error ? e.message : t("recalc.loadError")
  } finally {
    loading.value = false
    syncPolling()
  }
}

onMounted(load)
onUnmounted(() => {
  if (pollTimer !== null) clearInterval(pollTimer)
})

// ── Force recompute (pfire-docs #313) + incremental re-value (#316) ─────────

/** Already in flight? The runner has one slot per portfolio — no point queueing twice. */
function rowInFlight(row: RecalcRow): boolean {
  return row.state === "active" || row.state === "queued"
}

/** The portfolio with a request in flight, and which mode it is (for the label). */
async function queueRecompute(row: RecalcRow, mode: "full" | "upsert") {
  // FULL mode deletes and rebuilds the portfolio's value history — destructive,
  // so it confirms first (the same pattern as the Jobs tab's Wipe & Reimport).
  // Upsert is additive (re-value with fresh quotes, never deletes) — no confirm.
  if (mode === "full") {
    const ok = window.confirm(t("recalc.recomputeConfirm", { name: row.portfolio.name }))
    if (!ok) return
  }
  recomputing.value = { id: row.portfolio.portfolioId, mode }
  try {
    await recomputePortfolio(row.portfolio.portfolioId, mode)
    // "queued" semantics — reload so the row joins the visible drain.
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : t("recalc.recomputeError")
  } finally {
    recomputing.value = null
  }
}
</script>

<template>
  <div class="space-y-5" data-testid="recalc-view">
    <header class="page-header">
      <div>
        <h1 class="page-title">{{ t("recalc.title") }}</h1>
        <p class="page-description">{{ t("recalc.description") }}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn-secondary" data-testid="recalc-refresh" :disabled="loading" @click="load">
          {{ t("recalc.refresh") }}
        </button>
      </div>
    </header>

    <p v-if="error" class="text-sm text-danger" data-testid="recalc-error">{{ error }}</p>
    <div v-if="loading" class="card p-6 text-sm text-muted" data-testid="recalc-loading">{{ t("recalc.loading") }}</div>

    <div v-else class="card overflow-x-auto">
      <table class="min-w-full text-sm" data-testid="recalc-table">
        <thead class="bg-surface-2 text-left">
          <tr>
            <th class="px-4 py-3">{{ t("recalc.colPortfolio") }}</th>
            <th class="px-4 py-3">{{ t("recalc.colState") }}</th>
            <th class="px-4 py-3">{{ t("recalc.colQueue") }}</th>
            <th class="px-4 py-3">{{ t("recalc.colCharting") }}</th>
            <th class="px-4 py-3">{{ t("recalc.colLastCompleted") }}</th>
            <th class="px-4 py-3 text-right">{{ t("recalc.colActions") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.portfolio.portfolioId"
            class="border-t border-border"
            :data-testid="`recalc-row-${row.portfolio.portfolioId}`"
          >
            <td class="px-4 py-3">
              <div class="font-medium text-text">{{ row.portfolio.name }}</div>
              <div v-if="row.portfolio.backfill?.errorMessage" class="mt-0.5 text-xs text-danger">
                {{ row.portfolio.backfill.errorMessage }}
              </div>
            </td>
            <td class="px-4 py-3">
              <span
                class="inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                :class="badge(row).cls"
                :data-testid="`recalc-state-${row.portfolio.portfolioId}`"
              >
                {{ badge(row).label }}
              </span>
            </td>
            <td class="px-4 py-3 text-muted" :data-testid="`recalc-queue-${row.portfolio.portfolioId}`">
              <span v-if="row.state === 'active' && row.activeStartedAt">
                {{ t("recalc.activeSince", { when: formatDateTime(row.activeStartedAt) }) }}
              </span>
              <span v-else-if="row.queuePosition !== null">{{ t("recalc.queuePosition", { position: row.queuePosition }) }}</span>
              <span v-else-if="row.gracePending">{{ t("recalc.gracePending") }}</span>
              <span v-else>—</span>
            </td>
            <td class="px-4 py-3" :data-testid="`recalc-charting-${row.portfolio.portfolioId}`">
              <!-- pfire-docs #317 — virtual rows: the derivation marker. A
                   virtual owns no chart facts, so this replaces the bare "—"
                   and shows what its chart is built from — with the members'
                   stale count when any member's facts are stale. -->
              <span
                v-if="row.derivedFrom && row.derivedFrom.members > 0"
                data-testid="recalc-derived"
                :title="t('recalc.derivedHint')"
              >
                <span class="text-xs text-muted">{{ t("recalc.derivedMembers", { count: row.derivedFrom.members }) }}</span>
                <span
                  v-if="row.derivedFrom.staleMembers > 0"
                  class="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                >
                  {{ t("recalc.derivedStale", { count: row.derivedFrom.staleMembers }) }}
                </span>
              </span>
              <span v-else-if="row.chartState === 'staleSince'" class="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                {{ t("recalc.chartStaleSince", { from: formatDate(row.chartDirtyFrom) }) }}
              </span>
              <span v-else-if="row.chartState === 'stale'" class="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                {{ t("recalc.chartStaleNoDate") }}
              </span>
              <span v-else-if="row.chartState === 'current'" class="text-xs text-muted">{{ t("recalc.chartCurrent") }}</span>
              <span v-else class="text-muted">—</span>
            </td>
            <td class="px-4 py-3 text-muted">{{ row.lastCompleted ? formatDateTime(row.lastCompleted) : "—" }}</td>
            <td class="px-4 py-3 text-right">
              <div class="flex justify-end gap-2">
                <button
                  type="button"
                  class="btn-ghost text-xs"
                  data-testid="recalc-revalue-btn"
                  :disabled="rowInFlight(row) || recomputing !== null"
                  :title="t('recalc.revalueHint')"
                  @click="queueRecompute(row, 'upsert')"
                >
                  {{
                    recomputing?.id === row.portfolio.portfolioId && recomputing?.mode === "upsert"
                      ? t("recalc.recomputeQueued")
                      : t("recalc.revalue")
                  }}
                </button>
                <button
                  type="button"
                  class="btn-ghost text-xs"
                  data-testid="recalc-recompute-btn"
                  :disabled="rowInFlight(row) || recomputing !== null"
                  :title="t('recalc.recomputeHint')"
                  @click="queueRecompute(row, 'full')"
                >
                  {{
                    recomputing?.id === row.portfolio.portfolioId && recomputing?.mode === "full"
                      ? t("recalc.recomputeQueued")
                      : t("recalc.recompute")
                  }}
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="rows.length === 0">
            <td colspan="6" class="px-4 py-8 text-center text-muted">{{ t("recalc.noPortfolios") }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="status" class="text-xs text-muted" data-testid="recalc-generated-at">
      {{ t("recalc.generatedAt", { when: formatDateTime(status.generatedAt) }) }}
      <span v-if="anyBusy"> · {{ t("recalc.pollingNote") }}</span>
    </p>
  </div>
</template>
