import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import AllocationBreakdown from "@/components/AllocationBreakdown.vue"

const slices = [
  { key: "Banks - Diversified", label: "Banks - Diversified", value: 324.11, percent: 84.9 },
  { key: "Consumer Electronics", label: "Consumer Electronics", value: 57.62, percent: 15.1 },
]

function mountBreakdown(props: Record<string, unknown>) {
  return mount(AllocationBreakdown, { props, global: { stubs: { apexchart: true } } })
}

describe("AllocationBreakdown", () => {
  it("gives every collapsible section an addressable toggle and body", async () => {
    // Charting pairs each chart with a collapsed companion table. Every other
    // chart on that page addresses its table through CollapsibleSection's
    // `${testid}-toggle` / `${testid}-body` contract (portfoliost#211: the
    // sector table moved here from SectorAllocationChart and never picked up
    // the ids, so the e2e could not expand it).
    const wrapper = mountBreakdown({
      bySector: slices,
      byAssetType: slices,
      byCurrency: slices,
      currency: "USD",
      testid: "charting-allocation-breakdown",
      collapsibleTables: true,
      showSectorDonut: false,
    })

    for (const field of ["by-sector", "by-asset-type", "by-currency"]) {
      // The section keeps its own id (charting-scope.spec.ts locates it), and
      // CollapsibleSection adds the toggle/body pair on top of it.
      wrapper.get(`[data-testid="charting-allocation-breakdown-${field}"]`)
      const toggle = wrapper.get(`[data-testid="charting-allocation-breakdown-${field}-toggle"]`)
      const body = wrapper.get(`[data-testid="charting-allocation-breakdown-${field}-body"]`)
      expect(toggle.attributes("aria-expanded")).toBe("false")
      // v-show keeps the rows in the DOM and hides them with an inline display.
      expect((body.element as HTMLElement).style.display).toBe("none")

      await toggle.trigger("click")
      expect(toggle.attributes("aria-expanded")).toBe("true")
      expect((body.element as HTMLElement).style.display).toBe("")
    }

    const rows = wrapper.findAll('[data-testid="charting-allocation-breakdown-by-sector-body"] tbody tr')
    expect(rows.map((r) => r.findAll("td").map((c) => c.text()))).toEqual([
      ["Banks - Diversified", "$324.11", "84.90%"],
      ["Consumer Electronics", "$57.62", "15.10%"],
    ])
  })

  it("renders the tables expanded and without a toggle on the portfolio tab", () => {
    const wrapper = mountBreakdown({
      bySector: slices,
      currency: "USD",
      testid: "allocation",
    })

    expect(wrapper.find('[data-testid="allocation-by-sector-toggle"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="allocation-by-sector"] h2').text()).toBe("Sector Weights")
    expect(wrapper.findAll('[data-testid="allocation-by-sector"] tbody tr')).toHaveLength(2)
  })
})
