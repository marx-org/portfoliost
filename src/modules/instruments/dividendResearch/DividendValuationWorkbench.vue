<script setup lang="ts">
/**
 * §294 — full Valuation workbench, rendered inside the Valuation tab (no new
 * Research submenu). Three scenarios, five method controls, a five-year forecast
 * grid, growth/multiple assumptions, a comparison chart and a selected-scenario
 * breakdown. It shares the quick dialog's field/state helpers and runs no local
 * finance engine: results arrive via test-only props and compute is unavailable.
 */
import { computed, reactive, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import DividendForecastScenarioTable from "./DividendForecastScenarioTable.vue"
import DividendMultipleScenarioCard from "./DividendMultipleScenarioCard.vue"
import DividendScenarioChart from "./DividendScenarioChart.vue"
import {
  defaultWorkbench,
  exportScenarioCsv,
  minMaxValid,
  MODEL_METHODS,
  parseLocaleNumber,
  SCENARIO_KEYS,
  type ModelMethod,
  type ScenarioKey,
} from "./workbench"

export interface WorkbenchResult {
  price: number
  cagr: number
  presentValue?: number
  terminalValue?: number
  perShare?: number
}

const props = withDefaults(
  defineProps<{ currency: string | null; results?: Partial<Record<ScenarioKey, WorkbenchResult>> }>(),
  { results: () => ({}) },
)
const { t } = useI18n()

const state = reactive(defaultWorkbench())
const selected = ref<ScenarioKey>("base")
const minStr = ref("10")
const maxStr = ref("20")
const growthStr = ref("0")
const exitStr = ref("0")
const discountStr = ref("0")

const scenario = computed(() => state.scenarios[selected.value])
const methods = computed(() => MODEL_METHODS.map((m) => ({ ...m, label: t(m.label) })))
const multipleValid = computed(() => minMaxValid(parseLocaleNumber(minStr.value), parseLocaleNumber(maxStr.value)))
const result = computed(() => props.results[selected.value] ?? null)

watch(
  () => props.results,
  (results) => {
    for (const key of SCENARIO_KEYS) {
      const r = results[key]
      if (r) {
        state.scenarios[key].price = r.price
        state.scenarios[key].cagr = r.cagr
      }
    }
  },
  { immediate: true },
)

function setMethod(m: ModelMethod) {
  state.method = m
}
function setBasis(b: "TTM" | "forward") {
  state.basis = b
}
function applyAssumptions() {
  scenario.value.growth = parseLocaleNumber(growthStr.value)
  scenario.value.exitMultiple = parseLocaleNumber(exitStr.value)
  scenario.value.discountRate = parseLocaleNumber(discountStr.value)
}
function reset() {
  Object.assign(state, defaultWorkbench())
  growthStr.value = "0"
  exitStr.value = "0"
  discountStr.value = "0"
  minStr.value = "10"
  maxStr.value = "20"
}
function downloadCsv() {
  const csv = exportScenarioCsv(state, selected.value)
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `valuation-${selected.value}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="space-y-6" data-testid="valuation-workbench">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="card-title">{{ t("research.divWbTitle") }}</h2>
      <div class="flex gap-2">
        <button type="button" class="btn-ghost text-sm" @click="reset">{{ t("research.divScenarioReset") }}</button>
        <button type="button" class="btn-secondary text-sm" @click="downloadCsv">{{ t("research.divWbExport") }}</button>
      </div>
    </div>

    <div class="flex flex-wrap gap-2">
      <button
        v-for="m in methods"
        :key="m.value"
        type="button"
        class="text-xs"
        :class="state.method === m.value ? 'btn-primary' : 'btn-secondary'"
        :aria-pressed="state.method === m.value"
        @click="setMethod(m.value)"
      >
        {{ m.label }}
      </button>
    </div>

    <div class="flex items-center gap-2">
      <span class="text-sm text-muted">{{ t("research.divScenarioBasis") }}:</span>
      <button type="button" class="text-xs" :class="state.basis === 'TTM' ? 'btn-primary' : 'btn-secondary'" @click="setBasis('TTM')">{{ t("research.divScenarioBasisTtm") }}</button>
      <button type="button" class="text-xs" :class="state.basis === 'forward' ? 'btn-primary' : 'btn-secondary'" @click="setBasis('forward')">{{ t("research.divScenarioBasisForward") }}</button>
    </div>

    <div class="flex gap-2">
      <button
        v-for="key in SCENARIO_KEYS"
        :key="key"
        type="button"
        class="text-xs"
        :class="selected === key ? 'btn-primary' : 'btn-secondary'"
        :aria-pressed="selected === key"
        @click="selected = key"
      >
        {{ t(`research.divWbScenario_${key}`) }}
      </button>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <label class="block">
        <span class="label">{{ t("research.divWbGrowth") }}</span>
        <input v-model="growthStr" type="text" inputmode="decimal" class="input" @change="applyAssumptions" />
      </label>
      <label class="block">
        <span class="label">{{ t("research.divScenarioTerminalMultiple") }}</span>
        <input v-model="exitStr" type="text" inputmode="decimal" class="input" @change="applyAssumptions" />
      </label>
      <label class="block">
        <span class="label">{{ t("research.divScenarioDiscountRate") }}</span>
        <input v-model="discountStr" type="text" inputmode="decimal" class="input" @change="applyAssumptions" />
      </label>
    </div>

    <div class="grid grid-cols-2 gap-4">
      <label class="block">
        <span class="label">{{ t("research.divWbMinMultiple") }}</span>
        <input v-model="minStr" type="text" inputmode="decimal" class="input" />
      </label>
      <label class="block">
        <span class="label">{{ t("research.divWbMaxMultiple") }}</span>
        <input v-model="maxStr" type="text" inputmode="decimal" class="input" />
      </label>
    </div>
    <p v-if="!multipleValid" class="text-xs text-danger">{{ t("research.divWbMinMaxError") }}</p>

    <DividendForecastScenarioTable :scenario="scenario" :method="state.method" />
    <DividendMultipleScenarioCard :state="state" :currency="currency" />
    <DividendScenarioChart :state="state" :currency="currency" />

    <div v-if="result" class="card p-6" data-testid="pv-breakdown">
      <h2 class="card-title mb-2">{{ t("research.divWbBreakdown") }}</h2>
      <p class="text-sm text-muted">{{ t("research.divScenarioPv") }}: {{ result.presentValue ?? t("research.notAvailable") }}</p>
      <p class="text-sm text-muted">{{ t("research.divScenarioTerminalValue") }}: {{ result.terminalValue ?? t("research.notAvailable") }}</p>
      <p class="text-sm text-muted">{{ t("research.divScenarioPerShare") }}: {{ result.perShare ?? t("research.notAvailable") }}</p>
    </div>

    <p class="text-xs text-muted">{{ t("research.divScenarioUnavailable") }}</p>
  </div>
</template>