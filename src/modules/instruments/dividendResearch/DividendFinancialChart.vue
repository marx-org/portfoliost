<script setup lang="ts">
/**
 * §294 — one Financial Overview chart with an accessible data-table toggle.
 * Pure presentation: it renders a chart definition and formats values by the
 * series unit (money/percent/count); it owns no finance formulas.
 */
import { computed, ref } from "vue"
import { useI18n } from "vue-i18n"
import { withSharedChart, chartTitle, axisTitle } from "@/utils/chartOptions"
import { formatAmount, formatCompact, formatPercent } from "@/utils/format"
import type { ChartUnit, FinancialChartDef } from "./financials"

const props = defineProps<{ def: FinancialChartDef; currency: string | null }>()
const { t } = useI18n()
const showTable = ref(false)

const unitLabel = computed(() => {
  const u: ChartUnit = props.def.unit
  if (u === "money") return props.currency ?? t("research.currencyUnknown")
  if (u === "percent") return "%"
  return t("research.divFinCountUnit")
})

const palette = ["var(--accent)", "var(--emerald)", "var(--amber)"]

const options = computed(() =>
  withSharedChart({
    chart: { type: "bar" as const, height: 280, toolbar: { show: false } },
    colors: palette,
    fill: { type: "solid" as const },
    series: props.def.series.map((s) => ({ name: s.label, data: s.data })),
    xaxis: { categories: props.def.categories },
    plotOptions: { bar: { columnWidth: "45%", borderRadius: 3 } },
    dataLabels: { enabled: false },
    legend: { position: "top" as const },
    title: chartTitle(props.def.title),
    yaxis: { title: axisTitle(unitLabel.value) },
  }),
)

function fmt(value: number | null, unit: ChartUnit): string {
  if (value == null) return "—"
  if (unit === "money") return formatAmount(value, props.currency)
  if (unit === "percent") return formatPercent(value, 1)
  return formatCompact(value)
}

const hasData = computed(() => props.def.series.some((s) => s.data.some((v) => v != null)))
</script>

<template>
  <div class="card p-6" :data-testid="`fin-chart-${def.id}`">
    <div class="mb-3 flex items-baseline justify-between gap-3">
      <h2 class="card-title">{{ def.title }}</h2>
      <div class="flex shrink-0 items-center gap-3">
        <span class="text-xs text-muted">{{ unitLabel }}</span>
        <button
          type="button"
          class="btn-ghost text-xs"
          :aria-pressed="showTable"
          @click="showTable = !showTable"
        >
          {{ showTable ? t("research.divFinShowChart") : t("research.divFinShowTable") }}
        </button>
      </div>
    </div>

    <component :is="'apexchart'" v-if="hasData && !showTable" :options="options" :series="options.series" />
    <p v-else-if="!hasData" class="text-sm text-muted">{{ t("research.notAvailable") }}</p>

    <div v-if="showTable" class="overflow-x-auto">
      <table class="w-full min-w-[480px] text-sm">
        <thead>
          <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
            <th class="py-2 pr-3">{{ t("research.year") }}</th>
            <th v-for="s in def.series" :key="s.key" class="py-2 pr-3 text-right">{{ s.label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(year, i) in def.categories" :key="year" class="border-b border-border">
            <td class="py-2 pr-3 font-medium">{{ year }}</td>
            <td v-for="s in def.series" :key="s.key" class="py-2 pr-3 text-right">{{ fmt(s.data[i], s.unit) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="def.note" class="mt-2 text-xs text-muted">{{ def.note }}</p>
  </div>
</template>