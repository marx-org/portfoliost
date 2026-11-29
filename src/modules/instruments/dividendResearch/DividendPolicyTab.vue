<script setup lang="ts">
/**
 * §294 — Dividend Policy. Renders the annual regular/special DPS chart and the
 * payment details with an honest status per row (paid/predicted/declared/
 * unknown). The old General information dividend history is untouched.
 */
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { getInstrumentDividends } from "@/api/instruments"
import type { components } from "@/api/types"
import { formatAmount } from "@/utils/format"
import CurrencyWarningBadge from "@/components/CurrencyWarningBadge.vue"
import type { CurrencySource } from "@/utils/instrumentCurrency"
import { i18n, type Locale } from "@/i18n"
import DividendHistoryChart from "./DividendHistoryChart.vue"
import { dividendStatus } from "./dividendPolicy"

const { t } = useI18n()
const route = useRoute()
const symbol = String(route.params.symbol).toUpperCase()

const data = ref<components["schemas"]["DividendsData"] | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const now = ref(Date.now())

onMounted(async () => {
  try {
    data.value = await getInstrumentDividends(symbol)
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("research.loadDividendsError")
  } finally {
    loading.value = false
  }
})

const history = computed(() => data.value?.history ?? [])
const currency = computed(() => data.value?.currency ?? history.value[0]?.currency ?? null)
const currencySource = computed<CurrencySource | null>(() => data.value?.currencySource ?? null)

const statusLabel: Record<string, string> = {
  paid: t("research.divStatusPaid"),
  predicted: t("research.divStatusPredicted"),
  declared: t("research.divStatusDeclared"),
  unknown: t("research.divStatusUnknown"),
}

function dateLabel(d: string): string {
  const dt = new Date(`${d}T00:00:00`)
  return dt.toLocaleDateString(i18n.global.locale.value === ("pl" as Locale) ? "pl-PL" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}
</script>

<template>
  <div class="space-y-6" data-testid="dividend-policy">
    <p v-if="error" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-muted">{{ t("research.loadingDividends") }}</p>

    <template v-if="!loading && !error && data">
      <p class="text-sm text-muted">
        {{ t("research.divPolicyProvenance", { currency: currency ?? t("research.currencyUnknown") }) }}
        <CurrencyWarningBadge :source="currencySource" :currency="currency" class="ml-2" />
      </p>

      <DividendHistoryChart :rows="history" :currency="currency" :now="now" />

      <div class="card p-6">
        <h2 class="card-title mb-3">{{ t("research.paymentHistory") }}</h2>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                <th class="py-2 pr-3">{{ t("research.date") }}</th>
                <th class="py-2 pr-3">{{ t("research.paymentDate") }}</th>
                <th class="py-2 pr-3 text-right">{{ t("research.year") }}</th>
                <th class="py-2 pr-3 text-right">{{ t("research.amount") }}</th>
                <th class="py-2 pr-3">{{ t("research.currency") }}</th>
                <th class="py-2 pr-3">{{ t("research.type") }}</th>
                <th class="py-2 pr-3">{{ t("research.divStatus") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in history" :key="r.date" class="border-b border-border">
                <td class="py-2 pr-3 font-medium">{{ dateLabel(r.date) }}</td>
                <td class="py-2 pr-3">{{ r.paymentDate ? dateLabel(r.paymentDate) : "—" }}</td>
                <td class="py-2 pr-3 text-right">{{ r.year }}</td>
                <td class="py-2 pr-3 text-right font-semibold text-emerald">{{ formatAmount(r.amount, r.currency) }}</td>
                <td class="py-2 pr-3">{{ r.currency }}</td>
                <td class="py-2 pr-3 capitalize">{{ r.type }}</td>
                <td class="py-2 pr-3">{{ statusLabel[dividendStatus(r, now)] }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>