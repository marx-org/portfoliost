import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

/**
 * §265 — the edit-transaction modal used to render `Price per share ($)` for every
 * currency and PATCH a fee currency of `""` when the record declared none, which
 * `TransactionPatchSchema` (`feeCurrency: z.string().length(3)`) rejected with
 * zod's own sentence. Both halves are pinned here: the label carries the
 * transaction's currency (or nothing, when it has none), and saving with an
 * unset fee currency succeeds instead of showing a validator string.
 */
test("edit-transaction label carries the currency and an empty fee currency saves cleanly", async ({ page }) => {
  await login(page)
  await page.goto("/en/investments")
  await page.getByRole("link", { name: /Top10/ }).click()
  await expect(page).toHaveURL(/\/en\/portfolios\/.*\/holdings/)
  await page.getByRole("navigation", { name: "Portfolio tabs" }).getByRole("link", { name: "Transactions" }).click()
  await expect(page).toHaveURL(/\/en\/portfolios\/.*\/transactions/)

  const row = page.locator("tbody tr").filter({ hasText: "PLTR" }).first()
  await row.getByRole("button", { name: "Edit" }).click()

  const dialog = page.getByRole("dialog", { name: "Edit transaction" })
  await expect(dialog).toBeVisible()

  // The fee select inherits the transaction's currency; that is the code the
  // label must show. Under an upstream whose record has no currency it is empty,
  // and the label drops the parenthetical instead of inventing one.
  const ccy = await dialog.getByTestId("edit-tx-fee-currency").inputValue()
  const label = dialog.locator('label[for="etx-price"]')
  await expect(label).toHaveText(ccy ? `Price per share (${ccy})` : "Price per share")

  await dialog.getByTestId("edit-tx-fees").fill("2")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toHaveCount(0)

  // The regression: the 422 for `feeCurrency: ""` used to surface as zod's text.
  await expect(page.getByText("Too small: expected string to have exactly 3 characters")).toHaveCount(0)
  await expect(row).toBeVisible()
})
