<script setup lang="ts">
import { onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { getConsolidatedCalendar } from "@/api/portfolios"
import type { components } from "../../../generated/api-types"
import PortfolioCalendar from "@/modules/portfolios/PortfolioCalendar.vue"
import InvestmentsTabs from "@/modules/portfolios/InvestmentsTabs.vue"

const { t } = useI18n()
const data = ref<components["schemas"]["CalendarData"] | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    data.value = await getConsolidatedCalendar()
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("portfolios.loadCalendarError")
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <p class="page-eyebrow"><span class="signal-dot" /> {{ t("portfolios.eyebrowPortfolios") }}</p>
        <h1 class="page-title">{{ t("portfolios.consolidatedCalendar") }}</h1>
        <p class="page-description">{{ t("portfolios.consolidatedCalendarDescription") }}</p>
      </div>
    </div>

    <InvestmentsTabs />

    <PortfolioCalendar :data="data" :loading="loading" :error="error" initial-view="busiest-payouts" @retry="load" />
  </div>
</template>