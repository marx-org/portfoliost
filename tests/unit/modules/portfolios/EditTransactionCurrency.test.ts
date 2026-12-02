import { flushPromises, mount, type VueWrapper } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { beforeEach, describe, expect, it, vi } from "vitest"
import EditTransactionModal, { type EditTransaction } from "@/modules/portfolios/EditTransactionModal.vue"
import { useCurrenciesStore } from "@/stores/currencies"
import { usePortfolioStore } from "@/stores/portfolios"
import * as portfoliosApi from "@/api/portfolios"

// §265 — the edit-transaction modal was the last dialog that treated an unknown
// currency as a known one: the price label was a frozen `($)`, so a PLN row was
// edited under a dollar sign, and a fee currency the record never declared was
// sent as `""` — which `TransactionPatchSchema` (`feeCurrency: z.string().length(3)`)
// rejects with zod's own sentence. Same rule as §263: resolve the currency through
// `normalizeCurrency`, never guess it, and never put an empty code on the wire.

const registry = [
  { code: "EUR", name: "Euro", symbol: "€", minorUnits: 2, popular: true },
  { code: "USD", name: "US Dollar", symbol: "$", minorUnits: 2, popular: true },
  { code: "PLN", name: "Polish Zloty", symbol: "zł", minorUnits: 2, popular: true },
]

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { id: "p1" }, fullPath: "/en/portfolios/p1/transactions" }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/api/portfolios", async (importOriginal) => {
  const actual = await importOriginal<typeof portfoliosApi>()
  return { ...actual, updatePortfolioTransaction: vi.fn() }
})

vi.mock("@/api/fx", () => ({
  getLatestRate: vi.fn().mockResolvedValue({ rate: 4.1, asOf: "2026-12-01" }),
}))

const mocked = vi.mocked(portfoliosApi)

function makeEnv(baseCurrency = "PLN") {
  const pinia = createPinia()
  setActivePinia(pinia)
  const currencies = useCurrenciesStore()
  currencies.currencies = registry
  currencies.loaded = true
  const portfolios = usePortfolioStore()
  portfolios.portfolios = [{ id: "p1", baseCurrency }] as never
  return pinia
}

function transaction(over: Partial<EditTransaction> = {}): EditTransaction {
  return {
    id: "t1",
    portfolioId: "p1",
    type: "BUY",
    instrumentSymbol: "AAPL",
    instrumentName: "Apple Inc",
    assetType: "STOCK",
    quantity: 5,
    price: 100,
    fees: 1,
    currency: "PLN",
    executedAt: "2026-11-02T00:00:00.000Z",
    feeCurrency: null,
    rateSource: null,
    exchangeRate: null,
    ...over,
  }
}

async function openModal(over: Partial<EditTransaction> = {}, baseCurrency = "PLN") {
  const pinia = makeEnv(baseCurrency)
  const wrapper = mount(EditTransactionModal, {
    props: { open: false, transaction: transaction(over) },
    global: { plugins: [pinia] },
    attachTo: document.body,
  })
  await wrapper.setProps({ open: true })
  await flushPromises()
  return wrapper
}

function priceLabel(wrapper: VueWrapper): string {
  return wrapper.find('label[for="etx-price"]').text()
}

async function submit(wrapper: VueWrapper): Promise<Record<string, unknown>> {
  await wrapper.find("form").trigger("submit")
  await flushPromises()
  return mocked.updatePortfolioTransaction.mock.calls[0]![2] as Record<string, unknown>
}

describe("§265 — the label reads the transaction's currency", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mocked.updatePortfolioTransaction.mockResolvedValue({} as never)
  })

  it("labels a PLN transaction PLN, not the hardcoded $", async () => {
    const wrapper = await openModal({ currency: "PLN" })
    expect(priceLabel(wrapper)).toBe("Price per share (PLN)")
    wrapper.unmount()
  })

  it("upper-cases a lower-case code rather than rendering it raw", async () => {
    const wrapper = await openModal({ currency: "eur" })
    expect(priceLabel(wrapper)).toBe("Price per share (EUR)")
    wrapper.unmount()
  })

  it("drops the parenthetical when the record declares no currency", async () => {
    const wrapper = await openModal({ currency: "" })
    expect(priceLabel(wrapper)).toBe("Price per share")
    // §66.2 — an unknown currency is not converted into a leg "→ PLN".
    expect(wrapper.find('[data-testid="edit-tx-fx-section"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("§265 — nothing on the PATCH is an empty currency", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mocked.updatePortfolioTransaction.mockResolvedValue({} as never)
  })

  it("omits feeCurrency when neither the fee nor the transaction has one", async () => {
    const wrapper = await openModal({ currency: "", feeCurrency: null })
    const feeSelect = wrapper.find('[data-testid="edit-tx-fee-currency"]')
    expect((feeSelect.element as HTMLSelectElement).value).toBe("")

    const payload = await submit(wrapper)
    expect(payload.feesType).toBe("fixed")
    expect(payload.feeCurrency).toBeUndefined()
    wrapper.unmount()
  })

  it("sends a fee currency the user actually chose", async () => {
    const wrapper = await openModal({ currency: "PLN", feeCurrency: null })
    await feeSelectSet(wrapper, "EUR")
    const payload = await submit(wrapper)
    expect(payload.feeCurrency).toBe("EUR")
    // the fee leg is a real cross-currency leg, so its rate source rides along
    expect(payload.feeRateSource).toBe("automatic")
    wrapper.unmount()
  })

  it("does not send a fee rate source when the fee currency equals the transaction currency", async () => {
    const wrapper = await openModal({ currency: "PLN", feeCurrency: "PLN" })
    const payload = await submit(wrapper)
    expect(payload.feeCurrency).toBe("PLN")
    expect(payload.feeRateSource).toBeUndefined()
    wrapper.unmount()
  })

  it("a percentage fee carries no currency at all", async () => {
    const wrapper = await openModal({ currency: "PLN", feeCurrency: "EUR" })
    await wrapper.find('[data-testid="edit-tx-fees-toggle"]').trigger("click")
    await flushPromises()
    const payload = await submit(wrapper)
    expect(payload.feesType).toBe("pct")
    expect(payload.feeCurrency).toBeUndefined()
    wrapper.unmount()
  })
})

describe("§265 — the error line is the dialog's copy, not zod's", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it("replaces the validator sentence with the plain-language message", async () => {
    mocked.updatePortfolioTransaction.mockRejectedValue(
      new Error("Too small: expected string to have exactly 3 characters"),
    )
    const wrapper = await openModal({ currency: "PLN", feeCurrency: "PLN" })
    await submit(wrapper)
    const line = wrapper.find('[data-testid="edit-tx-error"]')
    expect(line.exists()).toBe(true)
    expect(line.text()).toBe("Some of the values you entered are not valid — check the currency and amounts.")
    wrapper.unmount()
  })

  it("keeps a hand-written server message readable", async () => {
    mocked.updatePortfolioTransaction.mockRejectedValue(
      new Error("taxes cannot exceed the gross amount (quantity × price)"),
    )
    const wrapper = await openModal({ currency: "PLN", feeCurrency: "PLN" })
    await submit(wrapper)
    expect(wrapper.text()).toContain("taxes cannot exceed the gross amount")
    wrapper.unmount()
  })
})

async function feeSelectSet(wrapper: VueWrapper, code: string): Promise<void> {
  const sel = wrapper.find('[data-testid="edit-tx-fee-currency"]')
  await sel.setValue(code)
  await flushPromises()
}
