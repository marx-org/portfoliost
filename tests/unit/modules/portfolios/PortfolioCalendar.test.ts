import { flushPromises, mount } from "@vue/test-utils"
import { defineComponent, h } from "vue"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import PortfolioCalendar from "@/modules/portfolios/PortfolioCalendar.vue"
import type { components } from "../../../../generated/api-types"

type CalendarData = components["schemas"]["CalendarData"]

vi.mock("vue-router", () => ({
  useRoute: () => ({ fullPath: "/en/investments/calendar" }),
}))

const RouterLinkStub = defineComponent({
  name: "RouterLinkStub",
  props: { to: { type: [String, Object] as never, default: null } },
  setup(props, { slots }) {
    return () => h("a", { "data-to": JSON.stringify(props.to) }, slots.default?.())
  },
})

function mountCal(props: Partial<{ data: CalendarData | null; loading: boolean; error: string | null; initialView: "current" | "busiest-payouts" }>) {
  return mount(PortfolioCalendar, {
    props: { data: null, loading: false, error: null, ...props } as { data: CalendarData | null; loading: boolean; error: string | null; initialView?: "current" | "busiest-payouts" },
    global: { components: { RouterLink: RouterLinkStub } },
  })
}

describe("PortfolioCalendar — shared component §213", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 8, 15, 12, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  it("shows a non-blocking skeleton while loading, with no grid yet", () => {
    const wrapper = mountCal({ loading: true })
    expect(wrapper.find("[data-testid='pf-cal-skeleton']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='pf-cal-grid']").exists()).toBe(false)
    // The skeleton is a status region, not a modal overlay.
    expect(wrapper.find("[data-testid='pf-cal-skeleton']").attributes("role")).toBe("status")
  })

  it("renders the grid once data arrives", async () => {
    const wrapper = mountCal({
      data: { holdings: [{ symbol: "AAPL", currency: "USD", earnings: [{ date: "2026-11-04" }] }] },
    })
    await flushPromises()
    expect(wrapper.find("[data-testid='pf-cal-skeleton']").exists()).toBe(false)
    expect(wrapper.findAll("[data-testid='pf-cal-day']")).toHaveLength(42)
  })

  it("emits retry from the error state", async () => {
    const wrapper = mountCal({ error: "nope" })
    await wrapper.find("[data-testid='pf-cal-retry']").trigger("click")
    expect(wrapper.emitted("retry")).toHaveLength(1)
  })

  it("opens on the busiest payout month when initial-view=busiest-payouts", () => {
    // Current month (Sep 2026) has an ex-div only; Dec 2026 has two payments.
    const wrapper = mountCal({
      initialView: "busiest-payouts",
      data: {
        holdings: [
          { symbol: "AAA", currency: "USD", exDividend: [{ date: "2026-09-10", amount: 1 }] },
          { symbol: "BBB", currency: "USD", dividend: [{ date: "2026-12-10", amount: 1 }, { date: "2026-12-20", amount: 1 }] },
        ],
      },
    } as never)
    expect(wrapper.find("[data-testid='pf-cal-month']").text()).toContain("December 2026")
  })

  it("stays on the current month with the default initial-view", () => {
    const wrapper = mountCal({
      data: { holdings: [{ symbol: "BBB", currency: "USD", dividend: [{ date: "2026-12-10", amount: 1 }] }] },
    } as never)
    expect(wrapper.find("[data-testid='pf-cal-month']").text()).toContain("September 2026")
  })
})