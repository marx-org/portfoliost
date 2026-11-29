import { flushPromises, mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import * as instrumentsApi from "@/api/instruments"
import { i18n } from "@/i18n"
import DividendSnapshotTab from "@/modules/instruments/dividendResearch/DividendSnapshotTab.vue"
import DividendChangesTab from "@/modules/instruments/dividendResearch/DividendChangesTab.vue"
import DividendFinancialsTab from "@/modules/instruments/dividendResearch/DividendFinancialsTab.vue"
import DividendCompanyTab from "@/modules/instruments/dividendResearch/DividendCompanyTab.vue"
import DividendPolicyTab from "@/modules/instruments/dividendResearch/DividendPolicyTab.vue"
import DividendNarrativeTab from "@/modules/instruments/dividendResearch/DividendNarrativeTab.vue"
import DividendAnalysisArchiveTab from "@/modules/instruments/dividendResearch/DividendAnalysisArchiveTab.vue"
import DividendValuationTab from "@/modules/instruments/dividendResearch/DividendValuationTab.vue"
import DividendValuationWorkbench from "@/modules/instruments/dividendResearch/DividendValuationWorkbench.vue"
import DividendValuationScenarioDialog from "@/modules/instruments/dividendResearch/DividendValuationScenarioDialog.vue"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: { symbol: "AAPL" }, name: "research-div-snapshot" }),
  }
})

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return {
    ...actual,
    getInstrumentProfile: vi.fn(),
    getInstrumentDividends: vi.fn(),
    getInstrumentDividendResearch: vi.fn(),
    getDividendResearchAnalysis: vi.fn(),
    calculateDividendValuation: vi.fn(),
  }
})

const quote = { currentPrice: 100, currency: "USD", currencySource: "provider", timestamp: 1 }
const profile = { name: "Apple Inc.", description: "Devices.", weburl: "https://apple.com", keyFacts: { kind: "stock" } }
const dividends = {
  history: [{ date: "2025-05-12", year: 2025, amount: 0.5, currency: "USD", type: "regular", paymentDate: "2025-05-15" }],
  currency: "USD",
  currencySource: "provider",
}
const cardData = {
  symbol: "AAPL",
  synthetic: true,
  sections: [{ key: "snapshot", status: "available" }],
  review: {
    id: "r1",
    date: "2026-01-01",
    author: "Alice",
    methodology: "DCF",
    basis: "TTM",
    sections: { thesis: { en: "Thesis", sourceUrl: "https://example.com" } },
  },
  coverage: { currency: "USD", currencySource: "provider" },
  keyFigures: [{ label: "Revenue growth (5Y)", value: 8, unit: "percent", status: "available" }],
  charts: [{ id: "revenue", title: "Revenue", unit: "money", categories: ["2025"], series: [{ key: "revenue-0", label: "Revenue", unit: "money", data: [1] }] }],
  valuation: { price: 100, analystFairValue: 150, currency: "USD", safetyRating: "Safe", conclusion: "Undervalued", qualityScore: { overall: 80, components: [] } },
  provenance: { asOf: "2026-01-01T00:00:00Z" },
}
void quote

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/en/research/:symbol/dividends/snapshot", name: "research-div-snapshot", component: { template: "<div />" } },
      { path: "/en/research/:symbol/dividends/financial-overview", name: "research-div-financial-overview", component: { template: "<div />" } },
      { path: "/en/research/:symbol/dividends/valuation", name: "research-div-valuation", component: { template: "<div />" } },
      { path: "/en/research/:symbol/dividends/dividend-policy", name: "research-div-dividend-policy", component: { template: "<div />" } },
    ],
  })
  await router.push(path)
  await router.isReady()
  return router
}

describe("Dividend UI acceptance — all eleven panels + dialog render", () => {
  beforeEach(() => {
    i18n.global.locale.value = "en"
    vi.mocked(instrumentsApi.getInstrumentProfile).mockResolvedValue(profile as never)
    vi.mocked(instrumentsApi.getInstrumentDividends).mockResolvedValue(dividends as never)
    vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockResolvedValue(cardData as never)
    vi.mocked(instrumentsApi.getDividendResearchAnalysis).mockResolvedValue({ items: [], nextCursor: null, total: 0 } as never)
  })

  it("Snapshot, What changed, Financials, Company, Policy render", async () => {
    const router = await mountAt("/en/research/AAPL/dividends/snapshot")
    const plugins = { plugins: [router] }
    const snapshot = mount(DividendSnapshotTab, { global: plugins })
    const changes = mount(DividendChangesTab, { props: { previous: null, current: null } })
    const financials = mount(DividendFinancialsTab)
    const company = mount(DividendCompanyTab)
    const policy = mount(DividendPolicyTab)
    await flushPromises()
    expect(snapshot.find('[data-testid="dividend-snapshot"]').exists()).toBe(true)
    expect(changes.text()).toContain("Not reviewed")
    expect(financials.findAll('[data-testid^="fin-chart-"]').length).toBe(1)
    expect(company.find('[data-testid="key-facts-card"]').exists()).toBe(true)
    expect(policy.find('[data-testid="dividend-history-chart"]').exists()).toBe(true)
  })

  it("Narrative, Archive, Valuation, Workbench and dialog render", async () => {
    const narrative = mount(DividendNarrativeTab, { props: { section: "thesis" } })
    const archive = mount(DividendAnalysisArchiveTab)
    await flushPromises()
    expect(narrative.text()).toContain("Thesis")
    expect(archive.text()).toContain("No analysis")
    const router = await mountAt("/en/research/AAPL/dividends/valuation")
    expect(mount(DividendValuationTab, { global: { plugins: [router] } }).find('[data-testid="dividend-valuation"]').exists()).toBe(true)
    expect(mount(DividendValuationWorkbench, { props: { currency: "USD" } }).find('[data-testid="valuation-workbench"]').exists()).toBe(true)
    expect(mount(DividendValuationScenarioDialog, { props: { open: true } }).find('[role="dialog"]').exists()).toBe(true)
  })

  it("partial (gapped) and unavailable states stay honest", async () => {
    const gapped = { ...cardData, keyFigures: [{ label: "Credit rating", value: null, unit: null, status: "unavailable" }], charts: [] }
    vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockResolvedValue(gapped as never)
    const w = mount(DividendFinancialsTab)
    await flushPromises()
    expect(w.text()).toContain("Not available")
    i18n.global.locale.value = "pl"
    const n = mount(DividendNarrativeTab, { props: { section: "thesis" } })
    await flushPromises()
    expect(n.text()).not.toContain("Thesis")
  })
})