import { ref, watchEffect } from "vue"
import { storeToRefs } from "pinia"
import { useDisplayCurrencyStore } from "@/stores/displayCurrency"
import { getLatestRate } from "@/api/fx"

/**
 * #307/#308 — the multi-source sibling of `useDisplayConversion` (§66.3).
 *
 * The consolidated table holds rows whose `converted*` amounts are
 * denominated in their OWNING portfolio's base currency, and different
 * portfolios have different bases — one source→display rate cannot convert
 * them all (the old single-rate version converted every row at the first
 * row's base). This resolves one rate per distinct source currency and
 * converts per amount.
 *
 * The §66.3 rules carry over unchanged: never convert without a rate —
 * `rateFor`/`convert` return null while a pair is unknown, so a number is
 * never multiplied by a guess. A pair that fails to resolve stays unknown
 * for the page lifetime, like the `api/fx` cache; switching the display
 * currency re-resolves every pair against the new target (the rate keys
 * include the target, so a stale rate can never be read).
 */
export function useMultiDisplayConversion(sources: () => Array<string | null | undefined>) {
  const displayStore = useDisplayCurrencyStore()
  const { currency: displayCurrency } = storeToRefs(displayStore)

  /** `${FROM}/${TO}` → rate. An entry exists once the pair has been
   *  attempted; the value is null when the rate could not be resolved. */
  const rates = ref(new Map<string, number | null>())

  watchEffect(() => {
    const dst = (displayCurrency.value ?? "").toUpperCase()
    if (!dst) return
    for (const raw of sources()) {
      const src = (raw ?? "").toUpperCase()
      if (!src || src === dst) continue
      const key = `${src}/${dst}`
      if (rates.value.has(key)) continue
      rates.value.set(key, null) // pending marker: at most one fetch per pair
      void getLatestRate(src, dst).then((r) => {
        rates.value.set(key, r && typeof r.rate === "number" && r.rate > 0 ? r.rate : null)
      })
    }
  })

  /** The source→display rate for one currency; 1 for the identity, null
   *  while the pair is unknown or unresolvable. */
  function rateFor(source: string | null | undefined): number | null {
    const src = (source ?? "").toUpperCase()
    const dst = (displayCurrency.value ?? "").toUpperCase()
    if (!src || !dst) return null
    if (src === dst) return 1
    return rates.value.get(`${src}/${dst}`) ?? null
  }

  /** Source-currency amount → display currency, or null while unknown. */
  function convert(source: string | null | undefined, value: number | null | undefined): number | null {
    if (value == null) return null
    const rate = rateFor(source)
    return rate == null ? null : Math.round(value * rate * 100) / 100
  }

  return { displayCurrency, rateFor, convert }
}
