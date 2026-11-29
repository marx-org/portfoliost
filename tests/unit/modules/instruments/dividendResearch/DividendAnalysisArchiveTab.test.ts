import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendAnalysisArchiveTab from "@/modules/instruments/dividendResearch/DividendAnalysisArchiveTab.vue"
import * as instrumentsApi from "@/api/instruments"

vi.mock("vue-router", () => ({ useRoute: () => ({ params: { symbol: "AAPL" } }) }))

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getDividendResearchAnalysis: vi.fn() }
})

const items = [
  { id: "1", date: "2026-01-01", kind: "update", title: "Q4 update", sourceUrl: "https://example.com/1", reviewVersion: "2026.1" },
  { id: "2", date: "2025-12-01", kind: "deep-dive", title: "Deep dive", sourceUrl: "javascript:alert(1)" },
  { id: "3", date: "2025-11-01", kind: "mention", title: "Mention" },
  { id: "4", date: "2025-10-01", kind: "update", title: "Q3 update" },
  { id: "5", date: "2025-09-01", kind: "note", title: "Note" },
  { id: "6", date: "2025-08-01", kind: "update", title: "Q2 update" },
]

async function mountWith(page: unknown) {
  vi.mocked(instrumentsApi.getDividendResearchAnalysis).mockResolvedValue(page as never)
  const w = mount(DividendAnalysisArchiveTab)
  await flushPromises()
  return w
}

const btn = (w: ReturnType<typeof mount>, name: string) => w.findAll("button").find((b) => b.text() === name)!

describe("DividendAnalysisArchiveTab", () => {
  beforeEach(() => vi.mocked(instrumentsApi.getDividendResearchAnalysis).mockReset())

  it("shows an honest empty archive with no items", async () => {
    const w = await mountWith({ items: [], nextCursor: null, total: 0 })
    expect(w.text()).toContain("No analysis has been published")
  })

  it("filters by kind and paginates with show more", async () => {
    const w = await mountWith({ items, nextCursor: null, total: items.length })
    expect(w.findAll("li")).toHaveLength(5)
    await btn(w, "Show more").trigger("click")
    expect(w.findAll("li")).toHaveLength(6)
    await btn(w, "Updates").trigger("click")
    expect(w.findAll("li")).toHaveLength(3)
  })

  it("renders the selected review version and a safe source link", async () => {
    const w = await mountWith({ items, nextCursor: null, total: items.length })
    expect(w.text()).toContain("review 2026.1")
    expect(w.findAll("a").find((a) => a.attributes("href") === "https://example.com/1")).toBeDefined()
  })

  it("never renders an unsafe source link", async () => {
    const w = await mountWith({ items, nextCursor: null, total: items.length })
    expect(w.findAll("a").some((a) => (a.attributes("href") ?? "").startsWith("javascript:"))).toBe(false)
  })
})