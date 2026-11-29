import { onMounted, ref, watch } from "vue"
import { getInstrumentProfile, getQuote } from "@/api/instruments"
import type { InstrumentsProfile, QuoteAapl } from "@/api/types"
import type { SnapshotModel } from "./presentation"

/**
 * §294 — loads only the already-supported existing values the Snapshot can show
 * today (quote + profile). Review identity, safety rating and analyst fair value
 * have no backing source in the UI phase, so they stay null and render as
 * "Not available"/"Not reviewed" rather than fabricated figures.
 */
export function useDividendResearch(symbol: () => string) {
  const profile = ref<InstrumentsProfile | null>(null)
  const quote = ref<QuoteAapl | null>(null)
  const loading = ref(true)
  const error = ref<string | null>(null)

  async function load(sym: string) {
    loading.value = true
    error.value = null
    profile.value = null
    quote.value = null
    const [p, q] = await Promise.allSettled([getInstrumentProfile(sym), getQuote(sym)])
    if (p.status === "fulfilled") profile.value = p.value
    if (q.status === "fulfilled") quote.value = q.value
    if (p.status === "rejected" && q.status === "rejected") {
      error.value = p.reason instanceof Error ? p.reason.message : "Failed to load research data"
    }
    loading.value = false
  }

  function model(): SnapshotModel {
    return {
      symbol: symbol(),
      name: profile.value?.name ?? null,
      price: quote.value?.currentPrice ?? null,
      currency: quote.value?.currency ?? profile.value?.currency ?? null,
      currencySource: quote.value?.currencySource ?? profile.value?.currencySource ?? null,
      marketTimestamp: quote.value?.timestamp ?? null,
      // No review/safety/fair-value source exists in the UI phase.
      review: null,
      safety: null,
      valuation: null,
    }
  }

  onMounted(() => void load(symbol()))
  watch(symbol, (sym) => void load(sym))

  return { profile, quote, loading, error, model }
}