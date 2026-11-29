<script setup lang="ts">
/** §294 — historical dividend yield bands (low/mid/high). Empty → unavailable. */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { withSharedChart, chartTitle, axisTitle } from "@/utils/chartOptions"
import { formatPercent } from "@/utils/format"
import { renderYieldBands, type YieldBand } from "./valuation"

const props = defineProps<{ bands: YieldBand[] }>()
const { t } = useI18n()

const chart = computed(() => renderYieldBands(props.bands))
const hasData = computed(() => chart.value.categories.length > 0)

const options = computed(() =>
  withSharedChart({
    chart: { type: "line" as const, height: 280, toolbar: { show: false } },
    colors: ["var(--emerald)", "var(--accent)", "var(--red)"],
    series: [
      { name: t("research.divYieldLow"), data: chart.value.low },
      { name: t("research.divYieldMid"), data: chart.value.mid },
      { name: t("research.divYieldHigh"), data: chart.value.high },
    ],
    xaxis: { categories: chart.value.categories },
    legend: { position: "top" as const },
    title: chartTitle(t("research.divYieldTitle")),
    yaxis: { title: axisTitle("%"), labels: { formatter: (n: number) => formatPercent(n, 1) } },
  }),
)
</script>

<template>
  <div class="card p-6" data-testid="dividend-yield-chart">
    <h2 class="card-title mb-3">{{ t("research.divYieldTitle") }}</h2>
    <component :is="'apexchart'" v-if="hasData" :options="options" :series="options.series" />
    <p v-else class="text-sm text-muted">{{ t("research.notAvailable") }}</p>
  </div>
</template>