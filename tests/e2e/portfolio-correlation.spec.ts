import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

/**
 * #318 — the Correlation tab sits immediately after Allocation and renders a
 * matrix over the held symbols, computed in the UI from daily price-bars.
 *
 * Environment-agnostic on purpose: the mock serves one fixture series for
 * every symbol (all cells 1.00) while the real stack serves real series, so
 * this spec asserts wiring and shape — tab order, headers, a square matrix
 * whose cells are in [-1, 1] or "—", diagonal 1 — and leaves value maths to
 * the unit tests.
 */

const TOP10 = "3cb589d8-f92d-428f-aeab-9ee5d4b9cef2"

test("Correlation tab follows Allocation and renders the matrix", async ({ page }) => {
  await login(page)
  await page.goto(`/en/portfolios/${TOP10}/allocation`)

  const tabs = page.getByRole("navigation", { name: "Portfolio tabs" })
  await expect(tabs).toBeVisible()
  const tabLinks = tabs.locator("a")
  const labels = await tabLinks.allTextContents()
  expect(labels.indexOf("Allocation")).toBeGreaterThanOrEqual(0)
  expect(labels.indexOf("Correlation")).toBe(labels.indexOf("Allocation") + 1)

  await page.getByRole("link", { name: "Correlation" }).click()
  await expect(page).toHaveURL(/\/correlation$/)
  await expect(page.getByRole("heading", { name: "Portfolio correlation" })).toBeVisible()

  const matrix = page.getByTestId("portfolio-correlation")
  await expect(matrix).toBeVisible()

  const headers = await matrix.locator("thead th").allTextContents()
  const symbols = headers.slice(1).map((h) => h.trim()).filter(Boolean)
  expect(symbols.length).toBeGreaterThanOrEqual(2)

  const cells = matrix.locator("td")
  await expect(cells).toHaveCount(symbols.length * symbols.length)
  const texts = await cells.allTextContents()
  texts.forEach((text, i) => {
    if (text.trim() === "—") return
    const value = Number(text.replace(",", "."))
    expect(Number.isFinite(value), `cell ${i} is not a number: ${text}`).toBe(true)
    expect(value).toBeGreaterThanOrEqual(-1)
    expect(value).toBeLessThanOrEqual(1)
  })
  // Diagonal: the i-th row's i-th cell is the symbol against itself.
  symbols.forEach((_, i) => {
    expect(Number(texts[i * symbols.length + i].replace(",", "."))).toBe(1)
  })
})
