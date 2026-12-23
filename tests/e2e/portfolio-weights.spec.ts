import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

/**
 * #322 — the risk-parity weights panel under the correlation matrix.
 *
 * Environment-agnostic: the mock serves one fixture series for every symbol,
 * so all σ are equal and the ERC solution is the equal-weight vector. This
 * spec proves wiring and shape (panel present, one row per instrument, target
 * weights summing to 100%); the value maths is covered by the unit tests.
 */

const TOP10 = "3cb589d8-f92d-428f-aeab-9ee5d4b9cef2"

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

  for (const label of ["Money", "σ (annualised)", "Current weight", "Target weight", "Change"]) {
    await expect(panel.getByRole("columnheader", { name: label })).toBeVisible()
  }

  // Row children: th, money, σ, current, contribution, target, change.
  // Cells are locale-formatted percentages ("9.1%" / "9,1%"), so strip the
  // sign and the decimal separator before parsing.
  const parsePercent = (text: string): number => Number(text.replace("%", "").replace(",", "."))
  const targets = await panel.locator("tbody tr td:nth-child(6)").allTextContents()
  const sum = targets.reduce((total, text) => total + parsePercent(text), 0)
  expect(Math.abs(sum - 100)).toBeLessThan(1)

  targets.forEach((text) => {
    expect(Number.isFinite(parsePercent(text)), `target weight "${text}"`).toBe(true)
  })
})
