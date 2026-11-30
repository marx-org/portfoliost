import { createPinia, setActivePinia, type Pinia } from "pinia"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useWatchlistsStore } from "@/stores/watchlists"
import * as watchlistsApi from "@/api/watchlists"
import type { Watchlist } from "@/api/watchlists"

vi.mock("@/api/watchlists", async (importOriginal) => {
  const actual = await importOriginal<typeof watchlistsApi>()
  return {
    ...actual,
    getWatchlists: vi.fn(),
    createWatchlist: vi.fn(),
    renameWatchlist: vi.fn(),
    deleteWatchlist: vi.fn(),
    addWatchlistItem: vi.fn(),
    removeWatchlistItem: vi.fn(),
    setItemLabels: vi.fn(),
  }
})

const mocked = vi.mocked(watchlistsApi)

function watchlist(): Watchlist {
  return {
    id: "wl1",
    name: "Tech",
    createdAt: "2026-08-01T10:00:00.000Z",
    updatedAt: "2026-08-01T10:00:00.000Z",
    items: [
      {
        id: "i1",
        symbol: "AAPL",
        name: "Apple Inc",
        assetType: "STOCK",
        addedAt: "2026-08-01T10:00:00.000Z",
        labels: [{ id: "l1", name: "Long-term", color: "#10b981" }],
      },
    ],
  }
}

describe("watchlists store", () => {
  let pinia: Pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
  })

  it("starts empty", () => {
    const store = useWatchlistsStore()
    expect(store.watchlists).toEqual([])
  })

  it("loads watchlists", async () => {
    mocked.getWatchlists.mockResolvedValue([watchlist()])
    const store = useWatchlistsStore()
    await store.fetchAll()

    expect(store.watchlists).toHaveLength(1)
    expect(store.watchlists[0].name).toBe("Tech")
  })

  it("creates a watchlist and appends it", async () => {
    mocked.createWatchlist.mockResolvedValue(watchlist())
    const store = useWatchlistsStore()
    await store.create("Tech")

    expect(mocked.createWatchlist).toHaveBeenCalledWith("Tech", undefined)
    expect(store.watchlists).toHaveLength(1)
  })

  it("creates a watchlist with a description", async () => {
    mocked.createWatchlist.mockResolvedValue({ ...watchlist(), description: "Track semis" })
    const store = useWatchlistsStore()
    await store.create("Chips", "Track semis")

    expect(mocked.createWatchlist).toHaveBeenCalledWith("Chips", "Track semis")
    expect(store.watchlists[0].description).toBe("Track semis")
  })

  it("renames a watchlist and replaces the entry", async () => {
    mocked.renameWatchlist.mockResolvedValue({ ...watchlist(), name: "Europe" })
    const store = useWatchlistsStore()
    store.watchlists.push(watchlist())
    await store.rename("wl1", { name: "Europe" })

    expect(mocked.renameWatchlist).toHaveBeenCalledWith("wl1", { name: "Europe" })
    expect(store.watchlists[0].name).toBe("Europe")
  })

  it("removes a watchlist", async () => {
    mocked.deleteWatchlist.mockResolvedValue(undefined)
    const store = useWatchlistsStore()
    store.watchlists.push(watchlist())
    await store.remove("wl1")

    expect(store.watchlists).toEqual([])
  })

  it("adds an item and replaces the watchlist entry", async () => {
    mocked.addWatchlistItem.mockResolvedValue({
      ...watchlist(),
      items: [
        ...(watchlist().items ?? []),
        { id: "i2", symbol: "MSFT", name: "Microsoft", assetType: "STOCK", addedAt: "2026-08-02T00:00:00.000Z", labels: [] },
      ],
    })
    const store = useWatchlistsStore()
    store.watchlists.push(watchlist())
    await store.addItem("wl1", "MSFT", "Microsoft", "STOCK")

    expect(store.watchlists[0].items).toHaveLength(2)
  })

  it("removes an item", async () => {
    mocked.removeWatchlistItem.mockResolvedValue({ ...watchlist(), items: [] })
    const store = useWatchlistsStore()
    store.watchlists.push(watchlist())
    await store.removeItem("wl1", "AAPL")

    expect(store.watchlists[0].items).toEqual([])
  })

  it("sets item labels and replaces the entry", async () => {
    const labeled: Watchlist = {
      ...watchlist(),
      items: [
        { ...(watchlist().items![0]), labels: [{ id: "l2", name: "Dividend", color: "#f59e0b" }] },
      ],
    }
    mocked.setItemLabels.mockResolvedValue(labeled)
    const store = useWatchlistsStore()
    store.watchlists.push(watchlist())
    await store.setItemLabels("wl1", "AAPL", ["l2"])

    expect(mocked.setItemLabels).toHaveBeenCalledWith("wl1", "AAPL", ["l2"])
    expect(store.watchlists[0].items![0].labels[0].id).toBe("l2")
  })
})

describe("watchlists store — itemsFor", () => {
  let pinia: Pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
  })

  function wl(): Watchlist {
    return {
      id: "wl1",
      name: "Mixed",
      createdAt: "2026-08-01T10:00:00.000Z",
      updatedAt: "2026-08-01T10:00:00.000Z",
      items: [
        { id: "i1", symbol: "AAPL", name: "Apple Inc", assetType: "STOCK", addedAt: "2026-08-01T10:00:00.000Z", labels: [{ id: "l1", name: "Long-term", color: "#10b981" }] },
        { id: "i2", symbol: "MSFT", name: "Microsoft Corp", assetType: "STOCK", addedAt: "2026-08-01T10:00:00.000Z", labels: [{ id: "l1", name: "Long-term", color: "#10b981" }, { id: "l2", name: "Dividend", color: "#f59e0b" }] },
        { id: "i3", symbol: "TSLA", name: "Tesla Inc", assetType: "STOCK", addedAt: "2026-08-01T10:00:00.000Z", labels: [] },
      ],
    }
  }

  it("returns every item with no filter and no query", () => {
    const store = useWatchlistsStore()
    expect(store.itemsFor(wl(), [], "").map((i) => i.symbol)).toEqual(["AAPL", "MSFT", "TSLA"])
  })

  it("filters by label with AND semantics (item must carry every selected label)", () => {
    const store = useWatchlistsStore()
    // l1 AND l2 → only MSFT carries both
    expect(store.itemsFor(wl(), ["l1", "l2"], "").map((i) => i.symbol)).toEqual(["MSFT"])
    // l1 alone → AAPL and MSFT
    expect(store.itemsFor(wl(), ["l1"], "").map((i) => i.symbol)).toEqual(["AAPL", "MSFT"])
  })

  it("searches by symbol and by name", () => {
    const store = useWatchlistsStore()
    expect(store.itemsFor(wl(), [], "aapl").map((i) => i.symbol)).toEqual(["AAPL"])
    expect(store.itemsFor(wl(), [], "tesla").map((i) => i.symbol)).toEqual(["TSLA"])
    expect(store.itemsFor(wl(), [], "microsoft").map((i) => i.symbol)).toEqual(["MSFT"])
  })

  it("applies labels first, then the search query", () => {
    const store = useWatchlistsStore()
    // label l1 (AAPL, MSFT) then search "apple" → AAPL only
    expect(store.itemsFor(wl(), ["l1"], "apple").map((i) => i.symbol)).toEqual(["AAPL"])
  })
})