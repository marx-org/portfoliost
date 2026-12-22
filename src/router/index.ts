import { createRouter, createWebHistory } from "vue-router"
import type { RouteLocationNormalized, RouteLocationRaw } from "vue-router"
import { useAuthStore } from "@/stores/auth"
import { useAnonymizeStore } from "@/stores/anonymize"

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      // §84 — the account-level summary (`Konto`) is the landing page. The
      // redirect is a path, not a name, so it cannot drift from the route below.
      path: "/",
      redirect: "/en/investments/accounts-balance",
    },
    {
      path: "/login",
      name: "login",
      component: () => import("@/modules/auth/LoginView.vue"),
      meta: { public: true },
    },
    {
      path: "/auth/callback",
      name: "auth-callback",
      component: () => import("@/modules/auth/AuthCallback.vue"),
      meta: { public: true },
    },
    {
      // §77.4 — the OIDC client's `logoutCallbackUrls` advertises this path, so
      // Pocket-ID redirects here after end-session. It has to be a real route:
      // before this existed, completing a logout bounced the browser straight
      // back into the dashboard.
      path: "/logout",
      name: "logout",
      component: () => import("@/modules/auth/LogoutView.vue"),
      meta: { public: true },
    },
    {
      path: "/public/portfolio/:shareId",
      name: "public-share",
      component: () => import("@/modules/settings/PublicPortfolioView.vue"),
      meta: { public: true },
    },
    {
      path: "/en",
      component: () => import("@/layout/AppLayout.vue"),
      meta: { requiresAuth: true },
      children: [
        // #272 — `maskMoney` marks the route records whose rendered money obeys
        // the anonymize toggle (portfolios + charting). The store reads it off
        // router.currentRoute; a parent record covers its children through
        // `matched`. Research, admin, settings and the public share page are
        // deliberately NOT marked: market/system data, nothing to hide. The
        // watchlist tab stays unmarked too — it shows market prices, not
        // holdings, even though it sits in the investments strip.
        {
          path: "investments",
          name: "investments",
          component: () => import("@/modules/portfolios/InvestmentsView.vue"),
          meta: { maskMoney: true },
        },
        {
          path: "investments/virtual-portfolios",
          name: "virtual-portfolios",
          component: () => import("@/modules/portfolios/InvestmentsView.vue"),
          meta: { maskMoney: true },
        },
        {
          // §84 — new tab, first in the strip, and the `/` landing page.
          // `/en/investments` stays a working route, so no deep link breaks.
          path: "investments/accounts-balance",
          name: "accounts-balance",
          component: () => import("@/modules/portfolios/AccountsBalanceView.vue"),
          meta: { maskMoney: true },
        },
        {
          path: "investments/holdings",
          name: "consolidated-holdings",
          component: () => import("@/modules/portfolios/ConsolidatedHoldingsView.vue"),
          meta: { maskMoney: true },
        },
        {
          // §213 — the consolidated (all-portfolios) calendar. Aggregates every
          // portfolio's events into one month grid; no `:id` because it spans all.
          path: "investments/calendar",
          name: "investments-calendar",
          component: () => import("@/modules/portfolios/ConsolidatedCalendarView.vue"),
          meta: { maskMoney: true },
        },
        {
          // §83.6 — the cumulative (all-portfolios) Performance tab. A tab on the
          // investments strip rather than a `/portfolios/:id` route, because it
          // aggregates over every portfolio and therefore has no `:id`.
          path: "investments/performance",
          name: "investments-performance",
          component: () => import("@/modules/portfolios/TotalPerformanceView.vue"),
          meta: { maskMoney: true },
        },
        {
          path: "investments/transactions",
          name: "transactions",
          component: () => import("@/modules/portfolios/TransactionsView.vue"),
          meta: { maskMoney: true },
        },
        {
          path: "investments/transactions/cash",
          name: "transactions-cash",
          component: () => import("@/modules/portfolios/CashTransactionsView.vue"),
          meta: { maskMoney: true },
        },
        {
          path: "investments/watchlist",
          name: "watchlist",
          component: () => import("@/modules/watchlists/WatchlistsView.vue"),
        },
        {
          path: "charting",
          component: () => import("@/modules/charting/ChartingLayout.vue"),
          meta: { maskMoney: true },
          children: [
            { path: "", redirect: "/en/charting/performance" },
            { path: "performance", name: "charting-performance", component: () => import("@/modules/charting/ChartingPerformanceView.vue") },
            { path: "income", name: "charting-income", component: () => import("@/modules/charting/ChartingIncomeView.vue") },
            { path: "allocation", name: "charting-allocation", component: () => import("@/modules/charting/ChartingAllocationView.vue") },
            { path: "cash", name: "charting-cash", component: () => import("@/modules/charting/ChartingCashView.vue") },
            { path: "stock-categories", name: "charting-stock-categories", component: () => import("@/modules/charting/StockCategoriesView.vue") },
            // Existing research instrument comparison kept available.
            { path: "research", name: "charting-research", component: () => import("@/modules/charting/ChartingView.vue") },
          ],
        },
        {
          path: "settings",
          component: () => import("@/modules/settings/SettingsView.vue"),
          redirect: { name: "settings-profile" },
          children: [
            {
              path: "profile",
              name: "settings-profile",
              component: () => import("@/modules/settings/ProfileView.vue"),
            },
            {
              path: "shared-portfolios",
              name: "settings-shared-portfolios",
              component: () => import("@/modules/settings/SharedPortfoliosView.vue"),
            },
            {
              path: "broker-connections",
              name: "settings-broker-connections",
              component: () => import("@/modules/settings/BrokerConnectionsView.vue"),
            },
          ],
        },
        {
          path: "portfolios/:id",
          name: "portfolio-detail",
          component: () => import("@/modules/portfolios/PortfolioDetailView.vue"),
          meta: { maskMoney: true },
          redirect: (to) => ({ name: "portfolio-holdings", params: to.params }),
          children: [
            {
              path: "holdings",
              name: "portfolio-holdings",
              component: () => import("@/modules/portfolios/PortfolioHoldingsTab.vue"),
            },
            {
              path: "cash",
              name: "portfolio-cash",
              component: () => import("@/modules/portfolios/PortfolioCashTab.vue"),
            },
            {
              path: "transactions",
              name: "portfolio-transactions",
              component: () => import("@/modules/portfolios/PortfolioTransactionsTab.vue"),
            },
            {
              path: "performance",
              name: "portfolio-performance",
              component: () => import("@/modules/portfolios/PortfolioPerformanceTab.vue"),
            },
            {
              path: "analytics",
              redirect: (to) => ({ name: "portfolio-performance", params: { id: to.params.id } }),
            },
            {
              path: "allocation",
              name: "portfolio-allocation",
              component: () => import("@/modules/portfolios/PortfolioAllocationTab.vue"),
            },
            {
              path: "correlation",
              name: "portfolio-correlation",
              component: () => import("@/modules/portfolios/PortfolioCorrelationTab.vue"),
            },
            {
              path: "risk-analysis",
              name: "portfolio-risk-analysis",
              component: () => import("@/modules/portfolios/PortfolioRiskTab.vue"),
            },
            {
              path: "risk",
              redirect: (to) => ({ name: "portfolio-risk-analysis", params: { id: to.params.id } }),
            },
            {
              path: "dividends",
              name: "portfolio-dividends",
              component: () => import("@/modules/portfolios/PortfolioDividendsTab.vue"),
            },
            {
              path: "calendar",
              name: "portfolio-calendar",
              component: () => import("@/modules/portfolios/PortfolioCalendarTab.vue"),
            },
            {
              path: "news",
              name: "portfolio-news",
              component: () => import("@/modules/portfolios/PortfolioNewsTab.vue"),
            },
            {
              path: "compare",
              name: "portfolio-compare",
              component: () => import("@/modules/portfolios/PortfolioCompareTab.vue"),
            },
          ],
        },
        {
          // §294 — Research is a section with two subsections. `general` keeps
          // every existing research tab (including the old dividend-history tab);
          // `dividends` is the new tabbed stock card. The old flat paths
          // (`/overview`, `/dividends`, …) are kept as redirects so bookmarks and
          // deep links resolve to the same content under `general/`.
          path: "research/:symbol",
          component: () => import("@/modules/instruments/ResearchView.vue"),
          redirect: (to) => ({ name: "research-overview", params: to.params, query: to.query }),
          children: [
            // ── General information (unchanged content) ──────────────────────
            {
              path: "general/overview",
              name: "research-overview",
              component: () => import("@/modules/instruments/ResearchOverview.vue"),
            },
            {
              path: "general/news",
              name: "research-news",
              component: () => import("@/modules/instruments/ResearchNews.vue"),
            },
            {
              path: "general/fundamentals",
              name: "research-fundamentals",
              component: () => import("@/modules/instruments/ResearchFundamentals.vue"),
            },
            {
              path: "general/investor-relations",
              name: "research-ir",
              component: () => import("@/modules/instruments/ResearchInvestorRelations.vue"),
            },
            {
              path: "general/investor-relations/:eventId",
              name: "research-ir-transcript",
              component: () => import("@/modules/instruments/ResearchInvestorRelationsTranscript.vue"),
            },
            {
              path: "general/ownership",
              name: "research-ownership",
              component: () => import("@/modules/instruments/ResearchOwnership.vue"),
            },
            {
              path: "general/projections",
              name: "research-projections",
              component: () => import("@/modules/instruments/ResearchProjections.vue"),
            },
            {
              path: "general/compare",
              name: "research-compare",
              component: () => import("@/modules/instruments/ResearchCompare.vue"),
            },
            {
              path: "general/calendar",
              name: "research-calendar",
              component: () => import("@/modules/instruments/ResearchCalendar.vue"),
            },
            {
              path: "general/dividends",
              name: "research-dividends",
              component: () => import("@/modules/instruments/ResearchDividends.vue"),
            },

            // ── Legacy flat paths → general subsection ───────────────────────
            { path: "overview", redirect: (to) => ({ name: "research-overview", params: to.params, query: to.query }) },
            { path: "news", redirect: (to) => ({ name: "research-news", params: to.params, query: to.query }) },
            { path: "fundamentals", redirect: (to) => ({ name: "research-fundamentals", params: to.params, query: to.query }) },
            { path: "investor-relations", redirect: (to) => ({ name: "research-ir", params: to.params, query: to.query }) },
            { path: "investor-relations/:eventId", redirect: (to) => ({ name: "research-ir-transcript", params: to.params, query: to.query }) },
            { path: "ownership", redirect: (to) => ({ name: "research-ownership", params: to.params, query: to.query }) },
            { path: "projections", redirect: (to) => ({ name: "research-projections", params: to.params, query: to.query }) },
            { path: "compare", redirect: (to) => ({ name: "research-compare", params: to.params, query: to.query }) },
            { path: "calendar", redirect: (to) => ({ name: "research-calendar", params: to.params, query: to.query }) },

            // ── Dividends (new tabbed stock card) ────────────────────────────
            // Bare old `/dividends` must still lead to the general dividend
            // history, not the new snapshot, so the parent redirects there and
            // the new card lives one level deeper at `/dividends/snapshot`.
            {
              path: "dividends",
              redirect: (to) => ({ name: "research-dividends", params: to.params, query: to.query }),
              children: [
                { path: "snapshot", name: "research-div-snapshot", component: () => import("@/modules/instruments/dividendResearch/DividendSnapshotTab.vue") },
                { path: "what-changed", name: "research-div-what-changed", component: () => import("@/modules/instruments/dividendResearch/DividendChangesTab.vue") },
                { path: "financial-overview", name: "research-div-financial-overview", component: () => import("@/modules/instruments/dividendResearch/DividendFinancialsTab.vue") },
                { path: "company-profile", name: "research-div-company-profile", component: () => import("@/modules/instruments/dividendResearch/DividendCompanyTab.vue") },
                { path: "dividend-policy", name: "research-div-dividend-policy", component: () => import("@/modules/instruments/dividendResearch/DividendPolicyTab.vue") },
                { path: "recent-quarter", name: "research-div-recent-quarter", component: () => import("@/modules/instruments/dividendResearch/DividendNarrativeTab.vue") },
                { path: "investment-thesis", name: "research-div-investment-thesis", component: () => import("@/modules/instruments/dividendResearch/DividendNarrativeTab.vue") },
                { path: "risks", name: "research-div-risks", component: () => import("@/modules/instruments/dividendResearch/DividendNarrativeTab.vue") },
                { path: "valuation", name: "research-div-valuation", component: () => import("@/modules/instruments/dividendResearch/DividendValuationTab.vue") },
                { path: "conclusion", name: "research-div-conclusion", component: () => import("@/modules/instruments/dividendResearch/DividendNarrativeTab.vue") },
                { path: "all-analysis", name: "research-div-all-analysis", component: () => import("@/modules/instruments/dividendResearch/DividendAnalysisArchiveTab.vue") },
              ],
            },
          ],
        },
        {
          path: "admin",
          component: () => import("@/modules/admin/AdminLayout.vue"),
          redirect: { name: "admin-system" },
          meta: { admin: true },
          children: [
            {
              path: "system",
              name: "admin-system",
              component: () => import("@/modules/admin/SystemInfoView.vue"),
              meta: { admin: true },
            },
            {
              path: "currencies",
              name: "admin-currencies",
              component: () => import("@/modules/admin/CurrencyRatesView.vue"),
              meta: { admin: true },
            },
            {
              path: "users",
              name: "admin-users",
              component: () => import("@/modules/admin/UsersView.vue"),
              meta: { admin: true },
            },
            {
              path: "jobs",
              name: "admin-jobs",
              component: () => import("@/modules/admin/JobsView.vue"),
              meta: { admin: true },
            },
            {
              path: "recalc",
              name: "admin-recalc",
              component: () => import("@/modules/admin/RecalcView.vue"),
              meta: { admin: true },
            },
            {
              path: "market-data",
              name: "admin-market-data",
              component: () => import("@/modules/admin/MarketDataView.vue"),
              meta: { admin: true },
            },
            {
              path: "bond-catalogue",
              name: "admin-bond-catalogue",
              component: () => import("@/modules/admin/BondCatalogueView.vue"),
              meta: { admin: true },
            },
            {
              path: "topology",
              name: "admin-topology",
              component: () => import("@/modules/admin/TopologyView.vue"),
              meta: { admin: true },
            },
            {
              path: "listing-overrides",
              name: "admin-listing-overrides",
              component: () => import("@/modules/admin/ListingOverridesView.vue"),
              meta: { admin: true },
            },
          ],
        },
      ],
    },
    {
      path: "/:pathMatch(.*)*",
      redirect: "/en/investments/accounts-balance",
    },
  ],
})

export type AuthGuardResult = true | RouteLocationRaw

/**
 * Exported as a plain function so it can be unit-tested against a fabricated
 * target, instead of driving a real router through every lazy route to reach
 * one decision.
 */
export const authGuard = async (to: RouteLocationNormalized): Promise<AuthGuardResult> => {
  const auth = useAuthStore()
  if (to.meta.admin) {
    // §36 — `isAdmin` is three-state, and "groups not known yet" is exactly the
    // state the guard runs in on a hard load: `user` is null until the async
    // /auth/me resolves. Await it instead of reading unknown as "not an admin",
    // which bounced every /en/admin/* deep link, refresh and bookmark to
    // /en/investments with no error and no way back.
    const hydrated = await auth.hydrateUser()
    if (!hydrated && auth.isAuthenticated) {
      // Authenticated, but the groups are unknowable (backend unreachable). The
      // dashboard is the wrong place to land — it drops the requested path — so
      // route through login, which carries it in ?redirect.
      return { name: "login", query: { redirect: to.fullPath } }
    }
  }
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: "login", query: { redirect: to.fullPath } }
  }
  if (to.meta.admin && !auth.isAdmin) {
    return { name: "accounts-balance" }
  }
  if (to.name === "login" && auth.isAuthenticated) {
    return { name: "accounts-balance" }
  }
  return true
}

router.beforeEach(authGuard)

// #272 — the anonymize scope. On every committed navigation, push whether the
// route we just landed on is one where the toggle masks money (route meta
// `maskMoney`). `afterEach` fires synchronously after `currentRoute` is
// committed and before Vue flushes the re-render, so the scope always matches
// the route that renders and masked amounts never flash unmasked. The store is
// mutated rather than the store reading the router: that keeps `@/router` (and
// its `createRouter` call) out of the `format.ts → store` import graph, which
// every component test loads.
router.afterEach((to) => {
  useAnonymizeStore().setInScope(
    to.matched.some((record) => record.meta.maskMoney === true),
  )
})

export default router
