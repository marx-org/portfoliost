import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

// §294 — Research navigation: two subsections (General information / Dividends)
// with compatible nested routes. Uses existing data only.

test("legacy flat research URLs redirect into the general subsection", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/overview")
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/general\/overview/)
  await expect(page.getByRole("heading", { name: "AAPL", exact: true }).first()).toBeVisible({ timeout: 15000 })

  // Bare old /dividends still leads to the general dividend history, not the new card.
  await page.goto("/en/research/AAPL/dividends")
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/general\/dividends/)
  await expect(page.getByText("Payment History")).toBeVisible({ timeout: 15000 })
})

test("new dividend card opens on snapshot with the eleven-tab strip", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/snapshot")
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/dividends\/snapshot/)

  const tabs = page.getByRole("navigation", { name: "Research tabs" })
  for (const label of [
    "Snapshot",
    "What changed",
    "Financial Overview",
    "Company Profile",
    "Dividend Policy",
    "Recent Quarter",
    "Investment Thesis",
    "Risks & Bear Case",
    "Valuation",
    "Conclusion",
    "All our analysis",
  ]) {
    await expect(tabs.getByRole("link", { name: label, exact: true })).toBeVisible()
  }

  // Snapshot is a real panel now; review/safety/valuation stay honest.
  await expect(page.getByText("Not reviewed")).toBeVisible()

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

  // The quick-switcher (RecentSearchesBar) routes through goToSymbol, which
  // preserves the current tab; the search modal intentionally lands on Overview.
  await page
    .getByRole("navigation", { name: "Recent searches" })
    .getByRole("button", { name: /NVDA/ })
    .click()

  await expect(page).toHaveURL(/\/en\/research\/NVDA\/dividends\/snapshot/)
  await expect(page.getByRole("heading", { name: "NVDA", exact: true }).first()).toBeVisible({ timeout: 15000 })
})

test("from context survives the legacy redirect", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/overview?from=/en/investments/transactions")
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/general\/overview/)
  await expect(page).toHaveURL(/from=\/en\/investments\/transactions/)
  await expect(page.getByTestId("research-back")).toHaveAttribute("href", "/en/investments/transactions")
})

test("snapshot shows honest unavailable review/safety/valuation without a red banner", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/snapshot")
  await expect(page.getByText("Not reviewed")).toBeVisible({ timeout: 15000 })
  await expect(page.getByText("Not available").first()).toBeVisible({ timeout: 15000 })
  // A profile/quote miss is coverage, not an error — no red banner.
  await expect(page.locator(".bg-red-50")).toHaveCount(0)
})

test("what changed shows an honest empty panel with no prior review", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/what-changed")
  await expect(page.getByText("Not reviewed")).toBeVisible({ timeout: 15000 })
})

test("snapshot evidence links open the target tab", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/snapshot")
  await page.getByRole("link", { name: "Safety rating" }).click()
  await expect(page).toHaveURL(/\/en\/research\/AAPL\/dividends\/financial-overview/)
})

test("financial overview shows six charts and honest unavailable key figures", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/financial-overview")
  await expect(page.locator('[data-testid^="fin-chart-"]')).toHaveCount(6, { timeout: 15000 })
  await expect(page.getByText("Key figures")).toBeVisible()
  await expect(page.getByText("Not available").first()).toBeVisible()

  // Data-table toggle is reachable and renders a table.
  const revenue = page.locator('[data-testid="fin-chart-revenue"]')
  await revenue.getByRole("button", { name: "Show table" }).click()
  await expect(revenue.locator("table")).toBeVisible()
})

test("financial overview is usable on a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await login(page)
  await page.goto("/en/research/AAPL/dividends/financial-overview")
  await expect(page.locator('[data-testid="fin-chart-revenue"]')).toBeVisible({ timeout: 15000 })
})

test("company profile shows key facts and the issuer website", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/company-profile")
  await expect(page.locator('[data-testid="key-facts-card"]')).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole("link", { name: "Company website" })).toBeVisible({ timeout: 15000 })
})

test("dividend policy shows the history chart with a special-dividend toggle", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/dividend-policy")
  const chart = page.locator('[data-testid="dividend-history-chart"]')
  await expect(chart).toBeVisible({ timeout: 15000 })
  await chart.getByRole("button", { name: "Show special dividends" }).click()
  await expect(chart.getByRole("button", { name: "Hide special dividends" })).toBeVisible()
  // The legacy General information dividend history is still reachable.
  await page.goto("/en/research/AAPL/general/dividends")
  await expect(page.getByText("Payment History")).toBeVisible({ timeout: 15000 })
})

test("narrative tabs show an honest unavailable state with no fabricated review", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/recent-quarter")
  await expect(page.getByText("This section is not available in your language yet.")).toBeVisible({ timeout: 15000 })
})

test("conclusion repeats Not available badges from the absent review", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/conclusion")
  await expect(page.getByRole("heading", { name: "Conclusion", exact: true }).first()).toBeVisible({ timeout: 15000 })
  await expect(page.getByText("Not available").first()).toBeVisible()
})

test("all our analysis shows an honest empty archive with filters", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL/dividends/all-analysis")
  await expect(page.getByText("No analysis has been published for this issuer yet.")).toBeVisible({ timeout: 15000 })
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
  await expect(dialog.getByText("Calculations are not available yet.")).toBeVisible()

  // Negative baseline is rejected; Escape closes and returns focus.
  await dialog.locator("input").first().fill("-1")
  await expect(dialog.getByText(/positive, finite per-share baseline/)).toBeVisible()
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