import { expect, test, type APIRequestContext } from "@playwright/test"
import { login } from "./helpers/login"

const GATEWAY = process.env.PORTFOLIOST_GATEWAY_URL || "http://localhost:8080"
const MOCK = process.env.PORTFOLIOST_MOCK_URL || "http://localhost:4010"

/**
 * This spec is the only creator of `E2E Tech *` watchlists and `E2E Label *`
 * labels, and it cleans up neither on failure — a label even outlives a
 * successful run, because deleting the watchlist leaves the account-level
 * label behind. #267: the accumulated state grows the page's render (every
 * item card fires a logo request) until the post-Create card expect races
 * the 5 s default. Delete this suite's own leftovers first, so a standalone
 * run starts from the same state `npm run test:e2e` guarantees per file
 * (reset-mock-state.sh). Same pattern as labels.spec.ts's removeTestLabels.
 */
async function removeOwnLeftovers(request: APIRequestContext) {
  const loginRes = await request.post(`${MOCK}/api/auth/login`, {
    data: { email: "demo@example.com", password: "example-service-mock" },
  })
  expect(loginRes.status()).toBe(200)
  const token = ((await loginRes.json()) as { access_token?: string }).access_token ?? ""
  const auth = { Authorization: `Bearer ${token}` }

  const watchlistsRes = await request.get(`${GATEWAY}/api/watchlists`, { headers: auth })
  expect(watchlistsRes.status(), await watchlistsRes.text()).toBe(200)
  const watchlists = (await watchlistsRes.json()) as Array<{ id: string; name: string }>
  for (const wl of watchlists) {
    if (!/^E2E Tech \d+$/.test(wl.name)) continue
    const del = await request.delete(`${GATEWAY}/api/watchlists/${wl.id}`, { headers: auth })
    expect(del.status(), `delete ${wl.name}: ${await del.text()}`).toBeLessThan(300)
  }

  const labelsRes = await request.get(`${GATEWAY}/api/labels`, { headers: auth })
  expect(labelsRes.status(), await labelsRes.text()).toBe(200)
  const labels = (await labelsRes.json()) as Array<{ id: string; name: string }>
  for (const label of labels) {
    if (!/^E2E Label \d+$/.test(label.name)) continue
    const del = await request.delete(`${GATEWAY}/api/labels/${label.id}`, { headers: auth })
    expect(del.status(), `delete ${label.name}: ${await del.text()}`).toBeLessThan(300)
  }
}

test("watchlists: create, rename, add via search, label, filter, search, remove, delete, persists", async ({ page, request }) => {
  const name = `E2E Tech ${Date.now()}`
  const renamed = `${name} Renamed`
  const labelName = `E2E Label ${Date.now()}`

  await removeOwnLeftovers(request)
  await login(page)
  await page.goto("/en/investments/watchlist")

  await expect(page.getByRole("heading", { name: "Watchlists" })).toBeVisible()

  // Create.
  await page.getByTestId("watchlist-new").click()
  await page.getByRole("textbox", { name: "Name" }).fill(name)
  await page.getByRole("dialog", { name: "Create watchlist" }).getByRole("button", { name: "Create", exact: true }).click()

  // 15 s, not the 5 s default: the card paints only after the whole list
  // re-renders and every item's logo request settles, and that cost grows
  // with the account's watchlists, items and labels (#267).
  let card = page.locator(".card", { hasText: name })
  await expect(card).toBeVisible({ timeout: 15000 })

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