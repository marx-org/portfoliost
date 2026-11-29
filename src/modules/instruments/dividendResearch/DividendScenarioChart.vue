<script setup lang="ts">
/** §294 — selected-scenario comparison chart with a data-table toggle. */
import { computed, ref } from "vue"
import { useI18n } from "vue-i18n"
import { withSharedChart, chartTitle } from "@/utils/chartOptions"
import { formatAmount, formatPercent } from "@/utils/format"
import { SCENARIO_KEYS, type WorkbenchState } from "./workbench"

const props = defineProps<{ state: WorkbenchState; currency: string | null }>()
const { t } = useI18n()
const showTable = ref(false)

const rows = computed(() =>
  SCENARIO_KEYS.map((key) => ({
    key,
    label: t(`research.divWbScenario_${key}` as string),
    price: props.state.scenarios[key].price,
    cagr: props.state.scenarios[key].cagr,
  })),
)
const hasData = computed(() => rows.value.some((r) => r.price != null))

const options = computed(() =>
  withSharedChart({
    chart: { type: "bar" as const, height: 280, toolbar: { show: false } },
    colors: ["var(--accent)"],
    fill: { type: "solid" as const },
    series: [{ name: t("research.divWbPrice"), data: rows.value.map((r) => r.price) }],
    xaxis: { categories: rows.value.map((r) => r.label) },
    plotOptions: { bar: { columnWidth: "45%", borderRadius: 3 } },
    dataLabels: { enabled: false },
    title: chartTitle(t("research.divWbChartTitle")),
  }),
)

function fmtPrice(v: number | null): string {
  return v == null ? "—" : formatAmount(v, props.currency)
}
function fmtCagr(v: number | null): string {
  return v == null ? "—" : formatPercent(v, 1, true)
}
</script>

<template>
  <div class="card p-6" data-testid="scenario-chart">
    <div class="mb-3 flex items-baseline justify-between gap-3">
      <h2 class="card-title">{{ t("research.divWbChartTitle") }}</h2>
      <button type="button" class="btn-ghost text-xs" :aria-pressed="showTable" @click="showTable = !showTable">
        {{ showTable ? t("research.divFinShowChart") : t("research.divFinShowTable") }}
      </button>
    </div>
    <component :is="'apexchart'" v-if="hasData && !showTable" :options="options" :series="options.series" />
    <p v-else-if="!hasData" class="text-sm text-muted">{{ t("research.notAvailable") }}</p>
    <div v-if="showTable" class="overflow-x-auto">
      <table class="w-full min-w-[360px] text-sm">
        <thead>
          <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
            <th class="py-2 pr-3">{{ t("research.divWbScenario") }}</th>
            <th class="py-2 pr-3 text-right">{{ t("research.divWbPrice") }}</th>
            <th class="py-2 pr-3 text-right">{{ t("research.divWbCagr") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.key" class="border-b border-border">
            <td class="py-2 pr-3 font-medium">{{ r.label }}</td>
            <td class="py-2 pr-3 text-right">{{ fmtPrice(r.price) }}</td>
            <td class="py-2 pr-3 text-right">{{ fmtCagr(r.cagr) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>