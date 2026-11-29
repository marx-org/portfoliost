<script setup lang="ts">
/**
 * §294 — What changed compares two review versions. With no earlier version it
 * shows an honest empty panel (never a fabricated update); with two it shows the
 * dated title/author, previous/current fair value and safety, the amount/percent
 * delta, and an explicit unchanged state.
 */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { formatAmount, formatPercent } from "@/utils/format"
import { formatReviewDelta, type ReviewVersion } from "./presentation"

const props = defineProps<{
  previous: ReviewVersion | null
  current: ReviewVersion | null
}>()

const { t } = useI18n()

const delta = computed(() =>
  props.current ? formatReviewDelta(props.previous, props.current) : null,
)
</script>

<template>
  <div class="space-y-6" data-testid="dividend-changes">
    <p v-if="!current" class="card p-6 text-sm text-muted">{{ t("research.notReviewed") }}</p>

    <div v-else-if="!delta" class="card p-6">
      <h2 class="card-title mb-2">{{ t("research.divChangesTitle", { date: current.date }) }}</h2>
      <p class="text-sm text-muted">{{ t("research.divChangesNoPrevious") }}</p>
    </div>

    <div v-else class="card p-6">
      <h2 class="card-title">{{ t("research.divChangesTitle", { date: delta.date }) }}</h2>
      <p class="text-sm text-muted">{{ t("research.divChangesBy", { author: delta.author }) }}</p>

      <p v-if="!delta.changed" class="mt-3 text-sm font-medium text-emerald">
        {{ t("research.divChangesUnchanged") }}
      </p>

      <dl class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <dt class="text-xs uppercase tracking-wide text-muted">{{ t("research.divChangesPrevious") }}</dt>
          <dd class="text-lg font-semibold">{{ formatAmount(delta.previousFairValue, delta.currency) }}</dd>
          <dd class="text-sm text-muted">{{ delta.previousSafety }}</dd>
        </div>
        <div>
          <dt class="text-xs uppercase tracking-wide text-muted">{{ t("research.divChangesCurrent") }}</dt>
          <dd class="text-lg font-semibold">{{ formatAmount(delta.currentFairValue, delta.currency) }}</dd>
          <dd class="text-sm text-muted">{{ delta.currentSafety }}</dd>
        </div>
      </dl>

      <p class="mt-4 text-sm">
        <span class="text-muted">{{ t("research.divChangesDelta") }}:</span>
        <span :class="delta.absoluteDelta < 0 ? 'text-danger' : 'text-emerald'">
          {{ formatAmount(delta.absoluteDelta, delta.currency) }}
          <template v-if="delta.percentDelta != null">({{ formatPercent(delta.percentDelta, 1, true) }})</template>
        </span>
      </p>
    </div>
  </div>
</template>