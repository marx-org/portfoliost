import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter } from "vue-router"
import { beforeEach, describe, expect, it } from "vitest"
import SidebarNav from "@/layout/SidebarNav.vue"

// §294 — a real (memory) router so router-link resolves the child `to` names and
// `currentRoute` drives active state, exactly as in the app.
function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/en/investments/accounts-balance", name: "accounts-balance", component: { template: "<div />" } },
      { path: "/en/research/:symbol/general/:tab?", name: "research-overview", component: { template: "<div />" } },
      { path: "/en/research/:symbol/dividends/snapshot", name: "research-div-snapshot", component: { template: "<div />" } },
    ],
  })
}

async function mountAt(path: string) {
  const router = makeRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(SidebarNav, { global: { plugins: [router] } })
  return { wrapper, router }
}

const generalChild = (w: ReturnType<typeof mount>) => w.findAll("a").find((a) => a.text() === "General information")
const dividendsChild = (w: ReturnType<typeof mount>) => w.findAll("a").find((a) => a.text() === "Dividends")

describe("SidebarNav — §294 Research submenu", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it("shows both Research children while a research route is active", async () => {
    const { wrapper } = await mountAt("/en/research/AAPL/general/overview")
    expect(generalChild(wrapper)?.exists()).toBe(true)
    expect(dividendsChild(wrapper)?.exists()).toBe(true)
  })

  it("lights up General information on a general route", async () => {
    const { wrapper } = await mountAt("/en/research/AAPL/general/overview")
    expect(generalChild(wrapper)?.classes()).toContain("bg-accent-soft")
    expect(dividendsChild(wrapper)?.classes()).not.toContain("bg-accent-soft")
  })

  it("lights up Dividends on a dividend-card route", async () => {
    const { wrapper } = await mountAt("/en/research/AAPL/dividends/snapshot")
    expect(dividendsChild(wrapper)?.classes()).toContain("bg-accent-soft")
    expect(generalChild(wrapper)?.classes()).not.toContain("bg-accent-soft")
  })

  it("hides the children when Research is not the active section", async () => {
    const { wrapper } = await mountAt("/en/investments/accounts-balance")
    expect(generalChild(wrapper)).toBeUndefined()
    expect(dividendsChild(wrapper)).toBeUndefined()
  })

  it("keeps both children reachable in collapsed (icon-only) mode", async () => {
    localStorage.setItem("sidebar-collapsed", "true")
    const { wrapper } = await mountAt("/en/research/AAPL/dividends/snapshot")
    // Labels are hidden, but the two child links still render and carry a title.
    const links = wrapper.findAll("a[title]")
    expect(links.some((a) => a.attributes("title") === "General information")).toBe(true)
    expect(links.some((a) => a.attributes("title") === "Dividends")).toBe(true)
  })
})