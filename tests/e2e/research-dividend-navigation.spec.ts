import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

// §294 — Research navigation and structure. These assertions are data-agnostic
// so the spec passes both against the real backend (endpoints absent →
// unavailable) and the mock-only stack (virtual data present). Value-level
// acceptance lives in research-dividend-mock.spec.ts.

const dividendTabs = [
  "Snapshot", "What changed", "Financial Overview", "Company Profile",
  "Dividend Policy", "Recent Quarter", "Investment Thesis", "Risks & Bear Case",
  "Valuation", "Conclusion", "All our analysis",
]

test("legacy flat research URLs redirect into the general subsection", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/general/overview")
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/general\/overview/)
  await expect(page.getByRole("heading", { name: "AAPL", exact: true }).first()).toBeVisible({ timeout: 15000 })

  // Bare old /dividends still leads to the general dividend history.
  await page.goto("/en/research/AAPL/dividends")
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/general\/dividends/)
})

test("new dividend card exposes the eleven-tab strip and navigates", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/snapshot")
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/dividends\/snapshot/)
  const tabs = page.getByRole("navigation", { name: "Research tabs" })
  for (const label of dividendTabs) {
    await expect(tabs.getByRole("link", { name: label, exact: true })).toBeVisible()
  }
  await expect(page.locator('[data-testid="dividend-snapshot"]')).toBeVisible()
  await tabs.getByRole("link", { name: "Valuation", exact: true }).click()
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/dividends\/valuation/)
})

test("sidebar exposes the two research children and navigates between them", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/general/overview")
  const sidebar = page.getByRole("navigation", { name: "Main navigation" })
  await sidebar.getByRole("link", { name: "Dividends", exact: true }).click()
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/dividends\/snapshot/)
  await sidebar.getByRole("link", { name: "General information", exact: true }).click()
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/general\/overview/)
})

test("switching symbol keeps the dividend subsection and active tab", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/snapshot")
  await page.getByRole("navigation", { name: "Recent searches" })
    .getByRole("button", { name: /NVDA/ }).click()
  await expect(page).toHaveURL(/\/en\/research\/NVDA\/dividends\/snapshot/)
})

test("from context survives the legacy redirect", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/general/overview?from=/en/investments/transactions")
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/general\/overview/)
  await expect(page).toHaveURL(/from=\/en\/investments\/transactions/)
  await expect(page.getByTestId("research-back")).toHaveAttribute("href", "/en/investments/transactions")
})

test("financial overview renders its shell and range control", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/financial-overview")
  await expect(page.getByText("Key figures")).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole("button", { name: "5Y", exact: true })).toBeVisible()
  await expect(page.locator('[data-testid="divfin-currency"]')).toBeVisible()
})

test("company profile shows the shared key facts card", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/company-profile")
  await expect(page.locator('[data-testid="key-facts-card"]')).toBeVisible({ timeout: 15000 })
})

test("dividend policy renders the history chart with a special toggle", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/dividend-policy")
  const chart = page.locator('[data-testid="dividend-history-chart"]')
  await expect(chart).toBeVisible({ timeout: 15000 })
  await chart.getByRole("button", { name: "Show special dividends" }).click()
  await expect(chart.getByRole("button", { name: "Hide special dividends" })).toBeVisible()
})

test("narrative and conclusion panels render their structure", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/recent-quarter")
  await expect(page.locator('[data-testid="dividend-narrative"]')).toBeVisible({ timeout: 15000 })
  await page.goto("/en/research/AAPL/dividends/conclusion")
  await expect(page.getByRole("heading", { name: "Conclusion", exact: true }).first()).toBeVisible()
})

test("all our analysis renders the archive with filters", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/all-analysis")
  await expect(page.locator('[data-testid="dividend-archive"]')).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole("button", { name: "Deep dives" })).toBeVisible()
})

test("valuation keeps signals distinct and opens the DCF/DDM workbench", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/valuation")
  await expect(page.getByText("Valuation evidence")).toBeVisible({ timeout: 15000 })
  await expect(page.locator('[data-testid="dividend-quality-score"]')).toBeVisible()

  await page.getByRole("button", { name: "Quick scenario" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
})

test("valuation workbench exposes three scenarios, five methods and a forecast grid", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/valuation")
  await page.getByRole("button", { name: "Valuation workbench" }).click()
  const wb = page.locator('[data-testid="valuation-workbench"]')
  await expect(wb).toBeVisible({ timeout: 15000 })
  await expect(wb.locator('[data-testid="forecast-grid"] tbody tr')).toHaveCount(5)
  for (const name of ["Optimistic", "Base", "Pessimistic"]) {
    await expect(wb.getByRole("button", { name, exact: true })).toBeVisible()
  }
  for (const name of ["Cash-flow DCF", "DDM", "Discounted earnings", "P/E exit", "P/S exit"]) {
    await expect(wb.getByRole("button", { name, exact: true })).toBeVisible()
  }
  await expect(wb.getByRole("button", { name: "Export CSV" })).toBeVisible()
})