<script setup lang="ts">
/**
 * §294 — Financial Overview, backed by the contract card. The six charts and the
 * review key figures come from the API; the range control refetches with the
 * selected `years` and only the covered years are returned (never fabricated).
 */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import CurrencyWarningBadge from "@/components/CurrencyWarningBadge.vue"
import { formatAmount, formatNumber, formatPercent } from "@/utils/format"
import DividendFinancialChart from "./DividendFinancialChart.vue"
import { useDividendResearch } from "./useDividendResearch"

const { t } = useI18n()
const route = useRoute()
const symbol = computed(() => String(route.params.symbol).toUpperCase())
const { card, loading, error, years, loadCard } = useDividendResearch(() => symbol.value)

const currency = computed(() => card.value?.coverage?.currency ?? card.value?.valuation?.currency ?? null)
const currencySource = computed(() => card.value?.coverage?.currencySource ?? null)
const charts = computed(() =>
  (card.value?.charts ?? []).map((c) => ({
    id: c.id,
    title: c.title ?? c.id,
    unit: c.unit ?? "money",
    categories: c.categories,
    series: c.series.map((s) => ({ key: s.key, label: s.label ?? s.key, unit: s.unit ?? c.unit ?? "money", data: s.data })),
    note: c.note ?? undefined,
  })),
)

const ranges: { value: number; label: string }[] = [
  { value: 5, label: "5Y" },
  { value: 10, label: "10Y" },
  { value: 15, label: "15Y" },
  { value: 20, label: "20Y" },
]

function setRange(v: number) {
  years.value = v
  void loadCard()
}

function figureValue(f: { value?: number | null; unit?: string | null }): string {
  if (f.value == null) return t("research.notAvailable")
  if (f.unit === "percent") return formatPercent(f.value, 1)
  if (f.unit === "money") return formatAmount(f.value, currency.value)
  return formatNumber(f.value, 1)
}
</script>

<template>
  <div class="space-y-6" data-testid="dividend-financials">
    <p v-if="error" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-muted">{{ t("research.loadingFundamentals") }}</p>

    <template v-if="!loading && !error">
      <div class="card p-6">
        <div class="mb-3 flex items-baseline justify-between gap-3">
          <h2 class="card-title">{{ t("research.divFinKeyFigures") }}</h2>
          <span class="shrink-0 text-xs text-muted" data-testid="divfin-currency">
            {{ currency ?? t("research.currencyUnknown") }}
            <CurrencyWarningBadge :source="currencySource" :currency="currency" class="ml-2" />
          </span>
        </div>
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <div v-for="f in card?.keyFigures ?? []" :key="f.label" class="rounded-lg bg-surface-2 p-4">
            <p class="text-xs text-muted">{{ f.label }}</p>
            <p class="text-lg font-semibold" :class="f.value == null ? 'text-muted' : ''">{{ figureValue(f) }}</p>
          </div>
          <p v-if="!card?.keyFigures?.length" class="text-sm text-muted">{{ t("research.notAvailable") }}</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <span class="text-sm text-muted">{{ t("research.divFinRange") }}</span>
        <button
          v-for="r in ranges"
          :key="r.value"
          type="button"
          class="text-xs"
          :class="years === r.value ? 'btn-primary' : 'btn-secondary'"
          :aria-pressed="years === r.value"
          @click="setRange(r.value)"
        >
          {{ r.label }}
        </button>
      </div>

      <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <DividendFinancialChart v-for="chart in charts" :key="chart.id" :def="chart" :currency="currency" />
      </div>
      <p v-if="!charts.length" class="text-sm text-muted">{{ t("research.notAvailable") }}</p>
    </template>
  </div>
</template>