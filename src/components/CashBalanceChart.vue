<script setup lang="ts">
/**
 * Reusable cash balance area chart (§62) with a Recompute button.
 * Point shaping (e.g. `balance > 0` filters) stays in the parent — the
 * component renders exactly the points it gets.
 */
import { useI18n } from "vue-i18n"
import { computed } from "vue"
import { formatDate } from "@/utils/format"
import { withSharedChart } from "@/utils/chartOptions"

const props = withDefaults(
  defineProps<{
    points: Array<{ date: string; balance: number }>
    busy?: boolean
    height?: number
  }>(),
  { busy: false, height: 200 },
)

const emit = defineEmits<{ recompute: [] }>()

const chartOptions = computed(() => withSharedChart({
  chart: { type: "area" as const, height: props.height, toolbar: { show: false } },
  colors: ["var(--emerald)"],
  series: [{ name: t("chartSeries.balance"), data: props.points.map((p) => p.balance) }],
  xaxis: { categories: props.points.map((p) => formatDate(p.date)), labels: { show: false } },
  stroke: { curve: "smooth" as const, width: 2, fill: { type: "solid" as const } },
  dataLabels: { enabled: false },
  // Chart-local gradient: slightly taller fade than the shared 0.25/0.
  // stroke.fill.type = "solid" above prevents the gradient from being used
  // as the stroke paint (which would make the line fade to invisible).
  fill: { type: "gradient" as const, gradient: { opacityFrom: 0.3, opacityTo: 0 } },
}))

defineExpose({ chartOptions })
const { t } = useI18n()
</script>

<template>
  <div>
    <div class="mb-2 flex items-center justify-between">
      <span />
      <button
        type="button"
        class="btn-secondary text-xs"
        data-testid="cash-chart-recompute"
        :disabled="busy"
        @click="emit('recompute')"
      >
        {{ t("chartSeries.recompute") }}
      </button>
    </div>
    <component :is="'apexchart'" v-if="points.length" :options="chartOptions" :series="chartOptions.series" />
    <p v-else class="text-sm text-muted">{{ t("chartSeries.noBalanceHistory") }}</p>
  </div>
</template>
