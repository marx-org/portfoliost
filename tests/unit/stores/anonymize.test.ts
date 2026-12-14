import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { useAnonymizeStore } from "@/stores/anonymize"

const KEY = "portfoliost_anonymize"

// The store does not read the router (that import would drag createRouter into
// every component test); the router pushes scope in through setInScope. These
// tests drive that contract directly.
describe("anonymize (#272 — the privacy toggle)", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it("defaults to off and unmasked", () => {
    const s = useAnonymizeStore()
    expect(s.enabled).toBe(false)
    expect(s.inScope).toBe(false)
    expect(s.masked).toBe(false)
  })

  it("persists the flag through a store recreation (a page reload)", () => {
    const s = useAnonymizeStore()
    s.setEnabled(true)
    expect(localStorage.getItem(KEY)).toBe("1")
    setActivePinia(createPinia()) // fresh pinia == fresh page load
    expect(useAnonymizeStore().enabled).toBe(true)
  })

  it("writes the off state explicitly so a reload keeps it off", () => {
    const s = useAnonymizeStore()
    s.setEnabled(true)
    s.toggle()
    expect(s.enabled).toBe(false)
    expect(localStorage.getItem(KEY)).toBe("0")
  })

  it("the flag alone does not mask: an out-of-scope route stays unmasked", () => {
    const s = useAnonymizeStore()
    s.setEnabled(true)
    s.setInScope(false)
    expect(s.enabled).toBe(true)
    expect(s.masked).toBe(false)
  })

  it("masked follows the route scope while the flag is on", () => {
    const s = useAnonymizeStore()
    s.setEnabled(true)
    s.setInScope(true)
    expect(s.masked).toBe(true)
    s.setInScope(false)
    expect(s.masked).toBe(false)
  })

  it("an in-scope route masks only once the flag is on", () => {
    const s = useAnonymizeStore()
    s.setInScope(true)
    expect(s.masked).toBe(false) // flag off
    s.setEnabled(true)
    expect(s.masked).toBe(true)
  })

  it("toggle inverts the flag", () => {
    const s = useAnonymizeStore()
    s.toggle()
    expect(s.enabled).toBe(true)
    s.toggle()
    expect(s.enabled).toBe(false)
  })
})
