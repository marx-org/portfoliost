<script setup lang="ts">
/** §294 — Weiss-style quality signal and its component breakdown. */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { formatNumber } from "@/utils/format"
import { renderScoreBreakdown, type QualityScore } from "./valuation"

const props = defineProps<{ score: QualityScore | null }>()
const { t } = useI18n()

const components = computed(() => renderScoreBreakdown(props.score))
</script>

<template>
  <div class="card p-6" data-testid="dividend-quality-score">
    <h2 class="card-title mb-3">{{ t("research.divQualityTitle") }}</h2>
    <template v-if="score">
      <p class="text-2xl font-semibold">{{ formatNumber(score.overall, 1) }}</p>
      <ul class="mt-3 space-y-2">
        <li v-for="c in components" :key="c.label" class="flex items-center justify-between text-sm">
          <span class="text-muted">{{ c.label }}</span>
          <span class="font-medium">{{ formatNumber(c.value, 1) }}</span>
        </li>
      </ul>
      <p v-if="!components.length" class="mt-2 text-sm text-muted">{{ t("research.notAvailable") }}</p>
    </template>
    <p v-else class="text-sm text-muted">{{ t("research.notAvailable") }}</p>
  </div>
</template>