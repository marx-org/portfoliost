<script setup lang="ts">
/**
 * §294 — original DCF/DDM scenario form. It validates its explicit model/basis
 * and assumptions and emits a scenario request; the calculation itself is
 * unavailable in the UI phase (the compute action is disabled), with a
 * test-only `result` prop to exercise the breakdown visual state.
 */
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import {
  defaultScenario,
  validateScenarioInputs,
  type ScenarioInputs,
  type ScenarioModel,
  type ScenarioBasis,
  type TerminalMode,
} from "./valuation"

export interface ScenarioResult {
  presentValue: number
  terminalValue: number
  perShare: number
}

const props = withDefaults(defineProps<{ open: boolean; result?: ScenarioResult | null }>(), {
  result: null,
})
const emit = defineEmits<{ close: []; "scenario-request": [ScenarioInputs] }>()

const { t } = useI18n()
const inputs = reactive<ScenarioInputs>(defaultScenario())
const firstInput = ref<HTMLInputElement | null>(null)

const validation = computed(() => validateScenarioInputs(inputs))
const errorText: Record<string, string> = {
  baseline: "research.divScenarioErrBaseline",
  horizon: "research.divScenarioErrHorizon",
  discountRate: "research.divScenarioErrDiscount",
  terminalGrowth: "research.divScenarioErrTerminalGrowth",
  terminalMultiple: "research.divScenarioErrTerminalMultiple",
  rLeqG: "research.divScenarioErrRLeqG",
}

function reset() {
  Object.assign(inputs, defaultScenario())
}

function request() {
  if (!validation.value.valid) return
  emit("scenario-request", validation.value.normalized)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") emit("close")
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      window.addEventListener("keydown", onKeydown)
      await nextTick()
      firstInput.value?.focus()
    } else {
      window.removeEventListener("keydown", onKeydown)
    }
  },
  { immediate: true },
)

onMounted(async () => {
  if (props.open) {
    await nextTick()
    firstInput.value?.focus()
  }
})

const models: { value: ScenarioModel; label: string }[] = [
  { value: "dcf", label: "research.divScenarioDcf" },
  { value: "ddm", label: "research.divScenarioDdm" },
]
const bases: { value: ScenarioBasis; label: string }[] = [
  { value: "TTM", label: "research.divScenarioBasisTtm" },
  { value: "forward", label: "research.divScenarioBasisForward" },
]
const terminalModes: { value: TerminalMode; label: string }[] = [
  { value: "growth", label: "research.divScenarioTerminalGrowth" },
  { value: "multiple", label: "research.divScenarioTerminalMultiple" },
]
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" @click.self="emit('close')">
    <div role="dialog" aria-modal="true" :aria-label="t('research.divScenarioTitle')" class="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-surface p-6 shadow-card">
      <h2 class="card-title mb-4">{{ t("research.divScenarioTitle") }}</h2>

      <div class="mb-4">
        <p class="label">{{ t("research.divScenarioModel") }}</p>
        <div class="flex gap-2">
          <button v-for="m in models" :key="m.value" type="button" class="text-xs" :class="inputs.model === m.value ? 'btn-primary' : 'btn-secondary'" :aria-pressed="inputs.model === m.value" @click="inputs.model = m.value">{{ t(m.label) }}</button>
        </div>
      </div>

      <div class="mb-4">
        <p class="label">{{ t("research.divScenarioBasis") }}</p>
        <div class="flex gap-2">
          <button v-for="b in bases" :key="b.value" type="button" class="text-xs" :class="inputs.basis === b.value ? 'btn-primary' : 'btn-secondary'" :aria-pressed="inputs.basis === b.value" @click="inputs.basis = b.value">{{ t(b.label) }}</button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <label class="block">
          <span class="label">{{ inputs.model === "dcf" ? t("research.divScenarioFcfPerShare") : t("research.divScenarioDps") }}</span>
          <input ref="firstInput" v-model.number="inputs.perShareBaseline" type="number" step="0.01" class="input" />
        </label>
        <label class="block">
          <span class="label">{{ t("research.divScenarioHorizon") }}</span>
          <input v-model.number="inputs.horizon" type="number" step="1" class="input" />
        </label>
        <label class="block">
          <span class="label">{{ t("research.divScenarioStageGrowth") }}</span>
          <input v-model.number="inputs.stageGrowth" type="number" step="0.1" class="input" />
        </label>
        <label class="block">
          <span class="label">{{ t("research.divScenarioDiscountRate") }}</span>
          <input v-model.number="inputs.discountRate" type="number" step="0.1" class="input" />
        </label>
      </div>

      <div class="mb-4 mt-3">
        <p class="label">{{ t("research.divScenarioTerminal") }}</p>
        <div class="flex gap-2">
          <button v-for="tm in terminalModes" :key="tm.value" type="button" class="text-xs" :class="inputs.terminalMode === tm.value ? 'btn-primary' : 'btn-secondary'" :aria-pressed="inputs.terminalMode === tm.value" @click="inputs.terminalMode = tm.value">{{ t(tm.label) }}</button>
        </div>
        <label v-if="inputs.terminalMode === 'multiple'" class="mt-2 block">
          <span class="label">{{ t("research.divScenarioTerminalMultiple") }}</span>
          <input v-model.number="inputs.terminalMultiple" type="number" step="0.1" class="input" />
        </label>
        <label v-else class="mt-2 block">
          <span class="label">{{ t("research.divScenarioTerminalGrowth") }}</span>
          <input v-model.number="inputs.terminalGrowth" type="number" step="0.1" class="input" />
        </label>
      </div>

      <ul v-if="validation.errors.length" class="mb-3 space-y-1">
        <li v-for="err in validation.errors" :key="err" class="text-xs text-danger">{{ t(errorText[err] ?? "research.notAvailable") }}</li>
      </ul>

      <div v-if="result" class="mb-3 rounded-lg bg-surface-2 p-3 text-sm">
        <p class="font-medium">{{ t("research.divScenarioResult") }}</p>
        <p class="text-muted">{{ t("research.divScenarioPv") }}: {{ result.presentValue }}</p>
        <p class="text-muted">{{ t("research.divScenarioTerminalValue") }}: {{ result.terminalValue }}</p>
        <p class="text-muted">{{ t("research.divScenarioPerShare") }}: {{ result.perShare }}</p>
      </div>

      <div class="flex items-center justify-end gap-2">
        <button type="button" class="btn-ghost text-sm" @click="emit('close')">{{ t("research.divScenarioClose") }}</button>
        <button type="button" class="btn-secondary text-sm" @click="reset">{{ t("research.divScenarioReset") }}</button>
        <button type="button" class="btn-primary text-sm" :disabled="!validation.valid" @click="request">{{ t("research.divScenarioRequest") }}</button>
      </div>
      <p class="mt-2 text-right text-xs text-muted">{{ t("research.divScenarioUnavailable") }}</p>
    </div>
  </div>
</template>