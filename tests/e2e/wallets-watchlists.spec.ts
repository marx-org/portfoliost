import { expect, test } from "@playwright/test"
import { login } from "./helpers/login"

test("watchlists: create, rename, add via search, label, filter, search, remove, delete, persists", async ({ page }) => {
  const name = `E2E Tech ${Date.now()}`
  const renamed = `${name} Renamed`
  const labelName = `E2E Label ${Date.now()}`

  await login(page)
  await page.goto("/en/investments/watchlist")

  await expect(page.getByRole("heading", { name: "Watchlists" })).toBeVisible()

  // Create.
  await page.getByTestId("watchlist-new").click()
  await page.getByRole("textbox", { name: "Name" }).fill(name)
  await page.getByRole("dialog", { name: "Create watchlist" }).getByRole("button", { name: "Create", exact: true }).click()

  let card = page.locator(".card", { hasText: name })
  await expect(card).toBeVisible()

  // Rename.
  await card.getByTestId("watchlist-rename").click()
  const renameDialog = page.getByRole("dialog", { name: "Rename watchlist" })
  await renameDialog.getByRole("textbox", { name: "Name" }).fill(renamed)
  await renameDialog.getByRole("button", { name: "Save", exact: true }).click()
  card = page.locator(".card", { hasText: renamed })
  await expect(card.getByTestId("watchlist-name")).toHaveText(renamed)

  // Add via instrument search.
  await card.getByTestId("watchlist-search").fill("NVDA")
  await card.getByTestId("watchlist-search-result").first().click()
  const item = card.locator('[data-testid="watchlist-item"][data-symbol="NVDA"]')
  await expect(item).toBeVisible()

  // Label the item (create the label inline in the popover).
  await item.getByTestId("watchlist-item-label-add").click()
  const pop = page.getByRole("dialog", { name: "Set labels" })
  await pop.getByRole("button", { name: /Create new label/ }).click()
  await pop.getByPlaceholder("Label name").fill(labelName)
  await pop.getByRole("button", { name: "Create", exact: true }).click()
  await pop.getByRole("button", { name: "Save", exact: true }).click()
  await expect(item.getByTestId("watchlist-item-labels")).toContainText(labelName)

  // Filter by that label (labels first).
  await page.getByTestId("watchlist-label-filter").getByText(labelName).click()
  await expect(card.getByTestId("watchlist-item")).toHaveCount(1)

  // Then search by name.
  await card.getByTestId("watchlist-filter-search").fill("nvidia")
  await expect(card.getByTestId("watchlist-item")).toHaveCount(1)
  await card.getByTestId("watchlist-filter-search").fill("does-not-exist")
  await expect(card.getByTestId("watchlist-item")).toHaveCount(0)
  await card.getByTestId("watchlist-filter-search").fill("")

  // Reload proves persistence in the backing store.
  await page.reload()
  card = page.locator(".card", { hasText: renamed })
  await expect(card.locator('[data-testid="watchlist-item"][data-symbol="NVDA"]')).toBeVisible()

  // Remove the item, then delete the watchlist.
  await card.locator('[data-testid="watchlist-item"][data-symbol="NVDA"]').getByTestId("watchlist-item-remove").click()
  await expect(card.locator('[data-testid="watchlist-item"]')).toHaveCount(0)

  await card.getByTestId("watchlist-delete").click()
  await expect(page.locator(".card", { hasText: renamed })).toHaveCount(0)
})