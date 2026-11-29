<script setup lang="ts">
/** §294 — editable five-year fiscal forecast grid for one scenario. */
import { useI18n } from "vue-i18n"
import { yearBadge, type ModelMethod, type ScenarioState } from "./workbench"

const props = defineProps<{ scenario: ScenarioState; method: ModelMethod }>()
const { t } = useI18n()

function markUser(i: number) {
  props.scenario.years[i].source = "user"
}
</script>

<template>
  <div class="card p-6" data-testid="forecast-grid">
    <h2 class="card-title mb-3">{{ t("research.divWbForecast") }}</h2>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[720px] text-sm">
        <thead>
          <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
            <th class="py-2 pr-3">{{ t("research.year") }}</th>
            <th class="py-2 pr-3">{{ t("research.divWbSource") }}</th>
            <th class="py-2 pr-3 text-right">{{ t("research.revenue") }}</th>
            <th class="py-2 pr-3 text-right">{{ t("research.netIncome") }}</th>
            <th class="py-2 pr-3 text-right">{{ t("research.eps") }}</th>
            <th class="py-2 pr-3 text-right">{{ t("research.divWbMargin") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(y, i) in scenario.years" :key="y.year" class="border-b border-border">
            <td class="py-2 pr-3 font-medium">{{ y.year }}</td>
            <td class="py-2 pr-3 text-xs text-muted">{{ t(yearBadge(y.source)) }}</td>
            <td class="py-2 pr-3 text-right"><input v-model.number="scenario.years[i].revenue" type="number" class="input w-24 text-right" @input="markUser(i)" /></td>
            <td class="py-2 pr-3 text-right"><input v-model.number="scenario.years[i].netIncome" type="number" class="input w-24 text-right" @input="markUser(i)" /></td>
            <td class="py-2 pr-3 text-right"><input v-model.number="scenario.years[i].eps" type="number" step="0.01" class="input w-24 text-right" @input="markUser(i)" /></td>
            <td class="py-2 pr-3 text-right"><input v-model.number="scenario.years[i].margin" type="number" step="0.1" class="input w-24 text-right" @input="markUser(i)" /></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>