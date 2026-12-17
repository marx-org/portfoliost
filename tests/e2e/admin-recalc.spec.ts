import { expect, test, type Page } from "@playwright/test"
import { login } from "./helpers/login"

// pfire-docs #312 — Admin → Recalculation.
//
// The fixture is INTERCEPTED (§36's page.route pattern) so the spec is
// deterministic on both e2e modes: the mock-only stack serves the same
// fixture from mocks/admin/index.js, but the full compose stack proxies to
// the real wallets, whose runner state depends on whatever happens to be
// running. The real admin→wallets path is covered by the portfoliost-admin
// proxy tests and the wallets route tests; this spec covers the SPA wiring:
// router entry, admin nav tab, and the derived-state table.

const R = {
  top10: "00000000-0000-4000-8000-000000000a10",
  ibkr: "00000000-0000-4000-8000-000000000a11",
  ikeM: "00000000-0000-4000-8000-000000000a12",
  xtb: "00000000-0000-4000-8000-000000000a13",
  ikeB: "00000000-0000-4000-8000-000000000a14",
  tmp: "00000000-0000-4000-8000-000000000a15",
  virt: "00000000-0000-4000-8000-000000000a16",
}

const FIXTURE = {
  generatedAt: "2026-12-16T21:40:20.000Z",
  runner: {
    active: { portfolioId: R.top10, startedAt: "2026-12-16T21:40:12.000Z" },
    queued: [
      { portfolioId: R.ibkr, enqueuedAt: "2026-12-16T21:39:58.000Z" },
      { portfolioId: R.ikeM, enqueuedAt: "2026-12-16T21:39:58.000Z" },
      { portfolioId: R.virt, enqueuedAt: "2026-12-16T21:39:58.000Z" },
    ],
    gracePending: [R.xtb],
  },
  portfolios: [
    {
      portfolioId: R.top10,
      name: "Top10",
      backfill: { status: "pending", startedAt: "2026-12-16T21:40:12.000Z", completedAt: null, errorMessage: null },
      charting: { status: "stale", dirtyFrom: "2026-12-16", version: 12, updatedAt: "2026-12-16T21:39:55.000Z" },
    },
    {
      portfolioId: R.ibkr,
      name: "IBKR",
      backfill: { status: "complete", startedAt: "2026-12-16T09:12:03.000Z", completedAt: "2026-12-16T09:14:41.000Z", errorMessage: null },
      charting: { status: "complete", dirtyFrom: null, version: 11, updatedAt: "2026-12-16T09:14:44.000Z" },
    },
    {
      portfolioId: R.ikeM,
      name: "IKE Marek",
      backfill: { status: "complete", startedAt: "2026-12-16T09:14:41.000Z", completedAt: "2026-12-16T09:16:02.000Z", errorMessage: null },
      // Stale WITHOUT a date — markChartingDirty's mutation-driven case.
      charting: { status: "stale", dirtyFrom: null, version: 9, updatedAt: "2026-12-16T09:16:05.000Z" },
    },
    {
      // The #312 window: queued nowhere, active nowhere, persisted row still
      // `complete` — gracePending is the only truth.
      portfolioId: R.xtb,
      name: "XTB",
      backfill: { status: "complete", startedAt: "2026-12-16T09:16:02.000Z", completedAt: "2026-12-16T09:17:19.000Z", errorMessage: null },
      charting: { status: "stale", dirtyFrom: "2026-01-15", version: 8, updatedAt: "2026-12-16T21:39:50.000Z" },
    },
    {
      portfolioId: R.ikeB,
      name: "IKE Beata",
      backfill: {
        status: "failed",
        startedAt: "2026-12-16T09:17:19.000Z",
        completedAt: "2026-12-16T09:18:02.000Z",
        errorMessage: "instruments: price bars fetch failed after 3 retries",
      },
      charting: { status: "stale", dirtyFrom: "2026-12-15", version: 7, updatedAt: "2026-12-16T09:18:02.000Z" },
    },
    {
      portfolioId: R.tmp,
      name: "MOCK_TMP_PORTFOLIO",
      backfill: null,
      charting: null,
    },
    {
      // pfire-docs #314 — a CONSOLIDATED (virtual) portfolio queued by a member
      // mutation, draining alongside the real portfolios it is built on.
      // #317 — derivedFrom: the real portfolios its chart is read from.
      portfolioId: R.virt,
      name: "V: Core",
      backfill: { status: "complete", startedAt: "2026-12-16T09:16:02.000Z", completedAt: "2026-12-16T09:17:19.000Z", errorMessage: null },
      charting: null,
      derivedFrom: { members: 3, staleMembers: 1 },
    },
  ],
}

async function stubRecalcStatus(page: Page): Promise<void> {
  await page.route("**/api/admin/recalc/status", async (route) => {
    await route.fulfill({ json: FIXTURE })
  })
}

test("the Recalculation tab renders the derived queue table", async ({ page }) => {
  await stubRecalcStatus(page)
  await login(page)
  await page.goto("/en/admin/recalc")

  await expect(page).toHaveURL(/\/en\/admin\/recalc/)
  await expect(page.getByRole("heading", { name: "Recalculation" })).toBeVisible()

  // Runner truth wins over the persisted status…
  await expect(page.getByTestId(`recalc-state-${R.top10}`)).toContainText("ACTIVE")
  await expect(page.getByTestId(`recalc-queue-${R.ibkr}`)).toContainText("queue position 1")
  await expect(page.getByTestId(`recalc-queue-${R.ikeM}`)).toContainText("queue position 2")
  // …including the grace window, where the persisted row still says complete.
  await expect(page.getByTestId(`recalc-state-${R.xtb}`)).toContainText("Queued")
  await expect(page.getByTestId(`recalc-queue-${R.xtb}`)).toContainText("entering the queue shortly")
  // pfire-docs #314 — the consolidated (virtual) row queues behind its member
  // mutation like any portfolio.
  await expect(page.getByTestId(`recalc-state-${R.virt}`)).toContainText("Queued")
  await expect(page.getByTestId(`recalc-queue-${R.virt}`)).toContainText("queue position 3")
  // pfire-docs #317 — instead of a bare "—", the virtual row shows what its
  // chart derives from: 3 members, 1 of them stale (amber badge). Real rows
  // keep their own charting state and carry no derivation marker.
  const derived = page.getByTestId(`recalc-charting-${R.virt}`).getByTestId("recalc-derived")
  await expect(derived).toContainText("3 members")
  await expect(derived).toContainText("1 stale")
  await expect(page.getByTestId(`recalc-charting-${R.ibkr}`).getByTestId("recalc-derived")).toHaveCount(0)
  // Fallback states and the no-data branch.
  await expect(page.getByTestId(`recalc-state-${R.ikeB}`)).toContainText("Failed")
  await expect(page.getByTestId(`recalc-row-${R.ikeB}`)).toContainText("price bars fetch failed")
  await expect(page.getByTestId(`recalc-state-${R.tmp}`)).toContainText("No data")
  // Charting stale flag from dirtyFrom — and the no-date branch (the common
  // mutation-driven case in prod, found 2026-12-17).
  await expect(page.getByTestId(`recalc-charting-${R.top10}`)).toContainText("stale since")
  await expect(page.getByTestId(`recalc-charting-${R.ikeM}`)).toContainText("full rebuild pending")
})

test("the Recalculation tab is reachable from the admin nav", async ({ page }) => {
  await stubRecalcStatus(page)
  await login(page)
  await page.goto("/en/admin/system")

  await page.getByRole("link", { name: "Recalculation" }).click()

  await expect(page).toHaveURL(/\/en\/admin\/recalc/)
  await expect(page.getByTestId("recalc-table")).toBeVisible()
})

// pfire-docs #313 — the force-recompute buttons. The POST is intercepted too,
// so the spec stays deterministic on both e2e modes (the mock mirrors the
// queued answer; the real proxy goes through wallets' serialized runner).
test("the Recompute button queues a full pass for a settled row", async ({ page }) => {
  const posts: string[] = []
  // Trailing * so the pattern also matches the ?mode=upsert query (#316).
  await page.route("**/api/admin/recalc/*/recompute*", async (route) => {
    posts.push(route.request().url())
    await route.fulfill({ json: { backfillStatus: "pending" } })
  })
  await stubRecalcStatus(page)
  page.on("dialog", (dialog) => dialog.accept())
  await login(page)
  await page.goto("/en/admin/recalc")

  // Rows already in flight (active, queued, grace-pending) disable the buttons —
  // the runner has one slot per portfolio, so queueing twice is pointless.
  // R.virt is the #314 consolidated row, queued behind its member mutation.
  for (const id of [R.top10, R.ibkr, R.ikeM, R.xtb, R.virt]) {
    await expect(page.getByTestId(`recalc-row-${id}`).getByTestId("recalc-recompute-btn")).toBeDisabled()
    // pfire-docs #316 — the incremental sibling is disabled in flight too.
    await expect(page.getByTestId(`recalc-row-${id}`).getByTestId("recalc-revalue-btn")).toBeDisabled()
  }

  // A settled row (complete) offers Recompute; confirming queues the FULL pass
  // and the table reloads to show the drain.
  const settled = page.getByTestId(`recalc-row-${R.ikeB}`).getByTestId("recalc-recompute-btn")
  await expect(settled).toBeEnabled()
  await settled.click()

  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0]).toContain(`/api/admin/recalc/${R.ikeB}/recompute`)
  expect(posts[0]).not.toContain("mode=") // default mode is the full rebuild
  // Reloaded: the row now renders against the same fixture (status re-fetched).
  await expect(page.getByTestId(`recalc-row-${R.ikeB}`)).toBeVisible()

  // pfire-docs #316 — Refresh values queues the ADDITIVE pass (?mode=upsert).
  const revalue = page.getByTestId(`recalc-row-${R.ikeB}`).getByTestId("recalc-revalue-btn")
  await expect(revalue).toBeEnabled()
  await revalue.click()
  await expect.poll(() => posts.length).toBe(2)
  expect(posts[1]).toContain(`/api/admin/recalc/${R.ikeB}/recompute?mode=upsert`)
})
