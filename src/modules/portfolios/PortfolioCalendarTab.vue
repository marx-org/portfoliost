<script setup lang="ts">
import { onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { getPortfolioCalendar } from "@/api/portfolios"
import PortfolioCalendar from "@/modules/portfolios/PortfolioCalendar.vue"
import type { components } from "../../../generated/api-types"

const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)

const data = ref<components["schemas"]["CalendarData"] | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    data.value = await getPortfolioCalendar(id)
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("portfolios.loadCalendarError")
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <PortfolioCalendar :data="data" :loading="loading" :error="error" @retry="load" />
</template>