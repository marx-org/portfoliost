<script setup lang="ts">
/**
 * §294 — annual regular/special DPS chart. Special dividends start hidden, the
 * current (incomplete) fiscal year is outlined rather than shown as a finished
 * year, and a year with no rows is absent (a gap), never a zero.
 */
import { computed, ref } from "vue"
import { useI18n } from "vue-i18n"
import { withSharedChart, chartTitle, axisTitle } from "@/utils/chartOptions"
import { formatAmount } from "@/utils/format"
import { visibleDividendSeries, type DividendRow } from "./dividendPolicy"

const props = withDefaults(defineProps<{ rows: DividendRow[]; currency: string | null; now?: number }>(), {
  now: () => Date.now(),
})

const { t } = useI18n()
const showSpecial = ref(false)
const currentYear = computed(() => new Date(props.now).getFullYear())

const visible = computed(() => visibleDividendSeries(props.rows, { showSpecial: showSpecial.value, currentYear: currentYear.value }))

const options = computed(() => {
  const v = visible.value
  const regularData = v.regular.map((value, i) => {
    if (value == null) return null
    const isIncomplete = String(v.incompleteYear) === v.categories[i]
    return isIncomplete
      ? { x: v.categories[i], y: value, stroke: { width: 2, color: "var(--accent)" } }
      : value
  })
  return withSharedChart({
    chart: { type: "bar" as const, height: 300, toolbar: { show: false } },
    colors: ["var(--emerald)", "var(--amber)"],
    fill: { type: "solid" as const },
    series: [
      { name: t("research.divPolicyRegular"), data: regularData },
      { name: t("research.divPolicySpecial"), data: v.special },
    ],
    xaxis: { categories: v.categories },
    plotOptions: { bar: { columnWidth: "55%", borderRadius: 3 } },
    dataLabels: { enabled: false },
    legend: { position: "top" as const },
    title: chartTitle(t("research.divPolicyTitle")),
    yaxis: { title: axisTitle(props.currency ?? t("research.currencyUnknown")), labels: { formatter: (n: number) => formatAmount(n, props.currency) } },
  })
})

const hasData = computed(() => visible.value.categories.length > 0)
</script>

<template>
  <div class="card p-6" data-testid="dividend-history-chart">
    <div class="mb-3 flex items-baseline justify-between gap-3">
      <h2 class="card-title">{{ t("research.divPolicyTitle") }}</h2>
      <button type="button" class="btn-ghost text-xs" :aria-pressed="showSpecial" @click="showSpecial = !showSpecial">
        {{ showSpecial ? t("research.divPolicyHideSpecial") : t("research.divPolicyShowSpecial") }}
      </button>
    </div>
    <component :is="'apexchart'" v-if="hasData" :options="options" :series="options.series" />
    <p v-else class="text-sm text-muted">{{ t("research.notAvailable") }}</p>
    <p v-if="visible.incompleteYear" class="mt-2 text-xs text-muted">{{ t("research.divPolicyIncomplete", { year: visible.incompleteYear }) }}</p>
  </div>
</template>