import { describe, expect, it } from "vitest"
import {
  defaultWorkbench,
  exportScenarioCsv,
  minMaxValid,
  parseLocaleNumber,
  peApplicable,
  psApplicable,
  resetWorkbench,
  selectScenario,
  yearBadge,
} from "@/modules/instruments/dividendResearch/workbench"

describe("defaultWorkbench", () => {
  it("has three scenarios with a five-year grid each", () => {
    const s = defaultWorkbench(2027)
    expect(Object.keys(s.scenarios)).toEqual(["optimistic", "base", "pessimistic"])
    expect(s.scenarios.base.years).toHaveLength(5)
    expect(s.scenarios.base.years[0].year).toBe(2027)
    expect(selectScenario(s, "base").key).toBe("base")
  })
})

describe("resetWorkbench", () => {
  it("restores defaults", () => {
    const s = defaultWorkbench(2027)
    s.scenarios.base.growth = 99
    resetWorkbench(s, 2027)
    expect(s.scenarios.base.growth).toBe(0)
    expect(s.method).toBe("dcf")
  })
})

describe("parseLocaleNumber", () => {
  it("accepts a comma decimal (pl-PL) and a dot", () => {
    expect(parseLocaleNumber("1,5")).toBe(1.5)
    expect(parseLocaleNumber("1.5")).toBe(1.5)
    expect(Number.isNaN(parseLocaleNumber(""))).toBe(true)
  })
})

describe("applicability", () => {
  it("P/E needs positive EPS, P/S needs positive sales", () => {
    expect(peApplicable(-1)).toBe(false)
    expect(peApplicable(2)).toBe(true)
    expect(psApplicable(0)).toBe(false)
    expect(psApplicable(100)).toBe(true)
  })
  it("min <= max is valid", () => {
    expect(minMaxValid(10, 20)).toBe(true)
    expect(minMaxValid(20, 10)).toBe(false)
  })
  it("year badges name the source", () => {
    expect(yearBadge("analyst")).toBe("research.divWbSource_analyst")
    expect(yearBadge("user")).toBe("research.divWbSource_user")
  })
})

describe("exportScenarioCsv", () => {
  it("emits a header and one row per year", () => {
    const csv = exportScenarioCsv(defaultWorkbench(2027), "base")
    expect(csv.split("\n")).toHaveLength(6)
    expect(csv).toContain("Year,Source,Revenue")
  })

  it("escapes a formula-injection source value", () => {
    const s = defaultWorkbench(2027)
    ;(s.scenarios.base.years[0] as { source: string }).source = "=HYPERLINK(\"x\")"
    const csv = exportScenarioCsv(s, "base")
    expect(csv).toContain("'=HYPERLINK")
  })
})