import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

/**
 * #322 and #326 — the risk-parity weights panel under the correlation matrix.
 *
 * Environment-agnostic: the mock serves one fixture series for every symbol,
 * so all σ are equal and the ERC solution is the equal-weight vector. This
 * spec proves wiring and shape (panel present, one row per instrument, target
 * weights summing to 100%, a total that can be retyped, bars and tinted
 * share-change cells); the value maths is covered by the unit tests.
 */

const TOP10 = "3cb589d8-f92d-428f-aeab-9ee5d4b9cef2"

// Row children: th, shares, money, σ, current, contribution, target,
// target shares, target amount, change, share change.
const parsePercent = (text: string): number => Number(text.replace("%", "").replace(",", "."))
const parseMoney = (text: string): number => Number(text.replace(/[^0-9.-]/g, ""))

test("Correlation tab shows a weights panel whose target weights sum to 100%", async ({ page }) => {
  await login(page)
  await page.goto(`/en/portfolios/${TOP10}/correlation`)

  const matrix = page.getByTestId("portfolio-correlation")
  await expect(matrix).toBeVisible()

  // The heading is a sibling of the table, not inside it.
  await expect(page.getByRole("heading", { name: "Risk-parity weights" })).toBeVisible()
  const panel = page.locator('[data-testid="portfolio-weights"]')

  const headers = await matrix.locator("thead th").allTextContents()
  const symbols = headers.slice(1).map((h) => h.trim()).filter(Boolean)
  await expect(panel.locator("tbody tr")).toHaveCount(symbols.length)

  for (const label of ["Shares", "Money", "σ (annualised)", "Current weight", "Target weight", "Target shares", "Target amount", "Change", "Change (shares)"]) {
    // exact: "Shares" would otherwise also match "Target shares".
    await expect(panel.getByRole("columnheader", { name: label, exact: true })).toBeVisible()
  }

  const targets = await panel.locator("tbody tr td:nth-child(7)").allTextContents()
  const sum = targets.reduce((total, text) => total + parsePercent(text), 0)
  expect(Math.abs(sum - 100)).toBeLessThan(1)
  targets.forEach((text) => expect(Number.isFinite(parsePercent(text)), `target weight "${text}"`).toBe(true))

  // Every row carries a current and a target bar.
  await expect(panel.locator('[data-testid="weights-bar-current"]')).toHaveCount(symbols.length)
  await expect(panel.locator('[data-testid="weights-bar-target"]')).toHaveCount(symbols.length)
})

test("Retyping the portfolio total re-derives the target amounts and share counts", async ({ page }) => {
  await login(page)
  await page.goto(`/en/portfolios/${TOP10}/correlation`)

  const panel = page.locator('[data-testid="portfolio-weights"]')
  await expect(panel).toBeVisible()
  const totalInput = page.getByTestId("weights-total")
  await expect(totalInput).toBeVisible()

  const currentMoney = (await panel.locator("tbody tr td:nth-child(3)").allTextContents()).map(parseMoney)
  const currentTotal = currentMoney.reduce((sum, v) => sum + v, 0)

  const typed = 20000
  await totalInput.fill(String(typed))
  const amounts = await panel.locator("tbody tr td:nth-child(9)").allTextContents()
  const sum = amounts.map(parseMoney).reduce((total, v) => total + v, 0)
  expect(Math.abs(sum - typed)).toBeLessThan(2)

  // Weights are unchanged by the total; the money and share figures follow it.
  const targetShares = await panel.locator("tbody tr td:nth-child(8)").allTextContents()
  targetShares.forEach((text) => expect(Number.isFinite(Number(text.replace(",", "."))), `target shares "${text}"`).toBe(true))

  // With a total that differs from the current value at least one share-change
  // cell is tinted green or red; the money Change column stays plain (#310).
  const tinted = await panel.locator("tbody tr td:nth-child(11)").evaluateAll((cells) =>
    cells.filter((c) => /239, 68, 68|34, 197, 94/.test(c.getAttribute("style") ?? "")).length,
  )
  expect(tinted).toBeGreaterThan(0)
  expect(currentTotal).toBeGreaterThan(0)
})
