<script setup lang="ts">
import { onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { formatDateTime, formatNumber } from "@/utils/format"
import { researchRoute } from "@/utils/research"
import TickerBadge from "@/components/TickerBadge.vue"
import {
  fetchStooqImportLog,
  fetchSplitCandidates,
  fetchOverflowSummary,
  applySplitCandidate,
  dismissSplitCandidate,
  type SplitCandidate,
  type OverflowSummary,
} from "@/api/admin"

interface StooqLogEntry {
  dataset: string
  latestDate: string | null
  importedAt: string | null
  rowsDeleted: number | null
}

const importLog = ref<Array<{ dataset: string; latestDate?: string | null; importedAt?: string | null; rowsDeleted?: number | null }>>([])
const splitCandidates = ref<SplitCandidate[]>([])
const overflow = ref<OverflowSummary | null>(null)
const route = useRoute()
const { t } = useI18n()
const loading = ref(true)
const error = ref<string | null>(null)

const applyFactor = ref<Record<string, string>>({})
const applyDate = ref<Record<string, string>>({})
const actionBusy = ref<Record<string, boolean>>({})
const actionResult = ref<Record<string, string>>({})

function setCandidateDates(candidates: SplitCandidate[]) {
  for (const candidate of candidates) {
    if (candidate.effectiveDate) applyDate.value[candidateKey(candidate)] = candidate.effectiveDate
  }
}

onMounted(async () => {
  loading.value = true
  error.value = null
  try {
    const [log, candidates, ov] = await Promise.all([
      fetchStooqImportLog().catch(() => [] as StooqLogEntry[]),
      fetchSplitCandidates().catch(() => [] as SplitCandidate[]),
      fetchOverflowSummary().catch(() => null),
    ])
    importLog.value = log
    splitCandidates.value = candidates
    setCandidateDates(candidates)
    overflow.value = ov
  } catch (e) {
    error.value = e instanceof Error ? e.message : t("marketData.loadError")
  } finally {
    loading.value = false
  }
})

function candidateKey(c: SplitCandidate) {
  return `${c.symbol}:${c.effectiveDate ?? c.detectedAt}`
}

function providerRatio(c: SplitCandidate) {
  if (!c.providerNumerator || !c.providerDenominator) return null
  const compact = (value: string) => {
    const number = Number(value)
    return Number.isFinite(number) ? String(number) : value
  }
  return `${compact(c.providerNumerator)}:${compact(c.providerDenominator)}`
}

function heuristicRatio(c: SplitCandidate) {
  if (!c.suggestedFactor) return null
  const factor = Number(c.suggestedFactor)
  if (!Number.isFinite(factor) || factor <= 0) return null
  const compact = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")
  return factor >= 1 ? `${compact(factor)}:1${t("marketData.heuristicSuffix")}` : `1:${compact(1 / factor)}${t("marketData.heuristicSuffix")}`
}

async function apply(c: SplitCandidate) {
  const key = candidateKey(c)
  const f = Number(applyFactor.value[key] ?? c.providerFactor)
  const effectiveDate = applyDate.value[key] ?? c.effectiveDate
  if (!effectiveDate) {
    actionResult.value[key] = t("marketData.effectiveDateRequired")
    return
  }
  if (!Number.isFinite(f) || f <= 0) {
    actionResult.value[key] = t("marketData.invalidFactor")
    return
  }
  actionBusy.value[key] = true
  try {
    await applySplitCandidate(c.symbol, f, effectiveDate)
    actionResult.value[key] = t("marketData.applied")
    splitCandidates.value = await fetchSplitCandidates()
    setCandidateDates(splitCandidates.value)
  } catch {
    actionResult.value[key] = t("marketData.error")
  } finally {
    actionBusy.value[key] = false
  }
}

async function dismiss(c: SplitCandidate) {
  const key = candidateKey(c)
  actionBusy.value[key] = true
  try {
    await dismissSplitCandidate(c.symbol)
    actionResult.value[key] = t("marketData.dismissed")
    splitCandidates.value = await fetchSplitCandidates()
    setCandidateDates(splitCandidates.value)
  } catch {
    actionResult.value[key] = t("marketData.error")
  } finally {
    actionBusy.value[key] = false
  }
}

const pendingCandidates = () => splitCandidates.value.filter(c => c.status === "pending")
const historyCandidates = () => splitCandidates.value.filter(c => c.status !== "pending")
</script>

<template>
  <div class="space-y-8">
    <header class="page-header">
      <div>
        <p class="page-eyebrow"><span class="signal-dot" /> {{ t("marketData.eyebrow") }}</p>
        <h1 class="page-title">{{ t("marketData.title") }}</h1>
      </div>
    </header>

    <div v-if="loading" class="text-sm text-muted">{{ t("marketData.loading") }}</div>
    <div v-else-if="error" class="text-sm text-danger">{{ error }}</div>

    <template v-else>
      <!-- Stooq datasets panel -->
      <div class="card p-6">
        <h2 class="card-title mb-4">{{ t("marketData.stooqDatasets") }}</h2>
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-border text-left text-xs text-muted">
              <th class="pb-2 pr-4">{{ t("marketData.colDataset") }}</th>
              <th class="pb-2 pr-4">{{ t("marketData.colLatestDate") }}</th>
              <th class="pb-2 pr-4">{{ t("marketData.colImportedAt") }}</th>
              <th class="pb-2">{{ t("marketData.colOverflowCleaned") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in importLog" :key="entry.dataset" class="border-b border-border">
              <td class="py-2 pr-4 font-mono">{{ entry.dataset }}</td>
              <td class="py-2 pr-4">{{ entry.latestDate ?? '—' }}</td>
              <td class="py-2 pr-4">{{ entry.importedAt ? formatDateTime(entry.importedAt) : '—' }}</td>
              <td class="py-2">{{ entry.rowsDeleted != null ? formatNumber(entry.rowsDeleted, 0) : '—' }}</td>
            </tr>
            <tr v-if="importLog.length === 0">
              <td colspan="4" class="py-4 text-center text-muted">{{ t("marketData.noImportHistory") }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Split candidates panel -->
      <div class="card p-6">
        <h2 class="card-title mb-4">{{ t("marketData.splitCandidates") }}</h2>

        <div v-if="pendingCandidates().length === 0" class="mb-4 text-sm text-muted">
          {{ t("marketData.noPendingSplits") }}
        </div>
        <table v-else class="mb-6 w-full text-sm">
          <thead>
            <tr class="border-b border-border text-left text-xs text-muted">
              <th class="pb-2 pr-4">{{ t("marketData.colSymbol") }}</th>
              <th class="pb-2 pr-4">{{ t("marketData.colEffective") }}</th>
              <th class="pb-2 pr-4">{{ t("marketData.colDetected") }}</th>
              <th class="pb-2 pr-4">{{ t("marketData.colLastStooqClose") }}</th>
              <th class="pb-2 pr-4">{{ t("marketData.colFirstOverflowClose") }}</th>
              <th class="pb-2 pr-4">{{ t("marketData.colSplitRatio") }}</th>
              <th class="pb-2 pr-4">{{ t("marketData.colQuantityFactor") }}</th>
              <th class="pb-2">{{ t("marketData.colActions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in pendingCandidates()" :key="candidateKey(c)"
                class="border-b border-border">
              <!-- §85.6 — operational table, so this link navigates away from a
                   half-filled "Apply factor" form. The input state is not
                   persisted today, so nothing is lost; noted here and in the
                   commit body rather than shipped silently. No name on these
                   rows, so the badge is logo + ticker. -->
              <td class="py-2 pr-4 font-mono font-semibold">
                <router-link :to="researchRoute(c.symbol, route.fullPath)" class="inline-block">
                  <TickerBadge size="sm" :symbol="c.symbol" />
                </router-link>
              </td>
               <td class="py-2 pr-4">
                 <input v-model="applyDate[candidateKey(c)]" type="date" :aria-label="t('marketData.effectiveDateAria', { symbol: c.symbol })" class="input w-36 text-xs" />
               </td>
               <td class="py-2 pr-4">{{ c.detectedAt }}</td>
              <td class="py-2 pr-4">{{ c.lastStooqClose ?? '—' }}</td>
              <td class="py-2 pr-4">{{ c.firstOverflowClose ?? '—' }}</td>
               <td class="py-2 pr-4" :title="c.provider ? `OpenST factor: ${c.providerFactor ?? '—'}; observed ratio: ${c.ratio ?? '—'}` : `Heuristic factor: ${c.suggestedFactor ?? '—'}; observed ratio: ${c.ratio ?? '—'}`">
                 {{ providerRatio(c) ?? heuristicRatio(c) ?? t('marketData.ambiguous') }}
               </td>
               <td class="py-2 pr-4">
                 <input
                   v-model="applyFactor[candidateKey(c)]"
                   :placeholder="c.providerFactor ?? (c.suggestedFactor ? String(1 / Number(c.suggestedFactor)) : t('marketData.quantityFactorPlaceholder'))"
                   :aria-label="t('marketData.quantityFactorAria', { symbol: c.symbol })"
                   class="input w-24 text-xs"
                 />
               </td>
               <td class="py-2">
                 <div class="flex items-center gap-2">
                   <button
                    class="btn-primary text-xs"
                     :disabled="actionBusy[candidateKey(c)]"
                     @click="apply(c)"
                  >{{ t("marketData.apply") }}</button>
                  <button
                    class="btn-secondary text-xs"
                     :disabled="actionBusy[candidateKey(c)]"
                     @click="dismiss(c)"
                  >{{ t("marketData.dismiss") }}</button>
                   <span v-if="actionResult[candidateKey(c)]" class="text-xs text-muted">{{ actionResult[candidateKey(c)] }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- History (collapsed) -->
        <details v-if="historyCandidates().length">
          <summary class="cursor-pointer text-sm text-muted hover:text-text">
            {{ t("marketData.history", { count: historyCandidates().length }) }}
          </summary>
          <table class="mt-3 w-full text-xs text-muted">
            <thead>
              <tr class="border-b border-border text-left">
                <th class="pb-1 pr-4">{{ t("marketData.colSymbol") }}</th>
                <th class="pb-1 pr-4">{{ t("marketData.colEffective") }}</th>
                <th class="pb-1 pr-4">{{ t("marketData.colDetected") }}</th>
                <th class="pb-1 pr-4">{{ t("marketData.colSplitRatio") }}</th>
                <th class="pb-1">{{ t("marketData.colStatus") }}</th>
              </tr>
            </thead>
            <tbody>
                <tr v-for="c in historyCandidates()" :key="candidateKey(c)"
                  class="border-b border-border">
                <td class="py-1 pr-4 font-mono">
                  <router-link :to="researchRoute(c.symbol, route.fullPath)" class="inline-block">
                    <TickerBadge size="sm" :symbol="c.symbol" />
                  </router-link>
                </td>
                <td class="py-1 pr-4">{{ c.effectiveDate ?? '—' }}</td>
                <td class="py-1 pr-4">{{ c.detectedAt }}</td>
                <td class="py-1 pr-4" :title="c.provider ? `OpenST factor: ${c.providerFactor ?? '—'}; observed ratio: ${c.ratio ?? '—'}; source: ${c.provider}` : `Observed ratio: ${c.ratio ?? '—'}`">
                  {{ providerRatio(c) ?? t('marketData.ambiguous') }}
                </td>
                <td class="py-1" :title="`Applied: ${c.appliedAt ?? '—'}; source: ${c.provider ?? 'manual'}; evidence: ${c.evidence ? 'available' : '—'}`">{{ c.status }}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </div>

      <!-- Overflow summary -->
      <div class="card p-6">
        <h2 class="card-title mb-4">{{ t("marketData.overflowSummary") }}</h2>
        <template v-if="overflow">
          <p class="mb-3 text-sm">{{ t("marketData.totalRows", { count: formatNumber(overflow.total, 0) }) }}</p>
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-muted">
                <th class="pb-2 pr-4">{{ t("marketData.colSymbol") }}</th>
                <th class="pb-2">{{ t("marketData.colRows") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in overflow.topSymbols" :key="s.symbol"
                  class="border-b border-border">
                <td class="py-1 pr-4 font-mono">
                  <router-link :to="researchRoute(s.symbol, route.fullPath)" class="inline-block">
                    <TickerBadge size="sm" :symbol="s.symbol" />
                  </router-link>
                </td>
                <td class="py-1">{{ formatNumber(s.rowCount, 0) }}</td>
              </tr>
              <tr v-if="overflow.topSymbols.length === 0">
                <td colspan="2" class="py-4 text-center text-muted">{{ t("marketData.noOverflow") }}</td>
              </tr>
            </tbody>
          </table>
        </template>
        <p v-else class="text-sm text-muted">{{ t("marketData.unavailable") }}</p>
      </div>
    </template>
  </div>
</template>
