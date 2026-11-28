import { flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { i18n } from "@/i18n"
import CurrencyRatesView from "@/modules/admin/CurrencyRatesView.vue"
import MarketDataView from "@/modules/admin/MarketDataView.vue"
import BondCatalogueView from "@/modules/admin/BondCatalogueView.vue"
import ListingOverridesView from "@/modules/admin/ListingOverridesView.vue"
import * as adminApi from "@/api/admin"
import { areaLabel } from "@/modules/admin/topology/graph-definition"
import { dotLabel } from "@/modules/admin/topology/nodes/status"

// Key-parity checks prove a Polish key exists; they prove nothing about the
// copy. These tests render the admin views with locale = "pl" and assert the
// actual Polish strings appear, that the English ones do not, and that the
// labels computed in plain TS (status dots, lane names) follow the locale too.

vi.mock("vue-router", () => ({
  useRoute: () => ({ fullPath: "/pl/admin/market-data" }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/api/client", () => ({
  http: { get: vi.fn().mockResolvedValue({ currencies: [] }) },
}))

vi.mock("@/api/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof adminApi>()
  return {
    ...actual,
    fetchFxRates: vi.fn().mockResolvedValue({
      items: [{ date: "2026-09-01", baseCurrency: "EUR", quoteCurrency: "PLN", rate: 4.32 }],
      pagination: { total: 1, page: 1, per_page: 50, total_pages: 1 },
    }),
    fetchStooqImportLog: vi.fn().mockResolvedValue([
      { dataset: "daily_pl", latestDate: "2026-09-18", importedAt: "2026-09-19", rowsDeleted: 1234 },
    ]),
    fetchSplitCandidates: vi.fn().mockResolvedValue([
      {
        symbol: "AAPL",
        detectedAt: "2026-09-01",
        effectiveDate: "2026-08-31",
        lastStooqClose: "100",
        firstOverflowClose: "50",
        ratio: "2",
        suggestedFactor: "2",
        providerFactor: null,
        status: "pending",
      },
    ]),
    fetchOverflowSummary: vi.fn().mockResolvedValue({ total: 1234, topSymbols: [{ symbol: "PLW", rowCount: 7 }] }),
    fetchBondCatalogue: vi.fn().mockResolvedValue({
      count: 1234,
      rows: [{ symbol: "ROD1033", name: "obligacje 2033", issueDate: "2023-05-01", maturityDate: "2033-05-01", rateRule: "fixed", margin: "0.0125" }],
    }),
    fetchCpiSeries: vi.fn().mockResolvedValue({
      rowCount: 3,
      stale: true,
      status: "stale",
      lastDate: "2026-08-01",
      ageDays: 77,
      rows: [{ date: "2026-08-01", value: "3.5" }],
    }),
    fetchListingOverrides: vi.fn().mockResolvedValue({
      items: [
        {
          listingKey: "NYSE::MFC",
          ticker: "MFC",
          exchange: "NYSE",
          quoteCurrency: "USD",
          assetType: "Stock",
          status: "active",
          rationale: "Quoted in USD on NYSE.",
          provenance: "OpenST",
          precedence: "curated",
          upstreamPresent: true,
          tickerConflict: false,
        },
      ],
    }),
    previewListingOverride: vi.fn().mockResolvedValue({
      ticker: "MFC",
      exchange: "NYSE",
      precedence: "curated",
      upstreamPresent: true,
      upstreamCurrency: "EUR",
      tickerConflict: false,
      existingOverride: null,
    }),
  }
})

function withLocale(locale: "en" | "pl") {
  i18n.global.locale.value = locale
}

describe("Admin views render in Polish", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    withLocale("pl")
  })
  afterEach(() => withLocale("en"))

  it("localises the currency-rates chrome and pagination", async () => {
    const wrapper = mount(CurrencyRatesView)
    await flushPromises()
    const text = wrapper.text()

    expect(text).toContain("Kursy walut")
    expect(text).toContain("Waluta bazowa")
    expect(text).toContain("Strona 1 z 1")
    expect(text).not.toContain("Currency Rates")
    expect(text).not.toContain("Base currency")
    expect(wrapper.get('[data-testid="fx-apply"]').text()).toBe("Zastosuj")
  })

  it("localises market-data headings, actions and the overflow count", async () => {
    const wrapper = mount(MarketDataView)
    await flushPromises()
    const text = wrapper.text()

    expect(text).toContain("Dane rynkowe")
    expect(text).toContain("Kandydaci do splitu")
    expect(text).toContain("Zastosuj")
    expect(text).toContain("Odrzuć")
    expect(text).toContain("Podsumowanie nadmiarowości")
    expect(text).not.toContain("Split Candidates")
    expect(text).not.toContain("Overflow Summary")
  })

  it("localises the bond catalogue and its stale-CPI warning", async () => {
    const wrapper = mount(BondCatalogueView)
    await flushPromises()
    const text = wrapper.text()

    expect(text).toContain("Katalog obligacji")
    expect(text).toContain("Emisje obligacji skarbowych")
    expect(text).toContain("Zapadalność")
    expect(text).toContain("sprzed 77 dni")
    // formatNumber renders the margin with a Polish decimal comma, not 0.0125.
    expect(text).toContain("0,0125")
    expect(text).not.toContain("Bond Catalogue")
    expect(text).not.toContain("days old")
  })

  it("localises listing overrides, including the confirm dialog text", async () => {
    const wrapper = mount(ListingOverridesView)
    await flushPromises()
    const text = wrapper.text()

    expect(text).toContain("Redakcyjne overridy listowań")
    expect(text).toContain("Źródło")
    expect(text).toContain("Wyłącz")
    expect(wrapper.get('[data-testid="listing-overrides-search"]').element.getAttribute("placeholder")).toBe("Ticker lub venue")
    expect(text).not.toContain("Curated Listing Overrides")
  })

  it("keeps the singular/plural branch of the transaction warning correct in both locales", () => {
    withLocale("en")
    const enSingular = i18n.global.t("tables.holdings.cannotRemove", { symbol: "AAPL", count: 1 })
    const enPlural = i18n.global.t("tables.holdings.cannotRemove", { symbol: "AAPL", count: 3 })
    expect(enSingular).toContain("1 transaction")
    expect(enSingular).toContain("Delete the transaction first")
    expect(enPlural).toContain("3 transactions")

    withLocale("pl")
    const plSingular = i18n.global.t("tables.holdings.cannotRemove", { symbol: "AAPL", count: 1 })
    const plPlural = i18n.global.t("tables.holdings.cannotRemove", { symbol: "AAPL", count: 3 })
    expect(plSingular).toContain("1 transakcję")
    expect(plPlural).toContain("3 transakcji")
  })

  it("localises labels computed outside templates", () => {
    expect(areaLabel("internal")).toBe("Wnętrzne")
    expect(areaLabel("data-providers")).toBe("Providerzy")
    expect(dotLabel("healthy")).toBe("Zdrowy")
    expect(dotLabel("down")).toBe("Nie działa")

    withLocale("en")
    expect(areaLabel("internal")).toBe("Internal")
    expect(dotLabel("healthy")).toBe("Healthy")
  })
})
