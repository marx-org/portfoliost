import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendCompanyTab from "@/modules/instruments/dividendResearch/DividendCompanyTab.vue"
import * as instrumentsApi from "@/api/instruments"

vi.mock("vue-router", () => ({ useRoute: () => ({ params: { symbol: "AAPL" } }) }))

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getInstrumentProfile: vi.fn() }
})

async function mountWith(profile: unknown) {
  vi.mocked(instrumentsApi.getInstrumentProfile).mockResolvedValue(profile as never)
  const w = mount(DividendCompanyTab)
  await flushPromises()
  return w
}

describe("DividendCompanyTab", () => {
  beforeEach(() => vi.mocked(instrumentsApi.getInstrumentProfile).mockReset())

  it("reuses the shared Key Facts card and shows the description and website", async () => {
    const w = await mountWith({
      name: "Apple Inc.",
      description: "Makes consumer devices.",
      weburl: "https://apple.com",
      keyFacts: { kind: "stock", sector: "Technology" },
    })
    expect(w.find('[data-testid="key-facts-card"]').exists()).toBe(true)
    expect(w.text()).toContain("Makes consumer devices.")
    const link = w.findAll("a").find((a) => a.attributes("href") === "https://apple.com")
    expect(link).toBeDefined()
  })

  it("shows Not available when the profile cannot be loaded", async () => {
    vi.mocked(instrumentsApi.getInstrumentProfile).mockResolvedValue(null as never)
    const w = mount(DividendCompanyTab)
    await flushPromises()
    expect(w.text()).toContain("Not available")
    expect(w.find('[data-testid="key-facts-card"]').exists()).toBe(false)
  })
})