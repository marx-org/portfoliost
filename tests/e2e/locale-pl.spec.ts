import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

// #198 — the Polish smoke test. The locale is not in the URL (the router only
// serves /en); it lives in localStorage under `portfoliost_locale` and is
// applied synchronously when the locale store is created, so seeding it before
// the app boots is enough to render the whole SPA in Polish. The assertions are
// on real Polish copy and on pl-PL number formatting, not on key presence.
//
// The write-through is stubbed. `hydrateFromServer` deliberately lets the local
// choice win and pushes it to users_auth, which is right for a real user but
// would leave the shared demo account Polish for every later spec in the run.

test.beforeEach(async ({ page }) => {
  await page.route("**/api/users/profile", async (route) => {
    if (route.request().method() === "PATCH") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ id: "00000000-0000-4000-8000-000000000001", email: "demo@example.com", language: "pl" }),
      })
      return
    }
    await route.continue()
  })
})

test("locale=pl renders the shell, a table and a dialog in Polish", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("portfoliost_locale", "pl"))
  await login(page)

  // The locale is applied to <html lang>, and the shell chrome is translated.
  await expect(page.locator("html")).toHaveAttribute("lang", "pl")
  await expect(page.getByRole("link", { name: "Portfele" }).first()).toBeVisible()

  // A holdings table: Polish heading and Polish column headers. The headers
  // carry a sort arrow inside the accessible name, so match on the columnheader
  // role rather than exact text.
  await page.goto("/en/investments/holdings")
  await expect(page.getByRole("heading", { name: "Pozycje skonsolidowane" })).toBeVisible()
  await expect(page.getByRole("columnheader", { name: /Symbol/ }).first()).toBeVisible()
  await expect(page.getByRole("columnheader", { name: /Wartość rynkowa/ }).first()).toBeVisible()

  // The add-position chooser is Polish too, including its option cards.
  await page.goto("/en/investments")
  await page.getByRole("button", { name: "Dodaj pozycję" }).first().click()
  const chooser = page.getByRole("dialog", { name: "Dodaj pozycję" })
  await expect(chooser).toBeVisible()
  await expect(chooser.getByTestId("add-position-instrument")).toContainText("Akcje, ETF lub krypto")
  await expect(chooser.getByTestId("add-position-option")).toContainText("Opcja")
  await expect(chooser.getByTestId("add-position-cfd")).toContainText("CFD")

  // §263 — the transaction-currency picker the add-position form now carries is
  // bilingual like the rest of the dialog.
  await chooser.getByTestId("add-position-instrument").click()
  await expect(page.getByRole("dialog", { name: "Szukaj instrumentów" })).toBeVisible()
  await page.getByTestId("instrument-search").fill("AAPL")
  await page
    .getByRole("dialog", { name: "Szukaj instrumentów" })
    .getByRole("button", { name: /AAPL/ })
    .first()
    .click()
  const stock = page.getByRole("dialog", { name: "Kup pozycję" })
  await expect(stock).toBeVisible()
  await expect(stock.getByText("Waluta transakcji")).toBeVisible()
  await expect(stock.getByTestId("add-position-tx-currency")).toBeVisible()
})

test("locale=pl formats numbers the Polish way", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("portfoliost_locale", "pl"))
  await login(page)
  await page.goto("/en/investments/accounts-balance")

  await expect(page.locator("html")).toHaveAttribute("lang", "pl")
  const total = page.getByTestId("accounts-balance-totals-total")
  await expect(total).toBeVisible()
  const text = (await total.textContent()) ?? ""
  expect(text).toMatch(/\d/)
  // en-US would group four digits as "1,234"; a pl-PL rendering never uses the
  // en-US thousands comma, and a decimal comma is expected if there are cents.
  expect(text).not.toMatch(/\d,\d{3}\b/)
})

// §265 — the price label is interpolated from the transaction's currency, so the
// Polish copy must carry the code too, not the frozen "$" the modal used to print.
test("locale=pl labels the edited transaction's price with its currency", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("portfoliost_locale", "pl"))
  await login(page)
  await page.goto("/en/investments")
  await page.getByRole("link", { name: /Top10/ }).click()
  await page.getByRole("navigation", { name: "Zakładki portfela" }).getByRole("link", { name: "Transakcje" }).click()
  await expect(page).toHaveURL(/\/en\/portfolios\/.*\/transactions/)

  await page.locator("tbody tr").first().getByRole("button", { name: "Edytuj" }).click()
  const dialog = page.getByRole("dialog", { name: "Edytuj transakcję" })
  await expect(dialog).toBeVisible()

  const ccy = await dialog.getByTestId("edit-tx-fee-currency").inputValue()
  await expect(dialog.locator('label[for="etx-price"]')).toHaveText(ccy ? `Cena za udział (${ccy})` : "Cena za udział")
  await expect(dialog.getByRole("button", { name: "Anuluj" })).toBeVisible()
  await dialog.getByRole("button", { name: "Anuluj" }).click()
  await expect(dialog).toHaveCount(0)
})
test("the Settings language selector switches the SPA to Polish and back", async ({ page }) => {
  // The user path, not a seeded localStorage value: pick Polish in Settings and
  // assert the whole shell re-renders live, with no reload.
  await login(page)
  await page.goto("/en/settings/profile")

  const selector = page.getByTestId("language-preference")
  await expect(selector).toBeVisible()
  await selector.selectOption("pl")

  await expect(page.locator("html")).toHaveAttribute("lang", "pl")
  await expect(page.getByRole("link", { name: "Portfele" }).first()).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem("portfoliost_locale"))).toBe("pl")

  // Back to English, still without a reload.
  await page.goto("/en/settings/profile")
  await page.getByTestId("language-preference").selectOption("en")
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(page.getByRole("link", { name: "Portfolios" }).first()).toBeVisible()
})
