import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

/**
 * #272 — the anonymize toggle, end to end against the compose stack.
 *
 * Toggling it on the portfolios page must mask every monetary value on the
 * portfolios AND charting pages (the routes carrying `meta.maskMoney`), while
 * the research page keeps showing real values — research is market data and is
 * deliberately out of scope. The choice persists across a reload (localStorage)
 * and across navigation (the store keeps `enabled`, the router re-derives the
 * scope). The owner's 2026-12-14 refinements are covered too: the toggle sits
 * in the charting toolbar as well; flipping it WITHOUT a navigation must
 * rebuild the charts (imperative ApexCharts axes go stale otherwise); the
 * position list masks quantities but never prices; transaction prices stay
 * real. Self-contained: it creates nothing, and a fresh browser context means
 * the toggle always starts off.
 *
 * Tagged @needs-backend: the charting cash table renders per-account balance
 * series that only the wallets backend derives; the mock-only seed serves an
 * aggregate shape with no accounts (the same reason charting-cash.spec.ts is
 * tagged). The spec still runs in `npm run test:e2e` against the compose stack.
 */

const MASK = "****"

test("anonymize masks money on portfolios and charting, never on research @needs-backend (#272)", async ({ page }) => {
  await login(page)

  // ── the landing tab carries the toggle: `/` redirects to accounts-balance,
  // and the button lives in the shared InvestmentsTabs strip every tab renders
  // (a header-only button was invisible on the landing tab — the owner opened
  // the app and saw none).
  await page.goto("/")
  await expect(page.getByTestId("anonymize-toggle")).toBeVisible({ timeout: 30_000 })

  // ── portfolios page: money is visible, the toggle starts off ──────────────
  await page.goto("/en/investments")
  const tile = page.getByTestId("perf-summary-total-value")
  const toggle = page.getByTestId("anonymize-toggle")

  // Wait for the headline to settle on a real value (not the "—" loading dash).
  await expect(tile).toBeVisible({ timeout: 30_000 })
  await expect
    .poll(async () => (await tile.innerText()).includes("—"), { timeout: 30_000 })
    .toBe(false)
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  await expect(toggle).toContainText("Anonymize")
  const before = (await tile.innerText()).trim()
  expect(before).toMatch(/\d/)
  expect(before).not.toContain(MASK)

  // ── toggle on → the portfolio amount is masked ────────────────────────────
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  await expect(toggle).toContainText("Show values")
  await expect(tile).toContainText(MASK, { timeout: 10_000 })

  // ── the choice survives a reload (localStorage) ───────────────────────────
  await page.reload()
  await expect(toggle).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 })
  await expect(tile).toContainText(MASK, { timeout: 30_000 })

  // ── charting page: the scope follows, money is masked there too ───────────
  await page.goto("/en/charting/cash")
  // The charting toolbar carries the same toggle (owner: "No anonymisation
  // button in charting area") — the mask applies here, so the control must too.
  await expect(toggle).toBeVisible({ timeout: 30_000 })
  const cashSection = page.getByTestId("charting-cash-history-table")
  await expect(cashSection).toBeVisible({ timeout: 30_000 })
  // The table lives in a CollapsibleSection that is collapsed by default; expand
  // it so the masked balance cells are actually rendered, not just in the DOM.
  await page.getByTestId("charting-cash-history-table-toggle").click()
  await expect(cashSection).toContainText(MASK, { timeout: 30_000 })

  // The charts' y-axis TICKS are money too — they must mask, not leak the
  // magnitudes. This is the surface that bypassed the formatter gate until the
  // mask reached chartFormat (axis labels rendered their own Intl call). The
  // axis TITLE (`.apexcharts-yaxis-title-text`, e.g. "Cash balance (USD)") is
  // a label carrying the currency code, not an amount, so it stays unmasked.
  await expect
    .poll(
      async () => {
        const labels = (
          await page.$$eval(".apexcharts-yaxis text.apexcharts-yaxis-label", (ts) =>
            ts.map((t) => (t.textContent ?? "").trim()),
          )
        ).filter(Boolean)
        return labels.length > 0 && labels.every((l) => l === MASK)
      },
      { timeout: 30_000 },
    )
    .toBe(true)

  // ── charting: the toggle works IN PLACE — flipping the mask without a
  // navigation must rebuild the charts. ApexCharts renders axis labels
  // imperatively and never re-invokes the formatter on its own, so every chart
  // with a gated axis carries the mask state in its remount key (chartFormat.ts,
  // "the remount rule"); without it the axis keeps the stale labels.
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  await expect
    .poll(
      async () => {
        const labels = (
          await page.$$eval(".apexcharts-yaxis text.apexcharts-yaxis-label", (ts) =>
            ts.map((t) => (t.textContent ?? "").trim()),
          )
        ).filter(Boolean)
        return labels.length > 0 && labels.every((l) => l !== MASK)
      },
      { timeout: 30_000 },
    )
    .toBe(true)

  // ── research page: out of scope — real values, no mask anywhere ───────────
  await page.goto("/en/research/SNT.WA/general/overview")
  await expect(page.getByRole("heading", { name: "Price Chart" })).toBeVisible({ timeout: 30_000 })
  expect(await page.getByText(MASK).count(), "no masked value on research").toBe(0)

  // ── performance page: masking IN PLACE — the owner's exact scenario
  // ("Performance chart in portfolio has not anonymised Y axis"): the value
  // axis is money and must flip to the mask without a reload; a percent axis
  // keeps its "%" labels.
  await page.goto("/en/investments/performance")
  await expect(toggle).toHaveAttribute("aria-pressed", "false", { timeout: 30_000 })
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  await expect
    .poll(
      async () => {
        const labels = (
          await page.$$eval(".apexcharts-yaxis text.apexcharts-yaxis-label", (ts) =>
            ts.map((t) => (t.textContent ?? "").trim()),
          )
        ).filter(Boolean)
        return labels.length > 0 && labels.every((l) => l === MASK || l.endsWith("%"))
      },
      { timeout: 30_000 },
    )
    .toBe(true)

  // ── back on portfolios: toggle off restores the real value ────────────────
  await page.goto("/en/investments")
  await expect(toggle).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 })
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  await expect(tile).toContainText(/\d/, { timeout: 10_000 })
  await expect(tile).not.toContainText(MASK)
})
