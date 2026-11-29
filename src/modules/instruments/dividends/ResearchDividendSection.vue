<script setup lang="ts">
/**
 * §294 — placeholder panel for the new dividend-research tabs.
 *
 * The tabbed stock card is delivered section by section (#224–#233); until a
 * section's real panel lands, its route resolves here and shows an honest
 * "not available yet" state rather than fabricated figures. Each section swaps
 * this component for its own as it is implemented.
 */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"

const { t } = useI18n()
const route = useRoute()

const TITLE_KEYS: Record<string, string> = {
  "research-div-snapshot": "research.divTabSnapshot",
  "research-div-what-changed": "research.divTabWhatChanged",
  "research-div-financial-overview": "research.divTabFinancialOverview",
  "research-div-company-profile": "research.divTabCompanyProfile",
  "research-div-dividend-policy": "research.divTabDividendPolicy",
  "research-div-recent-quarter": "research.divTabRecentQuarter",
  "research-div-investment-thesis": "research.divTabInvestmentThesis",
  "research-div-risks": "research.divTabRisks",
  "research-div-valuation": "research.divTabValuation",
  "research-div-conclusion": "research.divTabConclusion",
  "research-div-all-analysis": "research.divTabAllAnalysis",
}

const title = computed(() => {
  const key = TITLE_KEYS[String(route.name)] ?? "research.divTabSnapshot"
  return t(key)
})
</script>

<template>
  <div class="card p-6" data-testid="dividend-section">
    <h2 class="card-title mb-3">{{ title }}</h2>
    <p class="text-sm text-muted">{{ t("research.divSectionEmpty") }}</p>
  </div>
</template>