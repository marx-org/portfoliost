<script setup lang="ts">
/**
 * Portfolio → Correlation tab (feature #318, sub-issue #320).
 *
 * Pearson correlation of daily simple returns over the trailing year,
 * computed on the fly in the UI: held symbols from `getPortfolioPositions`,
 * daily closes from `getPriceBars` (native currency, no FX conversion),
 * matrix from `@/utils/correlation`. No backend or contract change.
 */
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { getPriceBars } from "@/api/instruments"
import { getPortfolioPositions } from "@/api/portfolios"
import { formatDate, formatNumber } from "@/utils/format"
import { correlationMatrix, type PricePoint } from "@/utils/correlation"

const { t, locale } = useI18n()
const route = useRoute()
const id = String(route.params.id)

const symbols = ref<string[]>([])
const matrix = ref<(number | null)[][]>([])
const loading = ref(true)
const error = ref<string | null>(null)

function windowDates(): { from: string; to: string } {
  const to = new Date().toISOString().slice(0, 10)
  const from = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10)
  return { from, to }
}

onMounted(async () => {
  try {
    const { from, to } = windowDates()
    const positions = await getPortfolioPositions(id)
    const seen = new Set<string>()
    for (const p of positions) {
      if (p.isOpen && p.quantity > 0 && !seen.has(p.symbol)) {
        seen.add(p.symbol)
        symbols.value.push(p.symbol)
      }
    }
    if (symbols.value.length < 2) return

    const settled = await Promise.allSettled(symbols.value.map((s) => getPriceBars(s, from, to)))
    const seriesBySymbol = new Map<string, PricePoint[]>()
    settled.forEach((result, i) => {
      if (result.status !== "fulfilled") return
      const points: PricePoint[] = []
      result.value.dates.forEach((date, j) => {
        if (date >= from && date <= to) points.push({ date, close: result.value.closes[j] })
      })
      if (points.length > 1) seriesBySymbol.set(symbols.value[i], points)
    })
    if (seriesBySymbol.size === 0 && settled.some((r) => r.status === "rejected")) {
      throw new Error(t("portfolios.correlationLoadError"))
    }
    if (seriesBySymbol.size < 2) return
    symbols.value = [...seriesBySymbol.keys()]
    matrix.value = correlationMatrix(seriesBySymbol)
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("portfolios.correlationLoadError")
  } finally {
    loading.value = false
  }
})

const windowLabel = computed(() => {
  const { from, to } = windowDates()
  return t("portfolios.correlationWindow", { from: formatDate(from), to: formatDate(to) })
})

/** Fixed two decimals, locale-aware: `formatNumber` trims trailing zeros. */
function formatCorrelation(value: number | null): string {
  if (value === null) return "—"
  const s = formatNumber(value, 2)
  if (/[.,]/.test(s)) return s
  return s + (locale.value === "pl" ? ",00" : ".00")
}

function cellStyle(value: number | null): Record<string, string> {
  if (value === null) return {}
  const alpha = 0.12 + 0.5 * Math.abs(value)
  return { backgroundColor: value >= 0 ? `rgba(34, 197, 94, ${alpha})` : `rgba(239, 68, 68, ${alpha})` }
}
</script>

<template>
  <div class="card p-6">
    <h2 class="mb-1 text-base font-semibold">{{ t("portfolios.correlationTitle") }}</h2>
    <p class="mb-4 text-sm text-muted">{{ windowLabel }}</p>

    <p v-if="error" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-muted">{{ t("portfolios.correlationLoading") }}</p>
    <p v-else-if="!error && symbols.length < 2" class="text-sm text-muted">{{ t("portfolios.correlationEmpty") }}</p>

    <div v-else-if="!error" class="overflow-x-auto">
      <table class="w-full border-collapse text-sm" data-testid="portfolio-correlation">
        <thead>
          <tr>
            <th scope="col" class="border border-border p-2 text-left font-medium"><span class="sr-only">{{ t("portfolios.correlationTitle") }}</span></th>
            <th v-for="symbol in symbols" :key="symbol" scope="col" class="border border-border p-2 text-center font-medium">{{ symbol }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in matrix" :key="symbols[i]">
            <th scope="row" class="border border-border p-2 text-left font-medium">{{ symbols[i] }}</th>
            <td
              v-for="(value, j) in row"
              :key="symbols[j]"
              class="border border-border p-2 text-center tabular-nums"
              :style="cellStyle(i === j ? null : value)"
            >
              {{ formatCorrelation(value) }}
            </td>
          </tr>
        </tbody>
      </table>
      <p class="mt-3 text-xs text-muted">{{ t("portfolios.correlationLegend") }}</p>
    </div>
  </div>
</template>
