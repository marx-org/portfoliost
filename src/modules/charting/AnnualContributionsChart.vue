<script setup lang="ts">
/**
 * Annual net external owner contributions (feature #253, sub-issue #277).
 *
 * Bars show deposits above zero and withdrawals below zero; the line is signed
 * net owner funding. Buys/sells are absent because they are internal cash moves.
 * Internal transfer pairs cancel in `transfers`; a transfer crossing the
 * selected account boundary remains in that separate column rather than being
 * counted as a deposit or withdrawal. Presentation only: the shared scoped
 * dataset owns the calculation.
 */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import type { components } from "@/api/types"
import { formatCurrency } from "@/utils/format"
import CollapsibleSection from "@/components/CollapsibleSection.vue"
import { axisCurrency, axisTitle, chartTitle, labelCurrency, withSharedChart } from "./chartFormat"
import { useAnonymizeStore } from "@/stores/anonymize"

type Point = components["schemas"]["ChartContributionPoint"]

const props = withDefaults(
  defineProps<{
    points?: Point[]
    currency?: string
    testid?: string
  }>(),
  { points: () => [], currency: "", testid: "charting-annual-contributions" },
)

const { t } = useI18n()

const rows = computed(() => props.points ?? [])
const currentYear = new Date().getUTCFullYear()
const hasPartial = computed(() => rows.value.some((p) => p.partial))
const hasUnknown = computed(() => rows.value.some((p) => p.unknown))

// #272 — the mask state rides in the remount key below: axis labels are
// imperative ApexCharts DOM (chartFormat.ts, "the remount rule").
const anonymize = useAnonymizeStore()

const chartOptions = computed(() => withSharedChart({
  chart: { type: "bar" as const, height: 340, toolbar: { show: false }, zoom: { enabled: false } },
  title: chartTitle(t("charts.annualExternalContributions")),
  xaxis: { categories: rows.value.map((p) => String(p.year)), title: axisTitle(t("charts.year")) },
  yaxis: {
    title: axisTitle(t("charts.externalFunding", { ccy: props.currency })),
    labels: { formatter: (v: number) => axisCurrency(v, props.currency) },
  },
  dataLabels: { formatter: (v: number) => labelCurrency(v, props.currency) },
  plotOptions: { bar: { columnWidth: "55%" } },
  colors: ["var(--emerald)", "var(--danger)", "var(--accent)"],
  stroke: { width: [0, 0, 2] },
  fill: { type: "solid" as const },
  tooltip: {
    shared: true,
    y: { formatter: (v: number | null) => (v == null ? "—" : formatCurrency(v, props.currency)) },
  },
  legend: { position: "bottom" as const },
}))

const chartSeries = computed(() => [
  { name: t("chartTable.seriesContributions"), type: "bar", data: rows.value.map((p) => p.contributions ?? 0) },
  { name: t("chartTable.seriesWithdrawals"), type: "bar", data: rows.value.map((p) => -(p.withdrawals ?? 0)) },
  { name: t("chartTable.seriesNet"), type: "line", data: rows.value.map((p) => p.net) },
])
</script>

<template>
  <div class="space-y-3" :data-testid="testid">
    <template v-if="rows.length">
      <p v-if="hasPartial" class="text-xs text-muted" :data-testid="`${testid}-partial`">
        {{ t("chartTable.annualPartial", { year: currentYear }) }}
      </p>
      <p v-if="hasUnknown" class="text-xs text-amber-700" :data-testid="`${testid}-unknown`">
        {{ t("chartTable.annualUnknown", { ccy: currency }) }}
      </p>
      <div class="card p-6">
        <h2 class="sr-only">{{ t("charts.annualExternalContributions") }}</h2>
        <apexchart :key="anonymize.masked ? 'masked' : 'visible'" type="bar" :options="chartOptions" :series="chartSeries" :height="340" />
      </div>
      <CollapsibleSection :title="t('charts.annualExternalContributions')" :testid="`${testid}-table`">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-border text-left text-xs uppercase text-muted dark:border-slate-800 dark:text-muted">
              <th class="px-5 py-2.5 font-medium">{{ t("chartTable.colYear") }}</th>
              <th class="px-5 py-2.5 text-right font-medium">{{ t("chartTable.seriesContributions") }}</th>
              <th class="px-5 py-2.5 text-right font-medium">{{ t("chartTable.seriesWithdrawals") }}</th>
              <th class="px-5 py-2.5 text-right font-medium">{{ t("chartTable.seriesNet") }}</th>
              <th class="px-5 py-2.5 text-right font-medium">{{ t("chartTable.colTransfers") }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="p in rows" :key="p.year" class="hover:bg-surface-2 dark:hover:bg-slate-800/50">
              <td class="px-5 py-3">
                {{ p.year }}
                <span v-if="p.year === currentYear" class="ml-1 text-xs text-muted">{{ t("chartTable.ytd") }}</span>
              </td>
              <td class="px-5 py-3 text-right tabular-nums">{{ formatCurrency(p.contributions ?? 0, currency) }}</td>
              <td class="px-5 py-3 text-right tabular-nums">{{ formatCurrency(p.withdrawals ?? 0, currency) }}</td>
              <td class="px-5 py-3 text-right tabular-nums">{{ formatCurrency(p.net, currency) }}</td>
              <td class="px-5 py-3 text-right tabular-nums">{{ formatCurrency(p.transfers ?? 0, currency) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="px-5 py-2 text-xs text-muted">
          Deposits and withdrawals are owner funding. Withdrawals are shown below zero in the chart. Transfers are internal cash/in-kind moves; a one-sided boundary transfer is not owner funding.
        </p>
      </CollapsibleSection>
    </template>
    <p v-else class="text-sm text-muted">{{ t("chartTable.noAnnualContributions") }}</p>
  </div>
</template>