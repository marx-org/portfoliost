import { flushPromises, mount, type VueWrapper } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { beforeEach, describe, expect, it, vi } from "vitest"
import AddPositionDialog from "@/modules/portfolios/AddPositionDialog.vue"
import EditPositionDialog from "@/modules/portfolios/EditPositionDialog.vue"
import { useCurrenciesStore } from "@/stores/currencies"
import { usePortfolioStore } from "@/stores/portfolios"
import * as portfoliosApi from "@/api/portfolios"
import { normalizeCurrency } from "@/utils/format"
import { isRawValidatorMessage } from "@/utils/validationMessage"

// §263 — when the instrument record declares no currency, the add-position and
// edit-position dialogs used to POST `currency: ""` and show the server's zod
// sentence ("Too small: expected string to have exactly 3 characters") as the
// only feedback, while the label read `Price per share ()`. §66.2 forbids
// guessing a currency, so the fix is the picker the dialog never had plus a
// gate on submit. These tests pin both halves, and the payload: an empty code
// must never leave the client, not even as a fee currency.

const { push, registry } = vi.hoisted(() => ({
  push: vi.fn(),
  registry: [
    { code: "EUR", name: "Euro", symbol: "€", minorUnits: 2, popular: true },
    { code: "USD", name: "US Dollar", symbol: "$", minorUnits: 2, popular: true },
    { code: "PLN", name: "Polish Zloty", symbol: "zł", minorUnits: 2, popular: true },
  ],
}))

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { id: "p1" }, fullPath: "/en/portfolios/p1/holdings" }),
  useRouter: () => ({ push: (...args: unknown[]) => push(...args) }),
}))

vi.mock("@/api/portfolios", async (importOriginal) => {
  const actual = await importOriginal<typeof portfoliosApi>()
  return {
    ...actual,
    createPortfolioPosition: vi.fn(),
    createPortfolioTransaction: vi.fn(),
    updatePortfolioPosition: vi.fn(),
    removePortfolioPosition: vi.fn(),
    getPortfolioTransactions: vi.fn().mockResolvedValue({ items: [] }),
  }
})

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    searchInstruments: vi.fn().mockResolvedValue({ count: 0, results: [] }),
    getInstrumentDetail: vi.fn().mockResolvedValue({ currency: "USD" }),
    getQuote: vi.fn().mockResolvedValue({ symbol: "AMD", currentPrice: 120 }),
    getHistoricalClose: vi.fn().mockResolvedValue(120),
  }
})

vi.mock("@/api/fx", () => ({
  getLatestRate: vi.fn().mockResolvedValue({ rate: 1, asOf: "2026-12-01" }),
}))

// The registry is seeded into the store by makeEnv; the real GET is mocked so a
// stray `load()` in a test cannot reach a network in the unit environment.
vi.mock("@/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/client")>()
  return { ...actual, http: { ...actual.http, get: vi.fn().mockResolvedValue({ currencies: registry }) } }
})

const mocked = vi.mocked(portfoliosApi)
const detail = vi.mocked(await import("@/api/instruments")).getInstrumentDetail

function makeEnv(baseCurrency = "USD") {
  const pinia = createPinia()
  setActivePinia(pinia)
  const currencies = useCurrenciesStore()
  currencies.currencies = registry
  currencies.loaded = true
  const portfolios = usePortfolioStore()
  portfolios.portfolios = [{ id: "p1", baseCurrency }] as never
  return pinia
}

/** Open the stock step of AddPositionDialog for `symbol`, exactly as the search flow does. */
async function openStockStep(symbol = "AMD", baseCurrency = "USD") {
  const pinia = makeEnv(baseCurrency)
  const wrapper = mount(AddPositionDialog, {
    props: { open: false, portfolioId: "p1" },
    global: { plugins: [pinia] },
    attachTo: document.body,
  })
  await wrapper.setProps({ open: true })
  await flushPromises()
  await wrapper.find('[data-testid="add-position-instrument"]').trigger("click")
  ;(wrapper.findComponent({ name: "InstrumentSearchModal" }).vm as unknown as {
    $emit: (e: string, ...a: unknown[]) => void
  }).$emit("add", symbol, "Test Co")
  await flushPromises()
  const vm = wrapper.vm as unknown as { pendingMarketPrice: Promise<void> | null }
  if (vm.pendingMarketPrice) await vm.pendingMarketPrice
  await flushPromises()
  return wrapper
}

function picker(wrapper: VueWrapper, testid: string) {
  return wrapper.find(`[data-testid="${testid}"]`)
}

const basePosition = {
  id: "pos-1",
  portfolioId: "p1",
  symbol: "AMD",
  companyName: "Advanced Micro Devices Inc",
  assetType: "STOCK",
  instrumentCurrency: null,
  quantity: 10,
  averageCostBasis: 100,
  currentPrice: 120,
  isOpen: true,
}

const POSITION_WITHOUT_CURRENCY = basePosition as never

async function openEditDialog(pinia = makeEnv("USD"), position: never = POSITION_WITHOUT_CURRENCY) {
  const wrapper = mount(EditPositionDialog, {
    props: { open: false, portfolioId: "p1", position },
    global: { plugins: [pinia] },
    attachTo: document.body,
  })
  await wrapper.setProps({ open: true })
  await flushPromises()
  return wrapper
}

describe("§263 — the transaction currency is a field the user can fill", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mocked.createPortfolioPosition.mockResolvedValue({} as never)
    mocked.createPortfolioTransaction.mockResolvedValue({} as never)
    detail.mockResolvedValue({ currency: "USD" } as never)
  })

  it("renders a registry-fed picker prefilled with the instrument's currency", async () => {
    const wrapper = await openStockStep("AMD")
    const sel = picker(wrapper, "add-position-tx-currency")
    expect(sel.exists()).toBe(true)
    expect((sel.element as HTMLSelectElement).value).toBe("USD")
    expect(sel.findAll("option").map((o) => o.element.value)).toEqual(["", "EUR", "USD", "PLN"])
    expect(wrapper.find('label[for="add-position-price"]').text()).toBe("Price per share (USD)")
    wrapper.unmount()
  })

  it("leaves the picker empty and the label unqualified when the record has no currency", async () => {
    detail.mockResolvedValue({ currency: null, currencySource: "unknown" } as never)
    const wrapper = await openStockStep("AMD")

    const sel = picker(wrapper, "add-position-tx-currency")
    expect((sel.element as HTMLSelectElement).value).toBe("")
    // §66.2 — no guessed currency: the label drops the parentheses rather than
    // rendering `Price per share ()`.
    expect(wrapper.find('label[for="add-position-price"]').text()).toBe("Price per share")
    expect(wrapper.text()).toContain("Set the transaction currency to continue.")
    wrapper.unmount()
  })

  it("disables submit and never calls the API while the currency is unset", async () => {
    detail.mockResolvedValue({ currency: null, currencySource: "unknown" } as never)
    const wrapper = await openStockStep("AMD")

    const button = wrapper.find('button[type="submit"]')
    expect(button.element.getAttribute("disabled")).not.toBe(null)

    await wrapper.find('[data-testid="add-position-quantity"]').setValue("10")
    await wrapper.find('[data-testid="add-position-price"]').setValue("120")
    await wrapper.find("form").trigger("submit")
    await flushPromises()

    expect(mocked.createPortfolioPosition).not.toHaveBeenCalled()
    // the plain-language copy, not the validator's string
    expect(wrapper.text()).toContain("Set the transaction currency before saving.")
    wrapper.unmount()
  })

  it("a picked currency reaches the label, the button and the payload", async () => {
    detail.mockResolvedValue({ currency: null, currencySource: "unknown" } as never)
    const wrapper = await openStockStep("AMD")

    await picker(wrapper, "add-position-tx-currency").setValue("PLN")
    await flushPromises()
    expect(wrapper.find('label[for="add-position-price"]').text()).toBe("Price per share (PLN)")
    const button = wrapper.find('button[type="submit"]')
    expect(button.element.getAttribute("disabled")).toBe(null)
    expect(button.text()).toContain("120.00")

    await wrapper.find('[data-testid="add-position-quantity"]').setValue("1")
    await wrapper.find('[data-testid="add-position-price"]').setValue("120")
    await wrapper.find("form").trigger("submit")
    await flushPromises()

    expect(mocked.createPortfolioPosition).toHaveBeenCalledTimes(1)
    const payload = mocked.createPortfolioPosition.mock.calls[0]![1]
    expect(payload.currency).toBe("PLN")
    expect(payload.instrumentCurrency).toBe("PLN")
    // §263 — a fee currency the record never declared is "" — the schema wants a
    // 3-letter code, so an empty one is dropped instead of provoking the 422.
    expect(payload.feeCurrency).toBeUndefined()
    wrapper.unmount()
  })

  it("keeps a real fee currency alongside the picked transaction currency", async () => {
    detail.mockResolvedValue({ currency: null, currencySource: "unknown" } as never)
    const wrapper = await openStockStep("AMD")

    await picker(wrapper, "add-position-tx-currency").setValue("PLN")
    await wrapper.find('[data-testid="add-position-fee-currency"]').setValue("EUR")
    await wrapper.find('[data-testid="add-position-quantity"]').setValue("10")
    await wrapper.find('[data-testid="add-position-price"]').setValue("120")
    await wrapper.find('[data-testid="add-position-fees"]').setValue("5")
    await wrapper.find("form").trigger("submit")
    await flushPromises()

    const payload = mocked.createPortfolioPosition.mock.calls[0]![1]
    expect(payload.currency).toBe("PLN")
    expect(payload.feeCurrency).toBe("EUR")
    wrapper.unmount()
  })

  it("sends the position's own currency for a buy/sell action instead of an empty string", async () => {
    const pinia = makeEnv("USD")
    const wrapper = mount(AddPositionDialog, {
      props: { open: false, portfolioId: "p1", positionAction: { kind: "buy", position: POSITION_WITHOUT_CURRENCY } },
      global: { plugins: [pinia] },
      attachTo: document.body,
    })
    await wrapper.setProps({ open: true })
    await flushPromises()

    await picker(wrapper, "add-position-tx-currency").setValue("USD")
    await wrapper.find('[data-testid="add-position-quantity"]').setValue("3")
    await wrapper.find('[data-testid="add-position-price"]').setValue("100")
    await wrapper.find("form").trigger("submit")
    await flushPromises()

    expect(mocked.createPortfolioTransaction).toHaveBeenCalledTimes(1)
    const payload = mocked.createPortfolioTransaction.mock.calls[0]![1]
    expect(payload.currency).toBe("USD")
    wrapper.unmount()
  })
})

describe("§263 — the same rule in EditPositionDialog", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mocked.createPortfolioTransaction.mockResolvedValue({
      id: "tx-1",
      portfolioId: "p1",
      type: "BUY",
      instrumentSymbol: "AMD",
      quantity: 3,
      price: 500,
      fees: 0,
      currency: "PLN",
      executedAt: "2026-12-02T00:00:00.000Z",
    } as never)
    mocked.updatePortfolioPosition.mockResolvedValue({} as never)
  })

  it("blocks the add-row submit until a currency is chosen", async () => {
    const wrapper = await openEditDialog()
    const button = wrapper.find('[data-testid="edit-position-fields"]').find('button[type="submit"]')

    await wrapper.find('[data-testid="edit-position-quantity"]').setValue("3")
    await wrapper.find('[data-testid="edit-position-price"]').setValue("500")
    await wrapper.find("form").trigger("submit")
    await flushPromises()

    expect(mocked.createPortfolioTransaction).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain("Set the transaction currency before adding the transaction.")
    expect(button.element.getAttribute("disabled")).not.toBe(null)
    wrapper.unmount()
  })

  it("posts the currency the user picks for a position whose record has none", async () => {
    const wrapper = await openEditDialog()
    await picker(wrapper, "edit-position-tx-currency").setValue("PLN")
    await wrapper.find('[data-testid="edit-position-quantity"]').setValue("3")
    await wrapper.find('[data-testid="edit-position-price"]').setValue("500")
    await wrapper.find("form").trigger("submit")
    await flushPromises()

    expect(mocked.createPortfolioTransaction).toHaveBeenCalledTimes(1)
    const payload = mocked.createPortfolioTransaction.mock.calls[0]![1]
    expect(payload.currency).toBe("PLN")
    wrapper.unmount()
  })

  it("inherits the position currency when the record declares one", async () => {
    // §263 — the currency is resolved when the dialog opens, from the position's
    // own listing currency; nothing here guesses it.
    const wrapper = await openEditDialog(makeEnv("PLN"), { ...basePosition, instrumentCurrency: "PLN" } as never)
    await flushPromises()

    expect((picker(wrapper, "edit-position-tx-currency").element as HTMLSelectElement).value).toBe("PLN")
    wrapper.unmount()
  })
})

describe("§263 — helpers behind the gate", () => {
  it("normalizeCurrency accepts only a 3-letter ISO code", () => {
    expect(normalizeCurrency(" usd ")).toBe("USD")
    expect(normalizeCurrency("PLN")).toBe("PLN")
    expect(normalizeCurrency("")).toBeNull()
    expect(normalizeCurrency("PL")).toBeNull()
    expect(normalizeCurrency(null)).toBeNull()
    expect(normalizeCurrency(undefined)).toBeNull()
    expect(normalizeCurrency("zł")).toBeNull()
  })

  it("recognises validator sentences but not the server's own wording", () => {
    expect(isRawValidatorMessage("Too small: expected string to have exactly 3 characters")).toBe(true)
    expect(isRawValidatorMessage("Invalid enum value. Expected 'BUY' | 'SELL', received 'DIVIDEND'")).toBe(true)
    expect(isRawValidatorMessage("Invalid date")).toBe(true)
    expect(isRawValidatorMessage("taxes cannot exceed the gross amount (quantity × price)")).toBe(false)
    expect(isRawValidatorMessage("Cash currency must be one of EUR, PLN")).toBe(false)
    expect(isRawValidatorMessage("Failed to add position")).toBe(false)
  })
})
