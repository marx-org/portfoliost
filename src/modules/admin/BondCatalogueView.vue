<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { researchRoute } from "@/utils/research"
import { formatNumber } from "@/utils/format"
import TickerBadge from "@/components/TickerBadge.vue"
import {
  fetchBondCatalogue,
  fetchCpiSeries,
  type BondCatalogueRow,
  type CpiSummary,
} from "@/api/admin"

const route = useRoute()
const { t } = useI18n()

const bonds = ref<BondCatalogueRow[]>([])
const bondCount = ref(0)
const cpi = ref<CpiSummary | null>(null)
const loading = ref(true)
const bondError = ref<string | null>(null)
const cpiError = ref<string | null>(null)

async function load() {
  loading.value = true
  bondError.value = null
  cpiError.value = null

  const [bondResult, cpiResult] = await Promise.allSettled([
    fetchBondCatalogue(),
    fetchCpiSeries(),
  ])

  if (bondResult.status === "fulfilled") {
    bondCount.value = bondResult.value.count
    bonds.value = bondResult.value.rows
  } else {
    bondError.value = bondResult.reason instanceof Error ? bondResult.reason.message : t("bondCatalogue.bondLoadError")
  }

  if (cpiResult.status === "fulfilled") {
    cpi.value = cpiResult.value
  } else {
    cpi.value = null
    cpiError.value = cpiResult.reason instanceof Error ? cpiResult.reason.message : t("bondCatalogue.cpiLoadError")
  }

  loading.value = false
}

onMounted(() => {
  void load()
})

const cpiStale = computed(() => cpi.value?.status === "stale" || cpi.value?.stale === true)
</script>

<template>
  <div class="space-y-8">
    <header class="page-header">
      <div>
        <p class="page-eyebrow"><span class="signal-dot" /> {{ t("bondCatalogue.eyebrow") }}</p>
        <h1 class="page-title">{{ t("bondCatalogue.title") }}</h1>
      </div>
      <div class="page-actions">
        <button type="button" class="btn-secondary" :disabled="loading" @click="load">
          {{ loading ? t("bondCatalogue.refreshing") : t("bondCatalogue.refresh") }}
        </button>
      </div>
    </header>

    <div v-if="loading" class="text-sm text-muted">{{ t("bondCatalogue.loading") }}</div>
    <template v-else>
      <!-- Savings-bond series (openst.bond_series) -->
      <div class="card p-6">
        <h2 class="card-title mb-1">{{ t("bondCatalogue.savingsBondEmissions") }}</h2>
        <div v-if="bondError" class="text-sm text-danger">{{ bondError }}</div>
        <template v-else>
          <p class="mb-4 text-sm text-muted">
            <span class="font-semibold">{{ formatNumber(bondCount, 0) }}</span> {{ t("bondCatalogue.emissionsIn", { count: bondCount }) }}
            <code class="font-mono text-xs">openst.bond_series</code>
          </p>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs text-muted">
                  <th class="pb-2 pr-4">{{ t("bondCatalogue.colSymbol") }}</th>
                  <th class="pb-2 pr-4">{{ t("bondCatalogue.colName") }}</th>
                  <th class="pb-2 pr-4">{{ t("bondCatalogue.colIssue") }}</th>
                  <th class="pb-2 pr-4">{{ t("bondCatalogue.colMaturity") }}</th>
                  <th class="pb-2 pr-4">{{ t("bondCatalogue.colRateRule") }}</th>
                  <th class="pb-2">{{ t("bondCatalogue.colMargin") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="b in bonds" :key="b.symbol" class="border-b border-border">
                  <!-- §85.6 — the case the request names explicitly: "bond". These
                       are ROD1033 / NNEP25-style series, not equity tickers, and the
                       bond-profile fallback in portfoliost-instruments is what makes
                       the target resolve. The logos endpoint answers 200 with a
                       generated SVG plate (first three chars in a circle) for a
                       series with no logo of its own, so the badge degrades
                       gracefully and needs no special-casing.
                       The cell keeps its mono/semibold styling and the separate
                       Name column is untouched. This comment deliberately avoids
                       spelling the logo route, so the logos-reference check in
                       docs/COMPONENTS.md keeps returning exactly TickerBadge.vue
                       and RecentSearchesBar.vue. -->
                  <td class="py-2 pr-4 font-mono font-semibold">
                    <router-link :to="researchRoute(b.symbol, route.fullPath)" class="inline-block">
                      <TickerBadge size="sm" :symbol="b.symbol" />
                    </router-link>
                  </td>
                  <td class="py-2 pr-4">{{ b.name }}</td>
                  <td class="py-2 pr-4">{{ b.issueDate ?? "—" }}</td>
                  <td class="py-2 pr-4">{{ b.maturityDate ?? "—" }}</td>
                  <td class="py-2 pr-4">{{ b.rateRule ?? "—" }}</td>
                  <td class="py-2">{{ b.margin != null && b.margin !== "" ? formatNumber(Number(b.margin), 4) : "—" }}</td>
                </tr>
                <tr v-if="bonds.length === 0">
                  <td colspan="6" class="py-4 text-center text-muted">
                    {{ t("bondCatalogue.noBondSeries") }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>

      <!-- 12m CPI (openst.cpi_12m) -->
      <div class="card p-6">
        <h2 class="card-title mb-1">{{ t("bondCatalogue.cpiTitle") }}</h2>
        <p class="mb-4 text-sm text-muted">
          {{ t("bondCatalogue.latestReadings", { count: cpi ? cpi.rowCount : 0 }) }}
          <code class="font-mono text-xs">openst.cpi_12m</code>
          <template v-if="cpi?.lastDate">
            ({{ t("bondCatalogue.latestReading", { date: cpi.lastDate, count: cpi.ageDays ?? 0 }) }})
          </template>
        </p>
        <div v-if="cpiError" class="mb-4 text-sm text-danger">{{ cpiError }}</div>
        <div
          v-if="cpiStale"
          class="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300"
        >
          {{ t("bondCatalogue.cpiStale", { count: cpi?.ageDays ?? 0 }) }}
        </div>
        <template v-if="cpi && !cpiError">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs text-muted">
                  <th class="pb-2 pr-4">{{ t("bondCatalogue.colDate") }}</th>
                  <th class="pb-2">{{ t("bondCatalogue.colCpi") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in cpi.rows" :key="row.date" class="border-b border-border">
                  <td class="py-1 pr-4 font-mono">{{ row.date }}</td>
                  <td class="py-1">{{ formatNumber(Number(row.value), 4) }}</td>
                </tr>
                <tr v-if="cpi.rows.length === 0">
                  <td colspan="2" class="py-4 text-center text-muted">
                    {{ t("bondCatalogue.noCpiData") }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
        <p v-else-if="!cpiError" class="text-sm text-muted">{{ t("bondCatalogue.unavailable") }}</p>
      </div>
    </template>
  </div>
</template>
