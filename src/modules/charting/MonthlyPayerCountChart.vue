<script setup lang="ts">
/**
 * Monthly dividend-payer coverage for current holdings (feature #253,
 * sub-issue #265).
 *
 * January–December counts of distinct currently-held stocks with a recorded
 * dividend in each month, from the shared scoped income dataset. The current
 * calendar year's current and later months are marked partial. Presentation
 * only — the counts live in wallets and use recorded dividends, not a provider
 * calendar.
 */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import CollapsibleSection from "@/components/CollapsibleSection.vue"
import { axisTitle, chartTitle, withSharedChart } from "./chartFormat"

type Month = { year: number; month: number; count: number; symbols?: string[]; partial?: boolean }

const props = withDefaults(
  defineProps<{ months?: Month[]; testid?: string }>(),
  { months: () => [], testid: "charting-payer-coverage" },
)

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const rows = computed(() => props.months ?? [])
const { t } = useI18n()
const selectedYear = computed<number | null>(() => {
  const years = rows.value.map((m) => m.year)
  return years.length ? Math.max(...years) : null
})
const yearRows = computed(() =>
  selectedYear.value == null ? [] : rows.value.filter((m) => m.year === selectedYear.value),
)
const currentMonthKey = computed(() => {
  const now = new Date()
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }
})
const hasPartial = computed(() =>
  yearRows.value.some((m) => m.partial) ||
  (selectedYear.value === currentMonthKey.value.year && yearRows.value.some((m) => m.month >= currentMonthKey.value.month)),
)

const monthData = computed(() =>
  MONTHS.map((_, i) => {
    const m = yearRows.value.find((x) => x.month === i + 1)
    return { month: i + 1, count: m?.count ?? null, symbols: m?.symbols ?? [] }
  }),
)

const chartOptions = computed(() => withSharedChart({
  chart: { type: "bar" as const, height: 300 },
  title: chartTitle(
    selectedYear.value == null
      ? t("charts.dividendPayersByMonth")
      : t("charts.dividendPayersByMonthYear", { year: selectedYear.value }),
  ),
  xaxis: { categories: MONTHS, title: axisTitle(t("charts.month")) },
  yaxis: { title: axisTitle(t("charts.payersCount")) },
  colors: ["var(--emerald)"],
  fill: { type: "solid" as const },
  tooltip: {
    custom: ({ dataPointIndex }: { dataPointIndex: number }) => {
      const d = monthData.value[dataPointIndex]
      if (!d || d.count == null) return `${MONTHS[dataPointIndex]}: no data`
      const names = d.symbols.length ? `<br/>${d.symbols.join(", ")}` : ""
      return `${MONTHS[dataPointIndex]}: ${d.count} payer${d.count === 1 ? "" : "s"}${names}`
    },
  },
}))
const chartSeries = computed(() => [
  {
    name: t("chartTable.seriesDividendPayers"),
    data: monthData.value.map((d) => d.count),
  },
])
</script>

<template>
  <div class="space-y-3" :data-testid="testid">
    <template v-if="selectedYear != null">
      <div class="card p-6" :data-testid="`${testid}-chart`">
        <h2 class="sr-only">{{ selectedYear == null ? t("charts.dividendPayersByMonth") : t("charts.dividendPayersByMonthYear", { year: selectedYear }) }}</h2>
        <component :is="'apexchart'" :options="chartOptions" :series="chartSeries" />
      </div>
      <p v-if="hasPartial" class="text-xs text-muted" :data-testid="`${testid}-partial`">
        {{ selectedYear }} is in progress; the current and later months are year-to-date, not a full-year forecast.
      </p>
      <CollapsibleSection :title="t('charts.dividendPayers')" :testid="`${testid}-table`">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-border text-left text-xs uppercase text-muted dark:border-slate-800 dark:text-muted">
              <th class="px-5 py-2.5 font-medium">{{ t("chartTable.colMonth") }}</th>
              <th class="px-5 py-2.5 text-right font-medium">{{ t("chartTable.colPayers") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="m in yearRows" :key="m.month" class="hover:bg-surface-2 dark:hover:bg-slate-800/50">
              <td class="px-5 py-3 font-medium text-text">
                {{ MONTHS[m.month - 1] }}<span v-if="m.partial" class="ml-1 text-xs text-muted">YTD</span>
              </td>
              <td class="px-5 py-3 text-right tabular-nums">{{ m.count }}</td>
            </tr>
          </tbody>
        </table>
      </CollapsibleSection>
    </template>
    <p v-else class="text-sm text-muted">{{ t("charts.noDividendPayerData") }}</p>
  </div>
</template>