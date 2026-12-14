<script setup lang="ts">
/**
 * Reusable portfolio performance chart (plan §27.4, §41): plots the raw
 * absolute `value` series (0 → ~111k USD) with an absolute, flow-mirrored
 * benchmark overlay. The cumulative TWR/MWR/simple columns in the payload are
 * return statistics — they do NOT drive the equity lines.
 */
import { useI18n } from "vue-i18n"
import { computed } from "vue"
import { formatCompactCurrency, formatCurrency } from "@/utils/format"
import { useAnonymizeStore } from "@/stores/anonymize"
import { axisTitle, chartTitle, withSharedChart } from "@/utils/chartOptions"
import type { PortfolioAnalytics } from "@/api/types"

interface PerformancePoint {
  date?: string
  value?: number
  /** Cumulative net money-in (same currency as `value`). When present, drawn
   * as a second "Invested" line so value − invested = profit at a glance. */
  invested?: number | null
  /** §78.5 — base-currency cost of positions held on this day that have no
   * price, so `value` does not include them. Absent = not measured (a row
   * written before the column existed), which is NOT the same as 0. */
  unpricedValue?: number | null
  /** Remaining cost basis (informative overlay, not added to `value`). */
  capitalBasis?: number | null
  /** Cumulative dividends + interest received (informative overlay). */
  cumulativeIncome?: number | null
  /** Cumulative option receipts (informative overlay). */
  cumulativeOptions?: number | null
  cumulativeTwr?: number | null
  cumulativeMwr?: number | null
  cumulativeSimple?: number | null
}

type BenchmarkSeries = NonNullable<PortfolioAnalytics["benchmarks"]>[number]

const props = withDefaults(
  defineProps<{
    timeSeries: PerformancePoint[]
    benchmarks?: BenchmarkSeries[]
    currency?: string
    color?: string
    backfillPending?: boolean
    loading?: boolean
    height?: number
    /** Built-in ApexCharts title, used by Charting so exports carry the heading. */
    title?: string
    /** Optional axis titles (Charting); omitted on the portfolio chart. */
    xaxisTitle?: string
    yaxisTitle?: string
    /** §63.8 — a recompute/backfill pass is in flight. The chart is grayed
     * out and non-interactable (no tooltip / no re-trigger) until it finishes. */
    recomputing?: boolean
    /** §63.8 — held symbols the last backfill had no price bar for. Non-empty →
     * the value series is a partial sum; a warning chip is shown. */
    gapSymbols?: string[] | null
    /** §72.30 — the subset of `gapSymbols` STILL HELD on the window's last day.
     * Non-empty means the LATEST point on this chart is itself short, which is
     * the claim the warning makes about the number in front of the user.
     *
     * `gapSymbols` on its own is window-wide and cannot carry that claim: PROD
     * on 2026-10-01 rendered "Value excludes 7 positions without price history"
     * for IKE Beata, whose 7 flagged symbols had all been sold — the current
     * point was complete. A warning that is wrong about the number next to it is
     * worse than silence, because it is believed. */
     heldGapSymbols?: string[] | null
     showInvested?: boolean
     /** Draw the informative capital/income/option overlays (Charting). Off by
      * default so the existing Performance tab is unchanged. */
     showOverlays?: boolean
     /** The Charting pages reuse this renderer but own their own refresh, so the
      * portfolio-only recompute control is hidden there. */
     showRecompute?: boolean
  }>(),
   { benchmarks: () => [], currency: "USD", color: "var(--accent)", backfillPending: false, loading: false, height: 300, title: "", xaxisTitle: "", yaxisTitle: "", recomputing: false, gapSymbols: null, heldGapSymbols: null, showInvested: true, showOverlays: false, showRecompute: true },
)

const emit = defineEmits<{ recompute: [] }>()

// #272 — the mask state feeds `chartKey` below (stale-axis fix): the axis
// labels are imperative ApexCharts DOM, so the chart must remount when the
// toggle flips — the formatter closures read the gate at render time.
const anonymize = useAnonymizeStore()

const toPoint = (p: { date?: string; value?: number }): [number, number] => [new Date(p.date ?? "").getTime(), p.value ?? 0]

// §cash-invested overlay — the "Invested" line (cumulative net money-in) is
// only drawn when the caller passes it through, so it shows on the per-
//portfolio performance chart AND the combined chart. Same currency as value.
const hasInvested = computed(() => props.showInvested !== false && props.timeSeries.some((p) => p.invested != null))
const INVESTED_COLOR = "#0ea5e9"
const hasCapitalBasis = computed(() => props.showOverlays && props.timeSeries.some((p) => p.capitalBasis != null))
const hasIncome = computed(() => props.showOverlays && props.timeSeries.some((p) => p.cumulativeIncome != null))
const hasOptions = computed(() => props.showOverlays && props.timeSeries.some((p) => p.cumulativeOptions != null))
/** Informative overlays (never added to value): capital basis, cumulative
 *  income and cumulative options. Off unless the caller opts in. */
const overlays = computed(() => [
  ...(hasCapitalBasis.value ? [{ name: t("chartSeries.capitalBasis"), color: "#94a3b8", field: "capitalBasis" as const }] : []),
  ...(hasIncome.value ? [{ name: t("chartSeries.cumulativeIncome"), color: "#10b981", field: "cumulativeIncome" as const }] : []),
  ...(hasOptions.value ? [{ name: t("chartSeries.cumulativeOptions"), color: "#f59e0b", field: "cumulativeOptions" as const }] : []),
])

// §63.8 / §72.30 — TWO different claims, and the component says the one that is
// true of the point it is drawing.
//
//   - `heldGapSymbols` non-empty → the LATEST point excludes them. "Value is a
//     partial sum" is accurate and urgent.
//   - `gapSymbols` non-empty but `heldGapSymbols` empty → the gaps are all in
//     earlier history (positions since sold). Today's number is complete; the
//     CHART's past is not. Saying "value excludes N positions" here was the PROD
//     defect — it warned about a value that was not short.
//
// The history case is still reported, never dropped: a curve with holes is worth
// knowing about, and §72.30 widened the window-wide scan precisely to catch it.
// It just is not allowed to impersonate a defect in today's number.
const heldGapCount = computed(() => props.heldGapSymbols?.length ?? 0)
const historyGapCount = computed(() => {
  const all = props.gapSymbols?.length ?? 0
  return Math.max(0, all - heldGapCount.value)
})
/**
 * §78.5 — how much money the value line is NOT drawing, and over what span.
 *
 * `gapSymbols` names the symbols and `heldGapSymbols` says whether TODAY is
 * short. Neither says **how much**, which is the part a user can act on: "7
 * positions" is a bookkeeping detail, "up to 10,465 PLN is missing from this
 * curve" is the size of the problem.
 *
 * The peak is reported rather than the sum on purpose. These positions are held
 * for months, so a sum would multiply the same money by its holding period and
 * report a number no one can reconcile against the chart. The peak is what any
 * single day of the line was short by, which is comparable to the drop it
 * explains.
 *
 * Absent `unpricedValue` is NOT zero. A row written before the column existed
 * omits the field, and reading that as "nothing withheld" would understate the
 * problem on exactly the series that need the warning — so it is treated as
 * unknown and simply not mentioned.
 */
const unpriced = computed(() => {
  const affected = props.timeSeries.filter(
    (p): p is PerformancePoint & { unpricedValue: number } =>
      typeof p.unpricedValue === "number" && p.unpricedValue > 0,
  )
  if (affected.length === 0) return null
  const peak = affected.reduce((a, b) => (b.unpricedValue > a.unpricedValue ? b : a))
  return {
    peak: peak.unpricedValue,
    first: affected[0].date ?? null,
    last: affected[affected.length - 1].date ?? null,
    days: affected.length,
  }
})
/** "up to 10,465.32 PLN" — the amount, in the portfolio's own currency. */
const unpricedAmount = computed(() =>
  unpriced.value ? `up to ${formatCurrency(unpriced.value.peak, props.currency)}` : "",
)
const gapMessage = computed(() => {
  // §78.5 — the amount and the count describe DIFFERENT windows and never share
  // a sentence. `gapSymbols` is window-wide by design (§72.30); the series here
  // is timeframe-filtered. On IKE Beata, 1Y reports 7 gap symbols with 0 of them
  // held in the visible window, while ALL reports the same 7 with 1,016 of 1,801
  // days withheld. "7 positions, up to 10,465 PLN" would assert a count about a
  // period the amount does not describe.
  if (heldGapCount.value > 0) {
    const n = heldGapCount.value
    const amt = unpricedAmount.value
    return amt
      ? t("chartSeries.valueExcludesWithAmount", { count: n, amount: amt })
      : t("chartSeries.valueExcludes", { count: n })
  }
  if (historyGapCount.value > 0) {
    const amt = unpricedAmount.value
    if (amt) return t("chartSeries.historyAmount", { amount: amt })
    const n = historyGapCount.value
    return t("chartSeries.historyCount", { count: n })
  }
  return ""
})
// Config-only options (no `series`). The object is memoised by
// (currency, colour, benchmark names) so a data swap that keeps the same
// configuration reuses the identical `options` reference (vue3-apexcharts
// then skips its updateOptions path, whose JSON deep-clone would drop the
// y-axis formatter function). §48.6e B3: the data itself is guaranteed to
// reach the chart by the `chartKey` remount below, which rebuilds the chart
// from scratch with the current series + formatter.
let chartOptionsCache: { key: string; value: ChartOptions } | null = null
type ChartOptions = ReturnType<typeof buildChartOptions>

/** Stable colors keep multiple benchmark overlays distinguishable. */
const BENCHMARK_COLORS: Record<string, string> = {
  SPY: "#94a3b8",
  QQQ: "#c084fc",
  DIA: "#f59e0b",
  IWM: "#34d399",
  VTI: "#22d3ee",
  EFA: "#f472b6",
  AGG: "#fb7185",
}
const BENCHMARK_FALLBACK_COLORS = ["#a78bfa", "#2dd4bf", "#f97316", "#e879f9"]

function benchmarkColor(benchmark: BenchmarkSeries, index: number): string {
  const symbol = (benchmark.symbol ?? "").toUpperCase()
  return BENCHMARK_COLORS[symbol] ?? BENCHMARK_FALLBACK_COLORS[index % BENCHMARK_FALLBACK_COLORS.length]
}

function buildChartOptions() {
  const benchmarks = props.benchmarks ?? []
  const hasInv = hasInvested.value
  const ov = overlays.value
  // Series slots: 0 = Portfolio, 1 = Invested (optional), then the informative
  // overlays, then benchmarks. Every slot is in the same display currency.
  const valueSeriesNames = [
    t("chartSeries.portfolio"),
    ...(hasInv ? [t("chartSeries.invested")] : []),
    ...ov.map((o) => o.name),
    ...benchmarks.map((b) => b.name || b.symbol || t("chartSeries.benchmark")),
  ]
  return {
    chart: { type: "line" as const, toolbar: { show: false }, zoom: { enabled: false } },
    ...(props.title ? { title: chartTitle(props.title) } : {}),
    colors: [props.color, ...(hasInv ? [INVESTED_COLOR] : []), ...ov.map((o) => o.color), ...benchmarks.map(benchmarkColor)],
    xaxis: {
      type: "datetime" as const,
      labels: { datetimeUTC: false },
      ...(props.xaxisTitle ? { title: axisTitle(props.xaxisTitle) } : {}),
    },
    // Portfolio, Invested, and the absolute flow-mirrored benchmarks share one
    // currency axis so a deposit/withdrawal is visible in every line.
    yaxis: [
      {
        seriesName: valueSeriesNames,
        ...(props.yaxisTitle ? { title: axisTitle(props.yaxisTitle) } : {}),
        labels: { formatter: (v: number) => formatCompactCurrency(v, props.currency) },
      },
    ],
    tooltip: {
      shared: true,
      y: {
        formatter: (v: number) => formatCurrency(v, props.currency),
      },
    },
    // All lines are solid: the legend and stable per-benchmark colors distinguish
    // the series without turning the benchmark into visual noise.
    // fill.type = "solid" is load-bearing: for line charts ApexCharts uses
    // fill.fillPath() as the stroke paint (not stroke.fill), so the shared
    // gradient fill (opacityFrom 0.25 → opacityTo 0) would make every line
    // fade to invisible. Solid fill → solid stroke.
    stroke: {
      width: [2.5, ...(hasInv ? [1.75] : []), ...ov.map(() => 1.5), ...benchmarks.map(() => 1.75)],
      dashArray: [0, ...(hasInv ? [0] : []), ...ov.map(() => 0), ...benchmarks.map(() => 0)],
    },
    fill: { type: "solid" as const },
    dataLabels: { enabled: false },
  }
}

const chartOptions = computed(() => {
  const benchmarks = props.benchmarks ?? []
  const key = [
    props.currency,
    props.color,
    props.title,
    props.xaxisTitle,
    props.yaxisTitle,
    ...benchmarks.map((b) => b.name || b.symbol || "Benchmark"),
  ].join("|")
  if (chartOptionsCache?.key === key) return chartOptionsCache.value
  const value = withSharedChart(buildChartOptions())
  chartOptionsCache = { key, value }
  return value
})

const seriesData = computed(() => {
  const benchmarks = props.benchmarks ?? []
  return [
    { name: t("chartSeries.portfolio"), data: props.timeSeries.map(toPoint) },
    ...(hasInvested.value
      ? [{ name: t("chartSeries.invested"), data: props.timeSeries.map((p) => [new Date(p.date ?? "").getTime(), p.invested ?? 0]) }]
      : []),
    ...overlays.value.map((o) => ({
      name: o.name,
      data: props.timeSeries.map((p) => [new Date(p.date ?? "").getTime(), (p[o.field] as number | null | undefined) ?? 0]),
    })),
    ...benchmarks.map((b) => ({
      name: b.name || b.symbol || t("chartSeries.benchmark"),
      data: (b.absoluteTimeSeries ?? []).map(toPoint),
    })),
  ]
})

// §48.6e B3 — remount key (PriceChart §47.6/§48.5 precedent): vue3-apexcharts'
// prop-update path is unreliable in this stack — a data swap after mount is
// never pushed into the running instance (and its JSON deep-clone drops the
// y-axis formatter on updateOptions). A fresh mount is the only reliable way
// to guarantee the chart shows the current series in the current currency.
// The fingerprint (length + first/last values per series) changes on every
// real data swap: analytics load, Recompute, and the §48.6e display-currency
// re-conversion; currency/colour/height/benchmark names cover config changes.
const chartKey = computed(() => {
  const benchmarks = props.benchmarks ?? []
  const tail = (pts?: Array<{ value?: number }>) => (pts?.at(-1)?.value ?? "").toString()
  return [
    props.currency,
    // #272 (owner, 2026-12-14) — the axis labels are imperative ApexCharts DOM:
    // flipping the anonymize toggle changes no series, so without the mask state
    // in this key the chart keeps its stale labels until the next data swap.
    anonymize.masked ? "masked" : "",
    props.color,
    props.height,
    props.title,
    props.xaxisTitle,
    props.yaxisTitle,
    hasInvested.value ? "inv" : "",
    overlays.value.map((o) => `${o.name}:${(props.timeSeries.at(-1)?.[o.field] as number | null | undefined) ?? ""}`).join(","),
    benchmarks.map((b) => b.name || b.symbol || t("chartSeries.benchmark")).join(","),
    `${props.timeSeries.length}|${(props.timeSeries[0]?.value ?? "").toString()}|${tail(props.timeSeries)}|${(props.timeSeries.at(-1)?.invested ?? "").toString()}`,
    ...benchmarks.map((b) => `${(b.absoluteTimeSeries ?? []).length}|${tail(b.absoluteTimeSeries)}`),
  ].join("~")
})

// Merged config + data object (unit-test compatibility).
const options = computed(() => ({ ...chartOptions.value, series: seriesData.value }))

defineExpose({ options, chartOptions, seriesData })
const { t } = useI18n()
</script>

<template>
  <div data-testid="portfolio-performance-chart">
    <div v-if="showRecompute" class="mb-2 flex items-center justify-between">
      <span />
      <button
        type="button"
        class="btn-secondary text-xs"
        data-testid="portfolio-chart-recompute"
        :disabled="loading || recomputing"
        @click="emit('recompute')"
      >
        {{ recomputing ? t("chartSeries.recomputing") : t("chartSeries.recompute") }}
      </button>
    </div>
    <div
      class="relative transition-opacity duration-300"
      :class="{ 'pointer-events-none select-none opacity-50': recomputing }"
    >
      <component :is="'apexchart'" :key="chartKey" v-if="timeSeries.length" :options="chartOptions" :series="seriesData" :height="height" />
      <p v-else class="text-sm text-muted">{{ t("chartSeries.noAnalytics") }}</p>
      <div v-if="loading" class="absolute inset-0 flex items-center justify-center rounded-lg bg-white/70 dark:bg-slate-900/70">
        <span class="text-sm font-medium text-muted">{{ t("chartSeries.refreshing") }}</span>
      </div>
      <!-- §63.8 — gray-out overlay while a recompute/backfill is in flight -->
      <div v-if="recomputing" class="absolute inset-0 flex items-center justify-center rounded-lg bg-white/40 dark:bg-slate-900/40">
        <span class="text-sm font-medium text-muted" data-testid="portfolio-chart-recomputing-overlay">
          {{ t("chartSeries.recomputing") }}
        </span>
      </div>
    </div>
    <!-- §63.8 — value is a partial sum when some held symbols lack price history -->
    <p v-if="gapMessage" class="mt-2 text-xs font-medium text-amber-600 dark:text-amber-400" data-testid="portfolio-chart-gap-warning">
      {{ gapMessage }}
    </p>
    <p v-if="backfillPending" class="mt-2 text-xs text-muted">
      {{ t("chartSeries.historyLoading") }}
    </p>
  </div>
</template>
