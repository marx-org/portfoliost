import { describe, expect, it } from "vitest"
import router from "@/router"

// #272 — the scope contract. The router's afterEach pushes
// `to.matched.some(r => r.meta.maskMoney)` into the anonymize store, so the
// contract is exactly "which resolved paths are in scope". `router.resolve()`
// reproduces that `matched` chain without navigating (no guards, no pinia),
// and it honours parent-meta inheritance — the charting and portfolio-detail
// children are in scope through their marked parent, which a per-record meta
// check would miss.
function inScope(path: string): boolean {
  return router.resolve(path).matched.some((record) => record.meta.maskMoney === true)
}

describe("router maskMoney scope (#272)", () => {
  it("resolves the portfolios routes in scope", () => {
    expect(inScope("/en/investments")).toBe(true)
    expect(inScope("/en/investments/virtual-portfolios")).toBe(true)
    expect(inScope("/en/investments/accounts-balance")).toBe(true)
    expect(inScope("/en/investments/holdings")).toBe(true)
    expect(inScope("/en/investments/calendar")).toBe(true)
    expect(inScope("/en/investments/performance")).toBe(true)
    expect(inScope("/en/investments/transactions")).toBe(true)
    expect(inScope("/en/investments/transactions/cash")).toBe(true)
    // A portfolio-detail child: in scope through the marked parent record.
    expect(inScope("/en/portfolios/abc123/holdings")).toBe(true)
    expect(inScope("/en/portfolios/abc123/cash")).toBe(true)
  })

  it("resolves the charting routes in scope (children inherit the parent meta)", () => {
    expect(inScope("/en/charting/performance")).toBe(true)
    expect(inScope("/en/charting/income")).toBe(true)
    expect(inScope("/en/charting/cash")).toBe(true)
    expect(inScope("/en/charting/research")).toBe(true)
  })

  it("leaves research, admin, settings, watchlist and the public share page out of scope", () => {
    // The watchlist tab sits in the investments strip but renders the
    // watchlists module (market prices, not holdings) — deliberately unmarked.
    expect(inScope("/en/investments/watchlist")).toBe(false)
    expect(inScope("/en/research/AAPL/general/overview")).toBe(false)
    expect(inScope("/en/research/AAPL/dividends/snapshot")).toBe(false)
    expect(inScope("/en/admin/system")).toBe(false)
    expect(inScope("/en/admin/jobs")).toBe(false)
    expect(inScope("/en/settings/profile")).toBe(false)
    expect(inScope("/public/portfolio/abc123")).toBe(false)
  })
})
