<script setup lang="ts">
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"

const { t } = useI18n()
const route = useRoute()

const tabs = computed(() => [
  { name: "admin-system",      label: t("admin.tabSystem") },
  { name: "admin-topology",    label: t("admin.tabTopology") },
  { name: "admin-currencies",  label: t("admin.tabCurrencies") },
  { name: "admin-users",       label: t("admin.tabUsers") },
  { name: "admin-jobs",        label: t("admin.tabJobs") },
  { name: "admin-recalc",      label: t("admin.tabRecalc") },
  { name: "admin-market-data", label: t("admin.tabMarketData") },
  { name: "admin-bond-catalogue", label: t("admin.tabBondCatalogue") },
  { name: "admin-listing-overrides", label: t("admin.tabListingOverrides") },
])
</script>

<template>
  <div>
    <header class="sr-only">
      <h1 class="page-title">{{ t("admin.title") }}</h1>
    </header>

    <nav :aria-label="t('admin.tabsLabel')" class="tab-nav mb-6">
      <router-link
        v-for="tab in tabs"
        :key="tab.name"
        :to="{ name: tab.name }"
        class="tab-link"
        :class="route.name === tab.name ? 'tab-link--active' : ''"
      >
        {{ tab.label }}
      </router-link>
    </nav>

    <router-view />
  </div>
</template>
