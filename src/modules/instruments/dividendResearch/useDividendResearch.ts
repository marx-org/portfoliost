import { onMounted, ref, watch } from "vue"
import {
  calculateDividendValuation,
  getDividendResearchAnalysis,
  getInstrumentDividendResearch,
  type DividendAnalysisQuery,
} from "@/api/instruments"
import type { components } from "@/api/types"

type DividendResearchData = components["schemas"]["DividendResearchData"]
type DividendResearchAnalysisPage = components["schemas"]["DividendResearchAnalysisPage"]
type DividendValuationRequest = components["schemas"]["DividendValuationRequest"]
type DividendValuationResult = components["schemas"]["DividendValuationResult"]

/**
 * §294 — contract-backed loader for the dividend stock card. Each request has a
 * sequence guard so a slow response for a previous symbol/review/range can never
 * overwrite the current one. Analysis is paged lazily; scenario results are
 * requested on submit. No local finance engine and no production fallback: when
 * the API has no data the card is null and the UI shows Not available.
 */
export function useDividendResearch(symbol: () => string) {
  const card = ref<DividendResearchData | null>(null)
  const loading = ref(true)
  const error = ref<string | null>(null)
  const years = ref(5)
  const reviewId = ref<string | undefined>(undefined)

  const analysis = ref<DividendResearchAnalysisPage | null>(null)
  const analysisLoading = ref(false)
  const analysisError = ref<string | null>(null)

  const scenarioResult = ref<DividendValuationResult | null>(null)
  const scenarioError = ref<string | null>(null)
  const scenarioBusy = ref(false)

  let cardSeq = 0
  let analysisSeq = 0
  let scenarioSeq = 0

  function message(err: unknown, fallback: string): string {
    return err instanceof Error ? err.message : fallback
  }

  // A 404 means the deployment has no dividend-research endpoint yet (the real
  // instruments service, before the backend phase): that is an honest
  // unavailable state, not an error banner. Other failures surface as errors.
  function isMissing(err: unknown): boolean {
    return err instanceof Error && /404/.test(err.message)
  }

  async function loadCard() {
    const my = ++cardSeq
    loading.value = true
    error.value = null
    try {
      const data = await getInstrumentDividendResearch(symbol(), { years: years.value, reviewId: reviewId.value })
      if (my !== cardSeq) return
      card.value = data
    } catch (err) {
      if (my !== cardSeq) return
      card.value = null
      if (!isMissing(err)) error.value = message(err, "Failed to load dividend research")
    } finally {
      if (my === cardSeq) loading.value = false
    }
  }

  async function loadAnalysis(opts: DividendAnalysisQuery = {}) {
    const my = ++analysisSeq
    analysisLoading.value = true
    analysisError.value = null
    try {
      const page = await getDividendResearchAnalysis(symbol(), opts)
      if (my !== analysisSeq) return
      analysis.value = page
    } catch (err) {
      if (my !== analysisSeq) return
      analysis.value = null
      if (!isMissing(err)) analysisError.value = message(err, "Failed to load analysis")
    } finally {
      if (my === analysisSeq) analysisLoading.value = false
    }
  }

  async function submitScenario(req: DividendValuationRequest) {
    const my = ++scenarioSeq
    scenarioBusy.value = true
    scenarioError.value = null
    try {
      const result = await calculateDividendValuation(symbol(), req)
      if (my !== scenarioSeq) return
      scenarioResult.value = result
    } catch (err) {
      if (my !== scenarioSeq) return
      scenarioResult.value = null
      scenarioError.value = message(err, "Valuation unavailable")
    } finally {
      if (my === scenarioSeq) scenarioBusy.value = false
    }
  }

  function resetScenario() {
    scenarioSeq++
    scenarioResult.value = null
    scenarioError.value = null
    scenarioBusy.value = false
  }

  onMounted(() => void loadCard())
  watch(symbol, () => {
    card.value = null
    analysis.value = null
    void loadCard()
  })

  return {
    card,
    loading,
    error,
    years,
    reviewId,
    loadCard,
    analysis,
    analysisLoading,
    analysisError,
    loadAnalysis,
    scenarioResult,
    scenarioError,
    scenarioBusy,
    submitScenario,
    resetScenario,
  }
}