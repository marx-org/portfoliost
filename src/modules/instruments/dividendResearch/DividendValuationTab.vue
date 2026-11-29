<script setup lang="ts">
/**
 * §294 — Valuation tab. Analyst fair value, multiples, historical yield bands and
 * the Weiss quality signal are distinct and render "Not available" until a real
 * source exists; the original DCF/DDM form validates and emits a request but
 * does not claim an unimplemented calculation.
 */
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { getQuote } from "@/api/instruments"
import type { QuoteAapl } from "@/api/types"
import { formatAmount, formatNumber } from "@/utils/format"
import DividendYieldChart from "./DividendYieldChart.vue"
import DividendQualityScore from "./DividendQualityScore.vue"
import DividendValuationScenarioDialog, { type ScenarioResult } from "./DividendValuationScenarioDialog.vue"
import DividendValuationWorkbench from "./DividendValuationWorkbench.vue"
import { renderValuationEvidence, type QualityScore } from "./valuation"

const { t } = useI18n()
const route = useRoute()
const symbol = computed(() => String(route.params.symbol).toUpperCase())

const quote = ref<QuoteAapl | null>(null)
const loading = ref(true)
const dialogOpen = ref(false)
const trigger = ref<HTMLElement | null>(null)
const result = ref<ScenarioResult | null>(null)
const view = ref<"summary" | "workbench">("summary")

onMounted(async () => {
  try {
    quote.value = await getQuote(symbol.value)
  } catch {
    quote.value = null
  } finally {
    loading.value = false
  }
})

const currency = computed(() => quote.value?.currency ?? null)
const price = computed(() => quote.value?.currentPrice ?? null)

const evidence = computed(() =>
  renderValuationEvidence(
    {
      analystFairValue: null,
      price: price.value,
      currency: currency.value,
      pe: null,
      forwardPe: null,
      priceFcf: null,
      chowder: null,
    },
    { t, money: (v, c) => formatAmount(v, c), number: (v) => formatNumber(v, 2) },
  ),
)

// No historical yield-band or quality-score source in the UI phase.
const qualityScore: QualityScore | null = null

function closeDialog() {
  dialogOpen.value = false
  trigger.value?.focus()
}
</script>

<template>
  <div class="space-y-6" data-testid="dividend-valuation">
    <p v-if="loading" class="text-sm text-muted">{{ t("research.loadingResearch") }}</p>

    <template v-if="!loading">
      <div class="flex gap-2">
        <button type="button" class="text-xs" :class="view === 'summary' ? 'btn-primary' : 'btn-secondary'" :aria-pressed="view === 'summary'" @click="view = 'summary'">{{ t("research.divValSummary") }}</button>
        <button type="button" class="text-xs" :class="view === 'workbench' ? 'btn-primary' : 'btn-secondary'" :aria-pressed="view === 'workbench'" @click="view = 'workbench'">{{ t("research.divValWorkbench") }}</button>
      </div>

      <template v-if="view === 'summary'">
        <div class="card p-6">
          <div class="mb-3 flex items-center justify-between gap-3">
            <h2 class="card-title">{{ t("research.divValEvidence") }}</h2>
            <button ref="trigger" type="button" class="btn-secondary text-sm" @click="dialogOpen = true">
              {{ t("research.divValQuickScenario") }}
            </button>
          </div>
          <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div v-for="tile in evidence" :key="tile.key" class="rounded-lg bg-surface-2 p-4">
              <p class="text-xs text-muted">{{ tile.label }}</p>
              <p class="text-lg font-semibold" :class="tile.unavailable ? 'text-muted' : ''">{{ tile.value }}</p>
            </div>
          </div>
        </div>

        <DividendYieldChart :bands="[]" />
        <DividendQualityScore :score="qualityScore" />
      </template>

      <DividendValuationWorkbench v-else :currency="currency" />
    </template>

    <DividendValuationScenarioDialog :open="dialogOpen" :result="result" @close="closeDialog" />
  </div>
</template>