<script setup lang="ts">
/**
 * §294 — Dividend Snapshot. Presentational: it renders the tiles built from the
 * loaded view model and links to the evidence tabs. Review/safety/fair-value
 * signals are null in the UI phase, so those tiles read "Not available" /
 * "Not reviewed" instead of invented numbers.
 */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import CurrencyWarningBadge from "@/components/CurrencyWarningBadge.vue"
import { formatAmount, formatPercent } from "@/utils/format"
import { buildSnapshotTiles, reviewStaleness, targetEvidenceTab } from "./presentation"
import { useDividendResearch } from "./useDividendResearch"

const props = withDefaults(defineProps<{ now?: number }>(), { now: () => Date.now() })

const { t } = useI18n()
const route = useRoute()
const symbol = computed(() => String(route.params.symbol).toUpperCase())
const { loading, error, model } = useDividendResearch(() => symbol.value)

const snapshot = computed(() => model())
const staleness = computed(() => reviewStaleness(snapshot.value.review, props.now))

const tiles = computed(() =>
  buildSnapshotTiles(snapshot.value, {
    t,
    money: (v, c) => formatAmount(v, c),
    percent: (v) => formatPercent(v, 1, true),
    now: props.now,
  }),
)

const evidence = computed(() => [
  { key: "safety" as const, label: t("research.divSnapshotSafety") },
  { key: "valuation" as const, label: t("research.divSnapshotFairValue") },
  { key: "yield" as const, label: t("research.divSnapshotYield") },
])
</script>

<template>
  <div class="space-y-6" data-testid="dividend-snapshot">
    <p v-if="error" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-muted">{{ t("research.loadingResearch") }}</p>

    <template v-if="!loading">
      <p
        v-if="staleness.stale"
        class="rounded-lg bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300"
      >
        {{ t("research.divReviewStale", { days: staleness.ageDays }) }}
      </p>

      <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="tile in tiles" :key="tile.key" class="card p-6">
          <p class="text-sm text-muted">
            {{ tile.label }}
            <CurrencyWarningBadge
              v-if="tile.key === 'price'"
              :source="snapshot.currencySource"
              :currency="snapshot.currency"
              class="ml-2"
            />
          </p>
          <p class="text-2xl font-semibold" :class="tile.unavailable ? 'text-muted' : ''">{{ tile.value }}</p>
          <p v-if="tile.hint" class="mt-1 text-xs text-muted">{{ tile.hint }}</p>
        </div>
      </div>

      <div v-if="snapshot.review" class="card p-6">
        <h2 class="card-title mb-2">{{ t("research.divSnapshotReviewIdentity") }}</h2>
        <p class="text-sm text-muted">
          {{ t("research.divSnapshotReviewBy", { author: snapshot.review.author, date: snapshot.review.date }) }}
        </p>
        <p class="text-sm text-muted">{{ snapshot.review.methodology }}</p>
      </div>

      <div class="card p-6">
        <h2 class="card-title mb-3">{{ t("research.divSnapshotEvidence") }}</h2>
        <div class="flex flex-wrap gap-3">
          <router-link
            v-for="link in evidence"
            :key="link.key"
            :to="{ name: targetEvidenceTab(link.key), params: { symbol } }"
            class="btn-secondary text-sm"
          >
            {{ link.label }}
          </router-link>
        </div>
      </div>
    </template>
  </div>
</template>