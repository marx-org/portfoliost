import { flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { i18n } from "@/i18n"
import LoginView from "@/modules/auth/LoginView.vue"
import WatchlistsView from "@/modules/watchlists/WatchlistsView.vue"
import LabelManagerDialog from "@/components/LabelManagerDialog.vue"
import AllocationBreakdown from "@/components/AllocationBreakdown.vue"
import PerformanceSummaryCard from "@/components/PerformanceSummaryCard.vue"

vi.mock("@/runtime-config", () => ({
  getOidcConfig: () => ({ issuerUrl: "", clientId: "" }),
  isPasswordLoginEnabled: () => true,
}))

// #197 — auth, watchlists and the shared components (labels, allocation,
// performance summary) are keyed. Key parity proves a Polish value exists;
// these tests prove the Polish value is what renders, that the English copy is
// gone, and that the withheld-rate and allocation strings come from the
// catalogue rather than a frozen literal.

vi.mock("vue-router", () => ({
  useRoute: () => ({ fullPath: "/pl/investments/watchlists" }),
  useRouter: () => ({ push: vi.fn(), currentRoute: { value: { query: {} } } }),
}))

vi.mock("@/api/watchlists", () => ({
  getWatchlists: vi.fn().mockResolvedValue([
    { id: "w1", name: "Tech", description: "Big tech", items: [{ symbol: "AAPL", name: "Apple" }] },
  ]),
  createWatchlist: vi.fn(),
  deleteWatchlist: vi.fn(),
  addWatchlistItem: vi.fn(),
  removeWatchlistItem: vi.fn(),
}))

vi.mock("@/api/labels", () => ({
  getLabels: vi.fn().mockResolvedValue([{ id: "l1", name: "Dividend", color: "#e11d48" }]),
  createLabel: vi.fn(),
  updateLabel: vi.fn(),
  deleteLabel: vi.fn(),
}))

function withLocale(locale: "en" | "pl") {
  i18n.global.locale.value = locale
}

describe("Shared components render in Polish", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    withLocale("pl")
  })
  afterEach(() => withLocale("en"))

  it("localises the login screen", async () => {
    const wrapper = mount(LoginView)
    const text = wrapper.text()

    expect(text).toContain("Zaloguj się do swojego konta")
    expect(text).toContain("Zaloguj się")
    expect(text).not.toContain("Welcome Back")
    expect(text).not.toContain("Don't have an account?")

    const email = wrapper.get('[data-testid="email"]').element.getAttribute("placeholder")
    expect(email).toBe("Wpisz adres email")
    expect(wrapper.get("label[for='password']").text()).toBe("Hasło *")
  })

  it("localises the watchlist chrome, counts and dialog", async () => {
    const wrapper = mount(WatchlistsView)
    await flushPromises()
    const text = wrapper.text()

    expect(text).toContain("Lista obserwowana")
    expect(text).toContain("Śledź symbole spoza swojego portfela")
    expect(text).toContain("Nowa lista obserwowana")
    expect(text).toContain("1 lista obserwowana")
    expect(text).toContain("1 pozycja")
    expect(wrapper.get('[aria-label="Dodaj symbol"]').element.getAttribute("aria-label")).toBe("Dodaj symbol")
    expect(text).not.toContain("New watchlist")
    expect(text).not.toContain("No items yet")

    const input = wrapper.element.querySelector('[data-testid="watchlist-search"]')
    expect(input?.getAttribute("placeholder")).toBe("Dodaj symbol do Tech...")
  })

  it("localises the label manager dialog", () => {
    // The dialog teleports to document.body, so the wrapper's own text is empty.
    mount(LabelManagerDialog, { props: { open: true } })
    const text = document.body.textContent ?? ""

    expect(text).toContain("Zarządzanie etykietami")
    expect(text).toContain("Nowa etykieta")
    expect(text).toContain("Kolor")
    expect(text).toContain("Dodaj")
    expect(text).not.toContain("Manage Labels")
    expect(text).not.toContain("New label")
    expect(document.body.querySelector('[aria-label="Zarządzanie etykietami"]')).toBeTruthy()
  })

  it("localises the allocation breakdown headings and columns", () => {
    const wrapper = mount(AllocationBreakdown, {
      props: {
        bySector: [{ key: "tech", label: "Technology", value: 100 }],
        byCurrency: [{ key: "USD", label: "USD", value: 50, currency: "USD" }],
      },
    })
    const text = wrapper.text()

    expect(text).toContain("Po sektorach")
    expect(text).toContain("Udziały sektorów")
    expect(text).toContain("Po walutach")
    expect(text).not.toContain("By Sector")
    expect(text).not.toContain("Sector Weights")
  })

  it("localises the performance summary headings and the withheld-rate reason", () => {
    const wrapper = mount(PerformanceSummaryCard, {
      props: {
        performance: {
          totalValue: 1000,
          capitalBasis: 800,
          totalReturn: 200,
          totalReturnPercent: 25,
          realizedGains: 100,
          unrealizedGains: 100,
          income: 0,
          annualizedReturn: null,
          annualizedReturnWithheldReason: "insufficient_history",
          moneyWeightedReturn: null,
          xirr: null,
          xirrWithheldReason: "invalid_data",
        },
        baseCurrency: "USD",
      },
    })
    const text = wrapper.text()

    expect(text).toContain("Podsumowanie wyników")
    expect(text).toContain("Całkowita wartość")
    expect(text).toContain("Stopa zwrotu")
    expect(text).toContain("za mało historii")
    expect(text).toContain("historia zawiera luki")
    expect(text).not.toContain("Performance summary")
    expect(text).not.toContain("not enough history yet")
  })
})
