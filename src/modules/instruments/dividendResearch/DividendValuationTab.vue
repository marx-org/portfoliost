<script setup lang="ts">
/**
 * §294 — Valuation tab, backed by the contract card. Analyst fair value,
 * multiples, yield and the Weiss quality signal are distinct and read Not
 * available when the API has none. The quick dialog and full workbench share the
 * same scenario state; results come from the mock valuation endpoint.
 */
import { computed, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { formatAmount, formatNumber } from "@/utils/format"
import DividendYieldChart from "./DividendYieldChart.vue"
import DividendQualityScore from "./DividendQualityScore.vue"
import DividendValuationScenarioDialog, { type ScenarioResult } from "./DividendValuationScenarioDialog.vue"
import DividendValuationWorkbench from "./DividendValuationWorkbench.vue"
import { renderValuationEvidence, type QualityScore } from "./valuation"
import { useDividendResearch } from "./useDividendResearch"

const { t } = useI18n()
const route = useRoute()
const symbol = computed(() => String(route.params.symbol).toUpperCase())
const { card, loading } = useDividendResearch(() => symbol.value)

const dialogOpen = ref(false)
const trigger = ref<HTMLElement | null>(null)
const result = ref<ScenarioResult | null>(null)
const view = ref<"summary" | "workbench">("summary")

const currency = computed(() => card.value?.valuation?.currency ?? card.value?.coverage?.currency ?? null)
const price = computed(() => card.value?.valuation?.price ?? null)

const evidence = computed(() => {
  const v = card.value?.valuation
  return renderValuationEvidence(
    {
      analystFairValue: v?.analystFairValue ?? null,
      price: price.value,
      currency: currency.value,
      pe: v?.pe ?? null,
      forwardPe: v?.forwardPe ?? null,
      priceFcf: v?.priceFcf ?? null,
      chowder: v?.chowder ?? null,
    },
    { t, money: (val, c) => formatAmount(val, c), number: (val) => formatNumber(val, 2) },
  )
})

const qualityScore = computed((): QualityScore | null => {
  const q = card.value?.valuation?.qualityScore
  return q ? ({ overall: q.overall ?? 0, components: q.components ?? [] } as QualityScore) : null
})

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