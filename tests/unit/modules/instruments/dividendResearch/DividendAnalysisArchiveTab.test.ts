import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import DividendAnalysisArchiveTab from "@/modules/instruments/dividendResearch/DividendAnalysisArchiveTab.vue"
import type { AnalysisItem } from "@/modules/instruments/dividendResearch/narrative"

const items: AnalysisItem[] = [
  { id: "1", date: "2026-01-01", kind: "update", title: "Q4 update", sourceUrl: "https://example.com/1", reviewVersion: "2026.1" },
  { id: "2", date: "2025-12-01", kind: "deep-dive", title: "Deep dive", sourceUrl: "javascript:alert(1)" },
  { id: "3", date: "2025-11-01", kind: "mention", title: "Mention" },
  { id: "4", date: "2025-10-01", kind: "update", title: "Q3 update" },
  { id: "5", date: "2025-09-01", kind: "note", title: "Note" },
  { id: "6", date: "2025-08-01", kind: "update", title: "Q2 update" },
]

const btn = (w: ReturnType<typeof mount>, name: string) =>
  w.findAll("button").find((b) => b.text() === name)!

describe("DividendAnalysisArchiveTab", () => {
  it("shows an honest empty archive with no items", () => {
    const w = mount(DividendAnalysisArchiveTab, { props: { items: [] } })
    expect(w.text()).toContain("No analysis has been published")
  })

  it("filters by kind and paginates with show more", async () => {
    const w = mount(DividendAnalysisArchiveTab, { props: { items } })
    expect(w.findAll("li")).toHaveLength(5) // first page
    await btn(w, "Show more").trigger("click")
    expect(w.findAll("li")).toHaveLength(6)

    await btn(w, "Updates").trigger("click")
    expect(w.findAll("li")).toHaveLength(3)
  })

  it("renders the selected review version and a safe source link", () => {
    const w = mount(DividendAnalysisArchiveTab, { props: { items } })
    expect(w.text()).toContain("review 2026.1")
    const safe = w.findAll("a").find((a) => a.attributes("href") === "https://example.com/1")
    expect(safe).toBeDefined()
  })

  it("never renders an unsafe source link", () => {
    const w = mount(DividendAnalysisArchiveTab, { props: { items } })
    expect(w.findAll("a").some((a) => (a.attributes("href") ?? "").startsWith("javascript:"))).toBe(false)
  })
})