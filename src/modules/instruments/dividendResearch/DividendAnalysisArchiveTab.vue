<script setup lang="ts">
/**
 * §294 — All our analysis, backed by the cursor-paginated analysis endpoint.
 * Kind filters and show-more run over the loaded page; source links are
 * allowlisted and an empty archive is an honest empty state.
 */
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { filterAnalysisItems, pageAnalysisItems, sanitizeSourceUrl, type AnalysisFilter, type AnalysisItem } from "./narrative"
import { useDividendResearch } from "./useDividendResearch"

const { t } = useI18n()
const route = useRoute()
const symbol = computed(() => String(route.params.symbol).toUpperCase())
const { analysis, analysisLoading, analysisError, loadAnalysis } = useDividendResearch(() => symbol.value)

const filter = ref<AnalysisFilter>("all")
const page = ref(1)
const size = 5

onMounted(() => void loadAnalysis({ limit: 100 }))

const FILTERS: { value: AnalysisFilter; label: string }[] = [
  { value: "all", label: "research.divArchiveAll" },
  { value: "update", label: "research.divArchiveUpdates" },
  { value: "deep-dive", label: "research.divArchiveDeepDives" },
  { value: "mention", label: "research.divArchiveMentions" },
  { value: "note", label: "research.divArchiveNotes" },
]

const items = computed<AnalysisItem[]>(() => (analysis.value?.items ?? []) as AnalysisItem[])
const filtered = computed(() => filterAnalysisItems(items.value, filter.value))
const shown = computed(() => pageAnalysisItems(filtered.value, page.value, size))
const hasMore = computed(() => shown.value.length < filtered.value.length)

function setFilter(value: AnalysisFilter) {
  filter.value = value
  page.value = 1
}
function sourceOf(item: AnalysisItem): string | null {
  return sanitizeSourceUrl(item.sourceUrl)
}
</script>

<template>
  <div class="space-y-6" data-testid="dividend-archive">
    <p v-if="analysisError" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-danger">{{ analysisError }}</p>
    <p v-if="analysisLoading" class="text-sm text-muted">{{ t("research.loadingResearch") }}</p>

    <div class="flex flex-wrap gap-2">
      <button
        v-for="f in FILTERS"
        :key="f.value"
        type="button"
        class="text-xs"
        :class="filter === f.value ? 'btn-primary' : 'btn-secondary'"
        :aria-pressed="filter === f.value"
        @click="setFilter(f.value)"
      >
        {{ t(f.label) }}
      </button>
    </div>

    <p v-if="!filtered.length && !analysisLoading" class="card p-6 text-sm text-muted">{{ t("research.divArchiveEmpty") }}</p>

    <ul v-else class="space-y-3">
      <li v-for="item in shown" :key="item.id" class="card p-4">
        <div class="flex items-baseline justify-between gap-3">
          <span class="text-sm font-medium">{{ item.title }}</span>
          <span class="shrink-0 text-xs text-muted">{{ item.date }}</span>
        </div>
        <p class="mt-1 text-xs text-muted">
          {{ t(`research.divArchiveKind_${item.kind}`) }}
          <template v-if="item.reviewVersion"> · {{ t("research.divArchiveVersion", { version: item.reviewVersion }) }}</template>
        </p>
        <a
          v-if="sourceOf(item)"
          :href="sourceOf(item)!"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-1 inline-block text-xs text-accent-text underline"
        >
          {{ t("research.divNarrativeSource") }}
        </a>
      </li>
    </ul>

    <button v-if="hasMore" type="button" class="btn-secondary text-sm" @click="page++">
      {{ t("research.divArchiveShowMore") }}
    </button>
  </div>
</template>