import { describe, expect, it } from "vitest"
import {
  conclusionBadges,
  filterAnalysisItems,
  pageAnalysisItems,
  sanitizeSourceUrl,
  sectionContent,
  type AnalysisItem,
  type ReviewDoc,
} from "@/modules/instruments/dividendResearch/narrative"

const review: ReviewDoc = {
  date: "2026-01-01",
  author: "Alice",
  methodology: "DCF",
  sections: {
    thesis: { en: "English thesis", pl: "Polska teza", sourceUrl: "https://example.com/a" },
    quarter: { en: "Only English quarter" },
    risks: { en: "x", sourceUrl: "javascript:alert(1)" },
  },
  conclusion: { safetyRating: "Safe", valuation: "Undervalued", summary: "ok" },
}

describe("sanitizeSourceUrl", () => {
  it("allows http(s) and rejects everything else", () => {
    expect(sanitizeSourceUrl("https://example.com")).toBe("https://example.com/")
    expect(sanitizeSourceUrl("http://example.com")).toBe("http://example.com/")
    expect(sanitizeSourceUrl("javascript:alert(1)")).toBeNull()
    expect(sanitizeSourceUrl("/relative")).toBeNull()
    expect(sanitizeSourceUrl(null)).toBeNull()
  })
})

describe("sectionContent", () => {
  it("returns the locale text and a sanitized source", () => {
    const c = sectionContent(review, "thesis", "en")
    expect(c.available).toBe(true)
    expect(c.text).toBe("English thesis")
    expect(c.sourceUrl).toBe("https://example.com/a")
  })

  it("treats a missing Polish translation as unavailable, not English fallback", () => {
    const c = sectionContent(review, "quarter", "pl")
    expect(c.available).toBe(false)
    expect(c.text).toBeNull()
  })

  it("drops an unsafe source URL", () => {
    expect(sectionContent(review, "risks", "en").sourceUrl).toBeNull()
  })

  it("is unavailable with no review", () => {
    expect(sectionContent(null, "thesis", "en").available).toBe(false)
  })
})

describe("conclusionBadges", () => {
  it("repeats the review's own badges", () => {
    expect(conclusionBadges(review)).toEqual({ safety: "Safe", valuation: "Undervalued" })
  })
  it("is Not available with no review", () => {
    expect(conclusionBadges(null)).toEqual({ safety: "Not available", valuation: "Not available" })
  })
})

describe("archive helpers", () => {
  const items: AnalysisItem[] = [
    { id: "1", date: "2026-01-01", kind: "update", title: "Q4 update" },
    { id: "2", date: "2025-12-01", kind: "deep-dive", title: "Deep dive" },
    { id: "3", date: "2025-11-01", kind: "mention", title: "Mention" },
    { id: "4", date: "2025-10-01", kind: "update", title: "Q3 update" },
    { id: "5", date: "2025-09-01", kind: "note", title: "Note" },
    { id: "6", date: "2025-08-01", kind: "update", title: "Q2 update" },
  ]

  it("filters by kind and page with show-more", () => {
    expect(filterAnalysisItems(items, "update")).toHaveLength(3)
    expect(filterAnalysisItems(items, "all")).toHaveLength(6)
    expect(pageAnalysisItems(items, 1, 5)).toHaveLength(5)
    expect(pageAnalysisItems(items, 2, 5)).toHaveLength(6)
  })
})