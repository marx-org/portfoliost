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

  // Honest empty state, no fabricated figures.
  await expect(page.getByText("This section is not available yet.")).toBeVisible()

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