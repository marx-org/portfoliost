<script setup lang="ts">
/** §294 — three scenario comparison cards (price / CAGR), unavailable until computed. */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { formatAmount, formatPercent } from "@/utils/format"
import { SCENARIO_KEYS, type WorkbenchState } from "./workbench"

const props = defineProps<{ state: WorkbenchState; currency: string | null }>()
const { t } = useI18n()

const cards = computed(() =>
  SCENARIO_KEYS.map((key) => {
    const s = props.state.scenarios[key]
    return {
      key,
      label: t(`research.divWbScenario_${key}` as string),
      price: s.price == null ? t("research.notAvailable") : formatAmount(s.price, props.currency),
      cagr: s.cagr == null ? t("research.notAvailable") : formatPercent(s.cagr, 1, true),
    }
  }),
)
</script>

<template>
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-3" data-testid="scenario-cards">
    <div v-for="c in cards" :key="c.key" class="card p-4">
      <p class="text-sm font-medium">{{ c.label }}</p>
      <p class="mt-2 text-xs text-muted">{{ t("research.divWbPrice") }}</p>
      <p class="text-lg font-semibold">{{ c.price }}</p>
      <p class="mt-1 text-xs text-muted">{{ t("research.divWbCagr") }}</p>
      <p class="text-lg font-semibold">{{ c.cagr }}</p>
    </div>
  </div>
</template>