import { defineStore } from "pinia"
import { computed, ref } from "vue"

const STORAGE_KEY = "portfoliost_anonymize"

/**
 * #272 — the anonymize (privacy) toggle. A pure frontend display preference
 * (D7): no server sync, localStorage-backed like `displayCurrency`/`locale`,
 * defaulting to off.
 *
 * `masked` is the effective state the currency formatters consult: the flag is
 * only honoured while the current route is in scope (`inScope`). Scope is NOT
 * read here — this store deliberately does not import the router, because
 * `format.ts` imports this store and the router module calls `createRouter` at
 * load, which would drag the whole router (and its `vue-router` dependency)
 * into every component test. Instead `router/index.ts` pushes the current
 * route's scope in through `setInScope` on every navigation (`afterEach` runs
 * synchronously after `currentRoute` is committed and before the render flush,
 * so there is no unmasked flash). Research and admin are never marked in scope:
 * they show market/system data, and masking there would hide numbers nobody
 * needs hidden.
 */
export const useAnonymizeStore = defineStore("anonymize", () => {
  const enabled = ref(localStorage.getItem(STORAGE_KEY) === "1")

  /** Set by the router on each navigation from the matched route's meta. */
  const inScope = ref(false)

  /** The flag AND the route scope — what the currency formatters mask on. */
  const masked = computed(() => enabled.value && inScope.value)

  function setEnabled(next: boolean): void {
    enabled.value = next
    localStorage.setItem(STORAGE_KEY, next ? "1" : "0")
  }

  function setInScope(next: boolean): void {
    inScope.value = next
  }

  function toggle(): void {
    setEnabled(!enabled.value)
  }

  return { enabled, inScope, masked, setEnabled, setInScope, toggle }
})
