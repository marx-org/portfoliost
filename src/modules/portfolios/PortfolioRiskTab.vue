<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { getPortfolioRiskMetrics } from "@/api/portfolios"
import type { PortfolioRiskMetrics } from "@/api/types"
import { formatNumber, formatPercent } from "@/utils/format"
import { withheldText } from "@/utils/withheld"

const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const riskMetrics = ref<PortfolioRiskMetrics | null>(null)

onMounted(async () => {
  try {
    riskMetrics.value = (await getPortfolioRiskMetrics(id)) as PortfolioRiskMetrics | null
  } catch {
    riskMetrics.value = null
  }
})

function riskRow(key: keyof PortfolioRiskMetrics, format: (v: number) => string): string {
  const v = riskMetrics.value?.[key]
  return typeof v === "number" ? format(v) : "—"
}

// #270 — a withheld MWR says why. `/risk-metrics` carries
// `moneyWeightedReturnWithheldReason` next to the null value (`no_capital` for
// a window with no capital, `insufficient_history` when the index is
// unavailable), so the cell renders the reason under the em-dash instead of
// leaving a bare "—". No reason string → no text: the em-dash stands alone and
// a missing reason is never dressed up as "not available".
const mwrWithheldText = computed(() => {
  const reason = riskMetrics.value?.moneyWeightedReturnWithheldReason
  return reason ? withheldText(reason) : null
})
</script>

<template>
  <div class="card p-6">
    <h2 class="mb-4 text-base font-semibold">{{ t("portfolios.riskMetrics") }}</h2>
    <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div class="rounded-lg bg-surface-2 p-4">
        <dt class="text-sm text-muted">{{ t("portfolios.volatility") }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums">{{ riskRow("volatility", formatPercent) }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 p-4">
        <dt class="text-sm text-muted">{{ t("portfolios.maxDrawdown") }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums">{{ riskRow("maxDrawdown", (v) => `-${formatPercent(Math.abs(v))}`) }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 p-4">
        <dt class="text-sm text-muted">{{ t("portfolios.sharpeRatio") }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums">{{ riskRow("sharpeRatio", formatNumber) }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 p-4">
        <dt class="text-sm text-muted">{{ t("portfolios.sortinoRatio") }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums">{{ riskRow("sortinoRatio", formatNumber) }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 p-4">
        <dt class="text-sm text-muted">{{ t("portfolios.calmarRatio") }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums">{{ riskRow("calmarRatio", formatNumber) }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 p-4">
        <dt class="text-sm text-muted">{{ t("portfolios.winRate") }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums">{{ riskRow("winRate", formatPercent) }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 p-4">
        <dt class="text-sm text-muted">{{ t("portfolios.periodReturn") }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums">{{ riskRow("periodReturnPercent", formatPercent) }}</dd>
      </div>
      <div class="rounded-lg bg-surface-2 p-4">
        <dt class="text-sm text-muted">{{ t("portfolios.moneyWeightedReturn") }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums" data-testid="risk-mwr">{{ riskRow("moneyWeightedReturn", formatPercent) }}</dd>
        <p
          v-if="mwrWithheldText"
          class="mt-1 text-xs text-muted"
          data-testid="risk-mwr-withheld"
        >{{ mwrWithheldText }}</p>
      </div>
    </dl>
  </div>
</template>
