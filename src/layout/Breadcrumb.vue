<script setup lang="ts">
import { computed } from "vue"
import { useRoute } from "vue-router"
import type { RouteLocationRaw } from "vue-router"
import { useI18n } from "vue-i18n"

const route = useRoute()
const { t } = useI18n()

/**
 * Route name → page-title i18n key. The section comes from the first path
 * segment; the page is this map. A route missing here shows the section only.
 */
const PAGE_KEYS: Record<string, string> = {
  investments: "breadcrumb.page.investments",
  "virtual-portfolios": "breadcrumb.page.virtualPortfolios",
  "accounts-balance": "breadcrumb.page.accountsBalance",
  "consolidated-holdings": "breadcrumb.page.consolidatedHoldings",
  "investments-calendar": "breadcrumb.page.calendar",
  "investments-performance": "breadcrumb.page.performance",
  transactions: "breadcrumb.page.transactions",
  "transactions-cash": "breadcrumb.page.cashTransactions",
  watchlist: "breadcrumb.page.watchlist",

  "charting-performance": "breadcrumb.page.performance",
  "charting-income": "breadcrumb.page.income",
  "charting-allocation": "breadcrumb.page.allocation",
  "charting-cash": "breadcrumb.page.cash",
  "charting-stock-categories": "breadcrumb.page.stockCategories",
  "charting-research": "breadcrumb.page.research",

  "settings-profile": "breadcrumb.page.profile",
  "settings-shared-portfolios": "breadcrumb.page.sharedPortfolios",
  "settings-broker-connections": "breadcrumb.page.brokerConnections",

  "portfolio-holdings": "breadcrumb.page.holdings",
  "portfolio-cash": "breadcrumb.page.cash",
  "portfolio-transactions": "breadcrumb.page.transactions",
  "portfolio-performance": "breadcrumb.page.performance",
  "portfolio-allocation": "breadcrumb.page.allocation",
  "portfolio-risk-analysis": "breadcrumb.page.riskAnalysis",
  "portfolio-dividends": "breadcrumb.page.dividends",
  "portfolio-calendar": "breadcrumb.page.calendar",
  "portfolio-news": "breadcrumb.page.news",
  "portfolio-compare": "breadcrumb.page.compare",

  "research-overview": "breadcrumb.page.overview",
  "research-news": "breadcrumb.page.news",
  "research-fundamentals": "breadcrumb.page.fundamentals",
  "research-ir": "breadcrumb.page.investorRelations",
  "research-ir-transcript": "breadcrumb.page.transcript",
  "research-ownership": "breadcrumb.page.ownership",
  "research-projections": "breadcrumb.page.projections",
  "research-compare": "breadcrumb.page.compare",
  "research-calendar": "breadcrumb.page.calendar",
  "research-dividends": "breadcrumb.page.dividends",
  "research-div-snapshot": "breadcrumb.page.snapshot",
  "research-div-what-changed": "breadcrumb.page.whatChanged",
  "research-div-financial-overview": "breadcrumb.page.financialOverview",
  "research-div-company-profile": "breadcrumb.page.companyProfile",
  "research-div-dividend-policy": "breadcrumb.page.dividendPolicy",
  "research-div-recent-quarter": "breadcrumb.page.recentQuarter",
  "research-div-investment-thesis": "breadcrumb.page.investmentThesis",
  "research-div-risks": "breadcrumb.page.risks",
  "research-div-valuation": "breadcrumb.page.valuation",
  "research-div-conclusion": "breadcrumb.page.conclusion",
  "research-div-all-analysis": "breadcrumb.page.allAnalysis",

  "admin-system": "breadcrumb.page.systemInfo",
  "admin-currencies": "breadcrumb.page.currencyRates",
  "admin-users": "breadcrumb.page.users",
  "admin-jobs": "breadcrumb.page.jobs",
  "admin-market-data": "breadcrumb.page.marketData",
  "admin-bond-catalogue": "breadcrumb.page.bondCatalogue",
  "admin-topology": "breadcrumb.page.topology",
  "admin-listing-overrides": "breadcrumb.page.listingOverrides",
}

const SECTION_KEYS: Record<string, string> = {
  investments: "breadcrumb.section.investments",
  charting: "breadcrumb.section.charting",
  settings: "breadcrumb.section.settings",
  portfolios: "breadcrumb.section.portfolios",
  research: "breadcrumb.section.research",
  admin: "breadcrumb.section.admin",
}

/** Section → its landing route, so the breadcrumb section is a real back link. */
const SECTION_ROUTES: Record<string, RouteLocationRaw> = {
  investments: { name: "accounts-balance" },
  charting: "/en/charting",
  settings: "/en/settings",
  portfolios: "/en/investments",
  research: { name: "research-overview", params: { symbol: "AAPL" } },
  admin: "/en/admin",
}

const sectionKey = computed(() => {
  const segment = route.path.split("/")[2] ?? ""
  return SECTION_KEYS[segment] ?? null
})

const sectionRoute = computed(() => {
  const segment = route.path.split("/")[2] ?? ""
  return SECTION_ROUTES[segment] ?? null
})

const pageKey = computed(() => {
  const name = typeof route.name === "string" ? route.name : ""
  return PAGE_KEYS[name] ?? null
})
</script>

<template>
  <p v-if="sectionKey" class="page-eyebrow mb-3">
    <span class="signal-dot" />
    <router-link v-if="sectionRoute" :to="sectionRoute" class="hover:text-accent-text">{{ t(sectionKey) }}</router-link>
    <template v-else>{{ t(sectionKey) }}</template>
    <template v-if="pageKey"> / {{ t(pageKey) }}</template>
  </p>
</template>