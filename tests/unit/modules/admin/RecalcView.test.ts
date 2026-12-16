import { flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import RecalcView from "@/modules/admin/RecalcView.vue"
import { getRecalcStatus, type RecalcStatus } from "@/api/adminRecalc"

vi.mock("@/api/adminRecalc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/adminRecalc")>()
  return { ...actual, getRecalcStatus: vi.fn() }
})

const mocked = vi.mocked(getRecalcStatus)

const IDS = {
  active: "11111111-1111-4111-8111-111111111111",
  queued: "22222222-2222-4222-8222-222222222222",
  grace:  "33333333-3333-4333-8333-333333333333",
  done:   "44444444-4444-4444-8444-444444444444",
  failed: "55555555-5555-4555-8555-555555555555",
  bare:   "66666666-6666-4666-8666-666666666666",
  staleNoDate: "77777777-7777-4777-8777-777777777777",
}

function fixture(over: Partial<RecalcStatus> = {}): RecalcStatus {
  return {
    generatedAt: "2026-12-16T21:40:20.000Z",
    runner: { active: null, queued: [], gracePending: [] },
    portfolios: [
      {
        portfolioId: IDS.done,
        name: "IBKR",
        backfill: { status: "complete", startedAt: "2026-12-16T09:12:03.000Z", completedAt: "2026-12-16T09:14:41.000Z", errorMessage: null },
        charting: { status: "complete", dirtyFrom: null, version: 11, updatedAt: "2026-12-16T09:14:44.000Z" },
      },
    ],
    ...over,
  }
}

function withRunner(status: RecalcStatus): RecalcStatus {
  return {
    ...status,
    portfolios: [
      {
        portfolioId: IDS.active,
        name: "Top10",
        backfill: { status: "pending", startedAt: "2026-12-16T21:40:12.000Z", completedAt: null, errorMessage: null },
        charting: { status: "stale", dirtyFrom: "2026-12-16", version: 12, updatedAt: "2026-12-16T21:39:55.000Z" },
      },
      {
        portfolioId: IDS.queued,
        name: "IKE Marek",
        backfill: { status: "complete", startedAt: null, completedAt: "2026-12-16T09:16:02.000Z", errorMessage: null },
        charting: { status: "complete", dirtyFrom: null, version: 9, updatedAt: "2026-12-16T09:16:05.000Z" },
      },
      {
        // The #312 window: queued nowhere, active nowhere, persisted row still
        // `complete` — the runner's gracePending is the ONLY truth here.
        portfolioId: IDS.grace,
        name: "XTB",
        backfill: { status: "complete", startedAt: null, completedAt: "2026-12-16T09:17:19.000Z", errorMessage: null },
        charting: { status: "stale", dirtyFrom: "2026-01-15", version: 8, updatedAt: "2026-12-16T21:39:50.000Z" },
      },
      {
        portfolioId: IDS.failed,
        name: "IKE Beata",
        backfill: { status: "failed", startedAt: null, completedAt: "2026-12-16T09:18:02.000Z", errorMessage: "price bars fetch failed" },
        charting: null,
      },
      {
        // markChartingDirty WITHOUT a fromDate — the common mutation-driven
        // case in PROD (found 2026-12-17): stale with no date, full rebuild
        // pending. It must not render "stale since —".
        portfolioId: IDS.staleNoDate,
        name: "Obligacje PKO SA Beata",
        backfill: { status: "complete", startedAt: null, completedAt: "2026-12-16T09:20:00.000Z", errorMessage: null },
        charting: { status: "stale", dirtyFrom: null, version: 5, updatedAt: "2026-12-16T21:39:50.000Z" },
      },
      { portfolioId: IDS.bare, name: "Nowy portfel", backfill: null, charting: null },
      ...status.portfolios,
    ],
  }
}

async function mountView() {
  const wrapper = mount(RecalcView)
  await flushPromises()
  return wrapper
}

describe("RecalcView (pfire-docs #312)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("derives the displayed state from the runner, metadata only as fallback", async () => {
    mocked.mockResolvedValue(
      withRunner(
        fixture({
          runner: {
            active: { portfolioId: IDS.active, startedAt: "2026-12-16T21:40:12.000Z" },
            queued: [{ portfolioId: IDS.queued, enqueuedAt: "2026-12-16T21:39:58.000Z" }],
            gracePending: [IDS.grace],
          },
        }),
      ),
    )
    const wrapper = await mountView()

    const stateOf = (id: string) => wrapper.find(`[data-testid="recalc-state-${id}"]`).text()
    expect(stateOf(IDS.active)).toBe("ACTIVE")
    expect(stateOf(IDS.queued)).toBe("Queued")
    // Grace window: the persisted row says complete, the runner says queued.
    expect(stateOf(IDS.grace)).toBe("Queued")
    // Nothing in flight → the persisted status is the fallback.
    expect(stateOf(IDS.failed)).toBe("Failed")
    expect(stateOf(IDS.done)).toBe("Complete")
    // No persisted row and nothing in flight → no state claimed.
    expect(stateOf(IDS.bare)).toBe("No data")
    wrapper.unmount()
  })

  it("shows the queue position and the active-since time", async () => {
    mocked.mockResolvedValue(
      withRunner(
        fixture({
          runner: {
            active: { portfolioId: IDS.active, startedAt: "2026-12-16T21:40:12.000Z" },
            queued: [{ portfolioId: IDS.queued, enqueuedAt: "2026-12-16T21:39:58.000Z" }],
            gracePending: [IDS.grace],
          },
        }),
      ),
    )
    const wrapper = await mountView()

    expect(wrapper.find(`[data-testid="recalc-queue-${IDS.queued}"]`).text()).toContain("queue position 1")
    expect(wrapper.find(`[data-testid="recalc-queue-${IDS.active}"]`).text()).toContain("active since")
    // The grace portfolio is neither queued-at-a-position nor active.
    expect(wrapper.find(`[data-testid="recalc-queue-${IDS.grace}"]`).text()).toContain("entering the queue shortly")
    wrapper.unmount()
  })

  it("flags charting stale from dirtyFrom and leaves never-projected portfolios bare", async () => {
    mocked.mockResolvedValue(withRunner(fixture()))
    const wrapper = await mountView()

    expect(wrapper.find(`[data-testid="recalc-charting-${IDS.active}"]`).text()).toContain("stale since")
    expect(wrapper.find(`[data-testid="recalc-charting-${IDS.grace}"]`).text()).toContain("stale since")
    expect(wrapper.find(`[data-testid="recalc-charting-${IDS.done}"]`).text()).toBe("current")
    expect(wrapper.find(`[data-testid="recalc-charting-${IDS.bare}"]`).text()).toBe("—")
    // Stale WITHOUT a date (the common mutation case): its own label, never
    // "stale since —".
    const noDate = wrapper.find(`[data-testid="recalc-charting-${IDS.staleNoDate}"]`).text()
    expect(noDate).toBe("stale — full rebuild pending")
    expect(noDate).not.toContain("since")
    wrapper.unmount()
  })

  it("surfaces the failed pass's error message under the portfolio name", async () => {
    mocked.mockResolvedValue(withRunner(fixture()))
    const wrapper = await mountView()

    expect(wrapper.find(`[data-testid="recalc-row-${IDS.failed}"]`).text()).toContain("price bars fetch failed")
    wrapper.unmount()
  })

  it("polls every 5s while anything is pending/running", async () => {
    vi.useFakeTimers()
    mocked.mockResolvedValue(
      withRunner(
        fixture({
          runner: { active: { portfolioId: IDS.active, startedAt: "2026-12-16T21:40:12.000Z" }, queued: [], gracePending: [] },
        }),
      ),
    )
    await mountView()
    expect(mocked).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(5000)
    expect(mocked).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(5000)
    expect(mocked).toHaveBeenCalledTimes(3)
  })

  it("does not poll a settled fleet", async () => {
    vi.useFakeTimers()
    mocked.mockResolvedValue(fixture()) // empty runner, one complete portfolio
    await mountView()
    expect(mocked).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(20_000)
    expect(mocked).toHaveBeenCalledTimes(1)
  })

  it("stops polling on unmount", async () => {
    vi.useFakeTimers()
    mocked.mockResolvedValue(
      withRunner(fixture({ runner: { active: { portfolioId: IDS.active, startedAt: "2026-12-16T21:40:12.000Z" }, queued: [], gracePending: [] } })),
    )
    const wrapper = await mountView()
    wrapper.unmount()

    await vi.advanceTimersByTimeAsync(20_000)
    expect(mocked).toHaveBeenCalledTimes(1)
  })

  it("a manual refresh re-fetches even when idle", async () => {
    mocked.mockResolvedValue(fixture())
    const wrapper = await mountView()
    expect(mocked).toHaveBeenCalledTimes(1)

    await wrapper.find('[data-testid="recalc-refresh"]').trigger("click")
    await flushPromises()
    expect(mocked).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it("keeps the last good table and shows the error when a fetch fails", async () => {
    mocked.mockResolvedValue(fixture())
    const wrapper = await mountView()
    expect(wrapper.find('[data-testid="recalc-error"]').exists()).toBe(false)

    mocked.mockRejectedValue(new Error("Upstream unavailable"))
    await wrapper.find('[data-testid="recalc-refresh"]').trigger("click")
    await flushPromises()

    expect(wrapper.find('[data-testid="recalc-error"]').text()).toBe("Upstream unavailable")
    // The stale table stays readable instead of being replaced by an empty one.
    expect(wrapper.find('[data-testid="recalc-table"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
