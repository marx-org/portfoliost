import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { beforeEach, describe, expect, it, vi } from "vitest"
import ResearchView from "@/modules/instruments/ResearchView.vue"

// §294 — drive the section purely through the mocked current route name, so the
// test proves the tab registry switches without standing up the whole app.
const h = vi.hoisted(() => ({
  route: { name: "research-overview", params: { symbol: "AAPL" }, query: {} as Record<string, unknown> },
  push: vi.fn(),
}))

vi.mock("vue-router", () => ({
  useRoute: () => h.route,
  useRouter: () => ({ push: h.push }),
}))

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/instruments")>()
  return { ...actual, getInstrumentProfile: vi.fn().mockResolvedValue({ name: "Apple Inc." }) }
})

const RouterLinkStub = { props: ["to"], template: '<a><slot /></a>' }

async function mountAt(name: string) {
  h.route.name = name
  h.route.query = {}
  const wrapper = mount(ResearchView, {
    global: { stubs: { "router-link": RouterLinkStub, "router-view": true } },
  })
  await flushPromises()
  return wrapper
}

const tabLabels = (w: ReturnType<typeof mount>) =>
  w.findAll("nav a").map((a) => a.text().trim())

describe("ResearchView — §294 section tab registry", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    h.push.mockClear()
  })

  it("shows the nine General information tabs on a general route", async () => {
    const w = await mountAt("research-overview")
    const labels = tabLabels(w)
    expect(labels).toContain("Overview")
    expect(labels).toContain("Dividends")
    expect(labels).toHaveLength(9)
    // The new dividend-card tabs must not leak into the general strip.
    expect(labels).not.toContain("Snapshot")
  })

  it("shows the eleven dividend-card tabs on a dividend route", async () => {
    const w = await mountAt("research-div-snapshot")
    const labels = tabLabels(w)
    expect(labels).toEqual([
      "Snapshot",
      "What changed",
      "Financial Overview",
      "Company Profile",
      "Dividend Policy",
      "Recent Quarter",
      "Investment Thesis",
      "Risks & Bear Case",
      "Valuation",
      "Conclusion",
      "All our analysis",
    ])
  })

  it("keeps the legacy dividend-history tab under General, not the new card", async () => {
    const w = await mountAt("research-dividends")
    const labels = tabLabels(w)
    expect(labels).toContain("Dividends")
    expect(labels).not.toContain("Snapshot")
  })
})