import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

// Real-stack pre-production acceptance. The local stack is disposable and has
// no authored review bundle: review-dependent panels must say so, never show
// virtual sample content.
const SYMBOL = /^[A-Z0-9][A-Z0-9.-]*$/.test(process.env.DIVIDEND_ACCEPTANCE_SYMBOL ?? "") ? process.env.DIVIDEND_ACCEPTANCE_SYMBOL : "AAPL.US"
test.setTimeout(180000)
const TABS = [
  ["Snapshot", "snapshot", "dividend-snapshot"],
  ["What changed", "what-changed", "dividend-changes"],
  ["Financial Overview", "financial-overview", "dividend-financials"],
  ["Company Profile", "company-profile", "dividend-company"],
  ["Dividend Policy", "dividend-policy", "dividend-policy"],
  ["Recent Quarter", "recent-quarter", "dividend-narrative"],
  ["Investment Thesis", "investment-thesis", "dividend-narrative"],
  ["Risks & Bear Case", "risks", "dividend-narrative"],
  ["Valuation", "valuation", "dividend-valuation"],
  ["Conclusion", "conclusion", "dividend-narrative"],
  ["All our analysis", "all-analysis", "dividend-archive"],
] as const

test.beforeEach(async ({ page }) => {
  await login(page)
})

test("real card renders all tabs without synthetic content @needs-backend", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: "light" })
  await page.evaluate(() => localStorage.setItem("portfoliost_locale", "en"))
  await page.goto(`/en/research/${SYMBOL}/dividends/snapshot`)
  await expect.poll(() => new URL(page.url()).pathname).toBe(`/en/research/${SYMBOL}/dividends/snapshot`)
  await expect(page.locator('[data-testid="dividend-snapshot"]')).toBeVisible({ timeout: 15000 })
  await expect(page.getByText("Virtual Research Desk")).toHaveCount(0)
  await expect(page.getByText("Not reviewed").first()).toBeVisible({ timeout: 60000 })

  const tabs = page.getByRole("navigation", { name: "Research tabs" })
  for (const [label] of TABS) await expect(tabs.getByRole("link", { name: label, exact: true })).toBeVisible()

  for (const [, slug, testid] of TABS) {
    await page.goto(`/en/research/${SYMBOL}/dividends/${slug}`)
    await expect(page.locator(`[data-testid="${testid}"]`)).toBeVisible({ timeout: 15000 })
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  await page.goto(`/en/research/${SYMBOL}/dividends/snapshot`)
  await page.screenshot({ path: "docs/screenshots/dividend-research-real/snapshot-desktop-light-en.png", fullPage: true })
})

test("mobile dark PL and keyboard dialog remain usable @needs-backend", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark" })
  await page.evaluate(() => localStorage.setItem("portfoliost_locale", "pl"))
  await page.goto(`/en/research/${SYMBOL}/dividends/snapshot`)
  await expect(page.locator("nav.tab-nav").getByRole("link", { name: "Podsumowanie", exact: true })).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  await page.screenshot({ path: "docs/screenshots/dividend-research-real/snapshot-mobile-dark-pl.png", fullPage: true })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: "light" })
  await page.evaluate(() => localStorage.setItem("portfoliost_locale", "en"))
  await page.goto(`/en/research/${SYMBOL}/dividends/valuation`)
  await page.getByRole("button", { name: "Quick scenario" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute("aria-modal", "true")
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()

  await page.getByRole("button", { name: "Valuation workbench" }).click()
  const wb = page.locator('[data-testid="valuation-workbench"]')
  await expect(wb).toBeVisible({ timeout: 15000 })
  await expect(wb.locator('[data-testid="forecast-grid"] tbody tr')).toHaveCount(5)
  for (const name of ["Optimistic", "Base", "Pessimistic"]) await expect(wb.getByRole("button", { name, exact: true })).toBeVisible()
  for (const name of ["Cash-flow DCF", "DDM", "Discounted earnings", "P/E exit", "P/S exit"]) await expect(wb.getByRole("button", { name, exact: true })).toBeVisible()
  await expect(wb.getByRole("button", { name: "Export CSV" })).toBeVisible()
  await expect(wb.getByRole("button", { name: "Save forecast" })).toHaveCount(0)
  await page.screenshot({ path: "docs/screenshots/dividend-research-real/valuation-desktop-light-en.png", fullPage: true })
})

test("legacy General information and bare dividends redirect survive @needs-backend", async ({ page }) => {
  await page.goto(`/en/research/${SYMBOL}/general/overview`)
  await expect.poll(() => new URL(page.url()).pathname).toBe(`/en/research/${SYMBOL}/general/overview`)
  await expect(page.getByRole("heading", { name: SYMBOL, exact: true }).first()).toBeVisible({ timeout: 15000 })
  await page.goto(`/en/research/${SYMBOL}/dividends`)
  await expect.poll(() => new URL(page.url()).pathname).toBe(`/en/research/${SYMBOL}/general/dividends`)
})