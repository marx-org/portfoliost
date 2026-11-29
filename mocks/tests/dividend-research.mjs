// §294 — dividend-research mock checks. Called from run.mjs with shared helpers.
export async function runDividendResearchChecksAuthed({ request, check, isObj, token }) {
  const noAuth = await request("/instruments/AAPL.US/dividend-research")
  check("dividend-research requires auth", noAuth.status === 401, `got ${noAuth.status}`)

  const unknown = await request("/instruments/ZZZ/dividend-research", { token })
  check("dividend-research unknown symbol → 404", unknown.status === 404, `got ${unknown.status}`)

  const aapl = await request("/instruments/AAPL.US/dividend-research", { token })
  check("dividend-research AAPL.US → 200", aapl.status === 200, `got ${aapl.status}`)
  check("card is synthetic with 11 sections", isObj(aapl.json) && aapl.json.synthetic === true && aapl.json.sections.length === 11, JSON.stringify(aapl.json?.sections?.length))
  check("AAPL.US review is present and fresh", aapl.json?.review?.id === "aapl-2026-11", aapl.json?.review?.id)

  const badYears = await request("/instruments/AAPL.US/dividend-research?years=7", { token })
  check("invalid years → 400", badYears.status === 400, `got ${badYears.status}`)
  const tenYears = await request("/instruments/AAPL.US/dividend-research?years=10", { token })
  check("years=10 → 200", tenYears.status === 200, `got ${tenYears.status}`)

  const badReview = await request("/instruments/AAPL.US/dividend-research?reviewId=nope", { token })
  check("unknown reviewId → 404", badReview.status === 404, `got ${badReview.status}`)
  const goodReview = await request("/instruments/AAPL.US/dividend-research?reviewId=aapl-2026-11", { token })
  check("known reviewId → 200", goodReview.status === 200, `got ${goodReview.status}`)

  // Non-payer and non-equity.
  const nopay = await request("/instruments/NOPAY.US/dividend-research", { token })
  const policy = nopay.json?.sections?.find((s) => s.key === "dividend-policy")
  check("non-payer dividend policy not_applicable", nopay.status === 200 && policy?.status === "not_applicable", JSON.stringify(policy))
  check("non-payer has no review", nopay.json?.review == null, "review present")
  const bond = await request("/instruments/BST0327/dividend-research", { token })
  check("non-equity all sections not_applicable", bond.status === 200 && bond.json.sections.every((s) => s.status === "not_applicable"), "bond sections")

  // Stale review + analyst/Weiss disagreement.
  const amd = await request("/instruments/AMD.US/dividend-research", { token })
  check("stale review is dated 2024", amd.json?.review?.date === "2024-11-01", amd.json?.review?.date)
  check(
    "analyst Overvalued and Weiss Undervalued coexist",
    amd.json?.valuation?.conclusion === "Overvalued" && amd.json?.valuation?.safetyRating === "Undervalued",
    JSON.stringify(amd.json?.valuation),
  )
  check("missing currency/FX stays explicit", amd.json?.coverage?.currencySource === "unknown" && amd.json?.coverage?.fxAsOf == null, JSON.stringify(amd.json?.coverage))
  check("gapped/zero series present", (amd.json?.charts?.[2]?.series?.[0]?.data || []).includes(0), "no zero EPS")

  // Archive: filter + pagination.
  const page1 = await request("/instruments/SNT.WA/dividend-research/analysis?limit=2", { token })
  check("analysis page1 has 2 items + nextCursor", page1.json?.items?.length === 2 && page1.json?.nextCursor === "2", JSON.stringify(page1.json))
  const page2 = await request("/instruments/SNT.WA/dividend-research/analysis?limit=2&cursor=2", { token })
  check("analysis page2 continues", page2.json?.items?.length === 2, JSON.stringify(page2.json?.items?.length))
  const updates = await request("/instruments/SNT.WA/dividend-research/analysis?kind=update", { token })
  check("analysis kind filter", (updates.json?.items || []).every((i) => i.kind === "update"), "kind filter")
  const badKind = await request("/instruments/SNT.WA/dividend-research/analysis?kind=bogus", { token })
  check("invalid kind → 400", badKind.status === 400, `got ${badKind.status}`)

  // Valuation: input-dependent, model-specific, validated.
  const baseReq = { model: "dcf", basis: "TTM", scenario: "base", perShareBaseline: 5, horizon: 10, stageGrowth: 3, discountRate: 8, terminalMode: "growth", terminalGrowth: 2 }
  const v1 = await request("/instruments/AAPL.US/dividend-research/valuation", { method: "POST", token, body: baseReq })
  check("valuation dcf → 200", v1.status === 200, `got ${v1.status}`)
  const v2 = await request("/instruments/AAPL.US/dividend-research/valuation", { method: "POST", token, body: { ...baseReq, stageGrowth: 6 } })
  check("valuation responds to growth input", v1.json?.perShare !== v2.json?.perShare, `${v1.json?.perShare} vs ${v2.json?.perShare}`)
  const ddm = await request("/instruments/AAPL.US/dividend-research/valuation", { method: "POST", token, body: { ...baseReq, model: "ddm" } })
  check("ddm model differs from dcf", ddm.json?.model === "ddm" && ddm.status === 200, `got ${ddm.status}`)
  const pe = await request("/instruments/AMD.US/dividend-research/valuation", {
    method: "POST",
    token,
    body: { model: "pe", basis: "revenue", scenario: "base", perShareBaseline: 10, horizon: 5, stageGrowth: 0, discountRate: 8, terminalMode: "multiple", terminalMultiple: 15, forecast: [{ year: 2027, source: "actual", eps: -1, revenue: 100 }] },
  })
  check("negative EPS with positive sales P/E request valid", pe.status === 200, `got ${pe.status}`)
  const rleqg = await request("/instruments/AAPL.US/dividend-research/valuation", { method: "POST", token, body: { ...baseReq, discountRate: 2, terminalGrowth: 2 } })
  check("r<=g → 422", rleqg.status === 422, `got ${rleqg.status}`)
  const negBase = await request("/instruments/AAPL.US/dividend-research/valuation", { method: "POST", token, body: { ...baseReq, perShareBaseline: -1 } })
  check("negative baseline → 422", negBase.status === 422, `got ${negBase.status}`)
  const minMax = await request("/instruments/AAPL.US/dividend-research/valuation", {
    method: "POST",
    token,
    body: { ...baseReq, presets: [{ source: "custom", min: 20, max: 10 }] },
  })
  check("min>max → 422", minMax.status === 422, `got ${minMax.status}`)
}