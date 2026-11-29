import { flushPromises, mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import DividendValuationScenarioDialog from "@/modules/instruments/dividendResearch/DividendValuationScenarioDialog.vue"

const btn = (w: ReturnType<typeof mount>, name: string) =>
  w.findAll("button").find((b) => b.text() === name)!

describe("DividendValuationScenarioDialog", () => {
  it("focuses the first field when opened", async () => {
    const w = mount(DividendValuationScenarioDialog, { props: { open: true }, attachTo: document.body })
    await flushPromises()
    expect(document.activeElement).toBe(w.find("input").element)
    w.unmount()
  })

  it("labels the baseline per model (FCFE for DCF, DPS for DDM)", async () => {
    const w = mount(DividendValuationScenarioDialog, { props: { open: true } })
    expect(w.text()).toContain("FCFE per share")
    await btn(w, "DDM").trigger("click")
    expect(w.text()).toContain("DPS")
  })

  it("rejects a negative baseline and disables the request", async () => {
    const w = mount(DividendValuationScenarioDialog, { props: { open: true } })
    await w.find("input").setValue("-1")
    expect(w.text()).toContain("positive, finite per-share baseline")
    expect(btn(w, "Request calculation").attributes("disabled")).toBeDefined()
  })

  it("rejects r <= g in perpetual-growth mode", async () => {
    const w = mount(DividendValuationScenarioDialog, { props: { open: true } })
    const inputs = w.findAll("input")
    // baseline, horizon, stage growth, discount rate
    await inputs[0].setValue("5")
    await inputs[3].setValue("2")
    // terminal growth input is the 5th field
    await inputs[4].setValue("2")
    expect(w.text()).toContain("r > g")
  })

  it("emits scenario-request with normalized inputs when valid", async () => {
    const w = mount(DividendValuationScenarioDialog, { props: { open: true } })
    const inputs = w.findAll("input")
    await inputs[0].setValue("5")
    await inputs[3].setValue("8") // discount rate
    await btn(w, "Request calculation").trigger("click")
    const events = w.emitted("scenario-request")
    expect(events).toBeTruthy()
    expect((events![0][0] as { perShareBaseline: number }).perShareBaseline).toBe(5)
  })

  it("resets to defaults", async () => {
    const w = mount(DividendValuationScenarioDialog, { props: { open: true } })
    await w.find("input").setValue("5")
    await btn(w, "Reset").trigger("click")
    expect((w.find("input").element as HTMLInputElement).value).toBe("")
  })

  it("closes on Escape", async () => {
    const w = mount(DividendValuationScenarioDialog, { props: { open: true } })
    await flushPromises()
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    expect(w.emitted("close")).toBeTruthy()
  })

  it("shows the result breakdown when a result prop is supplied", () => {
    const w = mount(DividendValuationScenarioDialog, {
      props: { open: true, result: { presentValue: 100, terminalValue: 50, perShare: 150 } },
    })
    expect(w.text()).toContain("Result")
    expect(w.text()).toContain("150")
  })
})