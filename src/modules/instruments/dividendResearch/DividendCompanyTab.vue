<script setup lang="ts">
/**
 * §294 — Company Profile. Reuses the shared Key Facts card for the facts that
 * already match, plus the issuer description and website. No standalone
 * currency list and no change to the General information ResearchDividends.
 */
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { getInstrumentProfile } from "@/api/instruments"
import type { InstrumentsProfile } from "@/api/types"
import KeyFactsCard from "@/modules/instruments/KeyFactsCard.vue"

const { t } = useI18n()
const route = useRoute()
const symbol = String(route.params.symbol).toUpperCase()

const profile = ref<InstrumentsProfile | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)

onMounted(async () => {
  try {
    profile.value = await getInstrumentProfile(symbol)
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("research.loadResearchError")
  } finally {
    loading.value = false
  }
})

const description = computed(() => profile.value?.description ?? null)
const weburl = computed(() => profile.value?.weburl ?? null)
</script>

<template>
  <div class="space-y-6" data-testid="dividend-company">
    <p v-if="error" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-muted">{{ t("research.loadingResearch") }}</p>

    <template v-if="!loading && !error && profile">
      <KeyFactsCard :profile="profile" />

      <div v-if="description" class="card p-6">
        <h2 class="card-title mb-3">{{ t("research.aboutName", { name: profile.name ?? symbol }) }}</h2>
        <p class="whitespace-pre-line text-sm text-muted">{{ description }}</p>
      </div>

      <div v-if="weburl" class="card p-6">
        <a :href="weburl" target="_blank" rel="noopener noreferrer" class="btn-secondary text-sm">
          {{ t("research.divCompanyWebsite") }}
        </a>
      </div>
    </template>

    <p v-if="!loading && !error && !profile" class="text-sm text-muted">{{ t("research.notAvailable") }}</p>
  </div>
</template>