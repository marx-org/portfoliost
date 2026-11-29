<script setup lang="ts">
/**
 * §294 — Financial Overview. Review-bound key figures (growth, credit rating,
 * forward payout, ROCE) have no source in the UI phase and read "Not available";
 * the six charts render only the fiscal years the fundamentals actually cover.
 */
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { getInstrumentFundamentals } from "@/api/instruments"
import type { components } from "@/api/types"
import CurrencyWarningBadge from "@/components/CurrencyWarningBadge.vue"
import type { CurrencySource } from "@/utils/instrumentCurrency"
import DividendFinancialChart from "./DividendFinancialChart.vue"
import { buildFinancialCharts, type YearRange } from "./financials"

const { t } = useI18n()
const route = useRoute()
const symbol = String(route.params.symbol).toUpperCase()

const data = ref<components["schemas"]["FundamentalsData"] | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const range = ref<YearRange>(5)

onMounted(async () => {
  try {
    data.value = await getInstrumentFundamentals(symbol)
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("research.loadFundamentalsError")
  } finally {
    loading.value = false
  }
})

const currency = computed(() => data.value?.currency ?? null)
const currencySource = computed<CurrencySource | null>(() => data.value?.currencySource ?? null)
const charts = computed(() => buildFinancialCharts(data.value, range.value, t))

const ranges: { value: YearRange; label: string }[] = [
  { value: 5, label: "5Y" },
  { value: 10, label: "10Y" },
  { value: 15, label: "15Y" },
  { value: 20, label: "20Y" },
  { value: "all", label: t("research.divFinAll") },
]

// Review-bound figures — no review source yet, so every one is unavailable.
const keyFigures = computed(() => [
  t("research.divFinRevenueGrowth5y"),
  t("research.divFinEpsGrowth5y"),
  t("research.divFinCreditRating"),
  t("research.divFinFcfPayoutForward"),
  t("research.divFinEpsPayoutForward"),
  t("research.divFinRoce"),
])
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
          <div v-for="label in keyFigures" :key="label" class="rounded-lg bg-surface-2 p-4">
            <p class="text-xs text-muted">{{ label }}</p>
            <p class="text-lg font-semibold text-muted">{{ t("research.notAvailable") }}</p>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <span class="text-sm text-muted">{{ t("research.divFinRange") }}</span>
        <button
          v-for="r in ranges"
          :key="String(r.value)"
          type="button"
          class="text-xs"
          :class="range === r.value ? 'btn-primary' : 'btn-secondary'"
          :aria-pressed="range === r.value"
          @click="range = r.value"
        >
          {{ r.label }}
        </button>
      </div>

      <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <DividendFinancialChart v-for="chart in charts" :key="chart.id" :def="chart" :currency="currency" />
      </div>
    </template>
  </div>
</template>