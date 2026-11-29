<script setup lang="ts">
/**
 * §294 — one review narrative section (Recent Quarter / Investment Thesis /
 * Risks & Bear Case / Conclusion). Review text is dated and versioned; a missing
 * locale or section is an explicit unavailable state, and source links are
 * allowlisted. Conclusion repeats the badges from the same review object.
 */
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import {
  conclusionBadges,
  sectionContent,
  type Locale,
  type NarrativeSection,
  type ReviewDoc,
} from "./narrative"

const props = withDefaults(
  defineProps<{ section?: NarrativeSection; review?: ReviewDoc | null }>(),
  { review: null },
)

const { t, locale } = useI18n()
const route = useRoute()

const SECTION_BY_ROUTE: Record<string, NarrativeSection> = {
  "research-div-recent-quarter": "quarter",
  "research-div-investment-thesis": "thesis",
  "research-div-risks": "risks",
  "research-div-conclusion": "conclusion",
}

const SECTION_TITLE: Record<NarrativeSection, string> = {
  quarter: "research.divTabRecentQuarter",
  thesis: "research.divTabInvestmentThesis",
  risks: "research.divTabRisks",
  conclusion: "research.divTabConclusion",
}

const section = computed<NarrativeSection>(
  () => props.section ?? SECTION_BY_ROUTE[String(route.name)] ?? "quarter",
)
const activeLocale = computed<Locale>(() => (locale.value === "pl" ? "pl" : "en"))
const content = computed(() => sectionContent(props.review, section.value, activeLocale.value))
const badges = computed(() => conclusionBadges(props.review))
const title = computed(() => t(SECTION_TITLE[section.value]))
</script>

<template>
  <div class="space-y-6" data-testid="dividend-narrative">
    <div class="card p-6">
      <h2 class="card-title">{{ title }}</h2>
      <p v-if="review" class="text-sm text-muted">{{ t("research.divNarrativeBy", { author: review.author, date: review.date }) }}</p>

      <template v-if="content.available">
        <p class="mt-3 whitespace-pre-line text-sm">{{ content.text }}</p>
        <a
          v-if="content.sourceUrl"
          :href="content.sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-3 inline-block text-sm text-accent-text underline"
        >
          {{ t("research.divNarrativeSource") }}
        </a>
      </template>
      <p v-else class="mt-3 text-sm text-muted">{{ t("research.divNarrativeUnavailable") }}</p>
    </div>

    <div v-if="section === 'conclusion'" class="card p-6">
      <h2 class="card-title mb-3">{{ t("research.divConclusionBadges") }}</h2>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div class="rounded-lg bg-surface-2 p-4">
          <p class="text-xs text-muted">{{ t("research.divSnapshotSafety") }}</p>
          <p class="text-lg font-semibold">{{ badges.safety }}</p>
        </div>
        <div class="rounded-lg bg-surface-2 p-4">
          <p class="text-xs text-muted">{{ t("research.divSnapshotFairValue") }}</p>
          <p class="text-lg font-semibold">{{ badges.valuation }}</p>
        </div>
      </div>
    </div>
  </div>
</template>