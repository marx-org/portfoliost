import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

// §230 — mock acceptance against the isolated mock-as-instruments compose
// (docker-compose.mock.yml). Asserts real HTTP virtual data, not interception.
//
// Tagged @mock-instruments: these 6 specs only pass with the gateway pointed
// at the mock upstreams. `npm run test:e2e` (scripts/e2e-all.mjs) runs them
// in a second phase after switching the gateway, then restores the default
// stack. Do not run them with a bare `npx playwright test` against the
// default gateway — they fail there by design (#262).

test("AAPL.US card serves the virtual review and price over HTTP @mock-instruments", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL.US/dividends/snapshot")
  await expect(page.getByText("Virtual Research Desk")).toBeVisible({ timeout: 15000 })
  await expect(page.getByText("$120.00").first()).toBeVisible({ timeout: 15000 })
  await expect(page.getByText("Not reviewed")).toHaveCount(0)
})

test("SNT.WA is a EUR semiannual payer with a changed review @mock-instruments", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/SNT.WA/dividends/snapshot")
  await expect(page.getByText(/50\.00/).first()).toBeVisible({ timeout: 15000 })
  // Fair value 60 and safety "Safe" are distinct from the conclusion.
  await expect(page.getByText(/60\.00/).first()).toBeVisible({ timeout: 15000 })
  await expect(page.getByText("Safe").first()).toBeVisible({ timeout: 15000 })
})

test("AMD.US shows a stale review and analyst/Weiss disagreement @mock-instruments", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AMD.US/dividends/snapshot")
  await expect(page.getByText(/Review is \d+ days old/).first()).toBeVisible({ timeout: 15000 })
  // Fair value 80 and the Weiss "Undervalued" signal coexist (conclusion is separate).
  await expect(page.getByText(/80\.00/).first()).toBeVisible({ timeout: 15000 })
  await expect(page.getByText("Undervalued").first()).toBeVisible({ timeout: 15000 })
})

test("financial overview renders six virtual charts and key figures @mock-instruments", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL.US/dividends/financial-overview")
  await expect(page.locator('[data-testid^="fin-chart-"]')).toHaveCount(6, { timeout: 15000 })
  await expect(page.getByText("Revenue growth (5Y)")).toBeVisible()
})

test("archive paginates and filters the virtual analysis @mock-instruments", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/SNT.WA/dividends/all-analysis")
  await expect(page.locator('[data-testid="dividend-archive"] li')).toHaveCount(5, { timeout: 15000 })
  await page.getByRole("button", { name: "Show more" }).click()
  await expect(page.locator('[data-testid="dividend-archive"] li')).toHaveCount(6)
  await page.getByRole("button", { name: "Updates" }).click()
  await expect(page.locator('[data-testid="dividend-archive"] li')).toHaveCount(3)
})

test("workbench scenario result is input-dependent @mock-instruments", async ({ page }) => {
  await login(page)
  await page.goto("/en/research/AAPL.US/dividends/valuation")
  await page.getByRole("button", { name: "Valuation workbench" }).click()
  const wb = page.locator('[data-testid="valuation-workbench"]')
  // Set a positive EPS baseline in the first forecast row.
  await wb.locator('[data-testid="forecast-grid"] tbody tr').first().locator("input").nth(2).fill("5")
  const growth = wb.locator("input").first()
  // discount rate is the 4th assumption input; must exceed terminal growth.
  await wb.locator("input").nth(2).fill("8")
  await growth.fill("3")
  await wb.getByRole("button", { name: "Calculate" }).click()
  await expect(wb.locator('[data-testid="pv-breakdown"]')).toBeVisible({ timeout: 15000 })
  const first = await wb.locator('[data-testid="pv-breakdown"]').innerText()
  await growth.fill("6")
  await wb.getByRole("button", { name: "Calculate" }).click()
  await expect.poll(() => wb.locator('[data-testid="pv-breakdown"]').innerText()).not.toBe(first)
  // CAGR is model price appreciation, never a dividend-inclusive return.
  await expect(wb.getByText("CAGR").first()).toBeVisible()
})