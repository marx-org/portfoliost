#!/usr/bin/env node
// Step I9 — module stack test: contract-shape checks for every instruments
// endpoint through the nginx gateway, plus a distinguishing check that
// detects whether /api/instruments is served by the real module stack
// (instruments+cachest+openst) or by example-service-mock.
//
// Usage:
//   node scripts/instruments-stack-test.mjs [real|mock|any]
//
// Prereqs: docker compose up -d gateway (and, for real mode,
// instruments openst cachest redis). Gateway listens on :8080.

function localUrl(value, fallback) {
  const url = new URL(value ?? fallback)
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    throw new Error("stack-test endpoints must target the local compose stack")
  }
  return url.origin
}

const GATEWAY = localUrl("http://localhost:8080", "http://localhost:8080")
const SYMBOL = process.env.STACK_TEST_SYMBOL ?? "AAPL"
const DIVIDEND_SYMBOL = /^[A-Z0-9][A-Z0-9.-]*$/.test(process.env.STACK_TEST_DIVIDEND_SYMBOL ?? "") ? process.env.STACK_TEST_DIVIDEND_SYMBOL : "AAPL.US"
const DIVIDEND_PATH = encodeURIComponent(DIVIDEND_SYMBOL)
// WSE ticker — the long-tail case that motivated logos.md (mock 404'd on it)
const STACK_TEST_LOGO_SYMBOL = process.env.STACK_TEST_LOGO_SYMBOL ?? "KTY.WA"
const expectedMode = process.argv[2] ?? "any"
if (!["real", "mock", "any"].includes(expectedMode)) {
  console.error(`usage: node scripts/instruments-stack-test.mjs [real|mock|any]`)
  process.exit(2)
}

const HEADERS = {
  // Real module stack authenticates via X-User-* headers in compose; the
  // example-service-mock authenticates via its static bearer token. Send both.
  "X-User-Id": "stack-test-user",
  "X-User-Email": "stack-test@example.com",
  Authorization: `Bearer ${process.env.EXAMPLE_SERVICE_MOCK_TOKEN ?? "mock-dev-token"}`,
}

let failures = 0
let checks = 0

function check(name, ok, detail = "") {
  checks++
  if (ok) {
    console.log(`  ok   ${name}`)
  } else {
    failures++
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`)
  }
}

async function get(path) {
  const res = await fetch(`${GATEWAY}${path}`, { headers: HEADERS })
  let body = null
  try {
    body = await res.json()
  } catch {
    /* non-json */
  }
  return { status: res.status, body }
}

async function post(path, body) {
  const res = await fetch(`${GATEWAY}${path}`, {
    method: "POST",
    headers: { ...HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  let parsed = null
  try {
    parsed = await res.json()
  } catch {
    /* non-json */
  }
  return { status: res.status, body: parsed }
}

function expectKeys(name, body, keys) {
  const missing = keys.filter((k) => !(k in (body ?? {})))
  check(name, missing.length === 0, `missing keys: ${missing.join(", ")}`)
}

function expectArray(name, body, path, minLength) {
  const value = path.split(".").reduce((acc, k) => acc?.[k], body)
  check(
    name,
    Array.isArray(value) && value.length >= minLength,
    `expected array.${path} length >= ${minLength}, got ${Array.isArray(value) ? value.length : typeof value}`,
  )
}

async function main() {
  console.log(`# instruments stack test against ${GATEWAY} (expect upstream: ${expectedMode})`)

  // ── core instrument surface ──────────────────────────────────────────
  let r = await get(`/api/instruments/${SYMBOL}`)
  if (r.status !== 200 || !r.body) {
    console.error(`FATAL: GET /api/instruments/${SYMBOL} → ${r.status}; is the stack up?`)
    process.exit(1)
  }
  expectKeys("detail keys", r.body, ["symbol", "name"])
  r = await get(`/api/instruments/${SYMBOL}/profile`)
  expectKeys("profile keys", r.body, ["ticker", "name", "country", "currency"])
  r = await get(`/api/instruments/${SYMBOL}/quote`)
  expectKeys("quote keys", r.body, ["symbol", "currentPrice"])
  check("quote has a price", Number.isFinite(r.body?.currentPrice))
  r = await get(`/api/instruments/${SYMBOL}/metrics`)
  expectKeys("metrics keys", r.body, ["metrics"])
  check("metrics payload has symbol", typeof r.body?.metrics?.metric === "object")
  r = await get(`/api/instruments/${SYMBOL}/overview-metrics`)
  expectKeys("overview-metrics keys", r.body, ["symbol", "marketCap"])
  r = await get(`/api/instruments/search?q=apple`)
  expectKeys("search keys", r.body, ["count", "results"])
  expectArray("search results", r.body, "results", 1)
  r = await get(`/api/instruments/${SYMBOL}/history?resolution=daily`)
  expectKeys("history keys", r.body, ["symbol", "closePrices", "timestamps"])

  // ── research endpoints (pt1/pt2/pt2b) ────────────────────────────────
  r = await get(`/api/instruments/${SYMBOL}/fundamentals`)
  expectKeys("fundamentals keys", r.body, ["financialHighlights"])
  expectArray("fundamentals incomeStatement", r.body, "financialHighlights.incomeStatement", 1)

  r = await get(`/api/instruments/${SYMBOL}/calendar`)
  expectKeys("calendar keys", r.body, ["earnings", "exDividend"])
  check("calendar arrays", Array.isArray(r.body?.earnings) && Array.isArray(r.body?.exDividend))

  r = await get(`/api/instruments/${SYMBOL}/dividends`)
  expectKeys("dividends keys", r.body, ["history"])
  const firstDiv = r.body?.history?.[0]
  check(
    "dividends row shape",
    firstDiv && typeof firstDiv.date === "string" && typeof firstDiv.amount === "number",
    JSON.stringify(firstDiv),
  )

  r = await get(`/api/instruments/${SYMBOL}/projections`)
  expectKeys("projections keys", r.body, ["priceTarget"])
  expectKeys("priceTarget keys", r.body?.priceTarget ?? {}, ["low", "mean", "high"])

  r = await get(`/api/instruments/${SYMBOL}/compare`)
  expectKeys("compare keys", r.body, ["symbol", "marketCap"])

  r = await get(`/api/instruments/${SYMBOL}/seasonality?years=5&metric=avg`)
  expectKeys("seasonality keys", r.body, ["symbol", "years", "metric", "monthly_returns"])
  check("12 monthly buckets", r.body?.monthly_returns?.length === 12)

  r = await get(`/api/instruments/${SYMBOL}/eps-surprises?quarters=8`)
  expectKeys("eps-surprises keys", r.body, ["annual", "quarterly"])

  r = await get(`/api/instruments/${SYMBOL}/peers`)
  expectKeys("peers keys", r.body, ["symbol", "items"])
  check("peers include self", r.body?.items?.[0]?.symbol === SYMBOL.toUpperCase())

  const irEvents = await get(`/api/instruments/${SYMBOL}/investor-relations`)
  check("ir events array", Array.isArray(irEvents.body))
  const irEvent = irEvents.body?.[0]
  if (irEvent) {
    expectKeys("ir event keys", irEvent, ["type", "id", "title", "date", "symbol"])
    const transcript = await get(
      `/api/instruments/${SYMBOL}/investor-relations/${encodeURIComponent(irEvent.id)}/transcript`,
    )
    expectKeys("ir transcript keys", transcript.body, ["id", "symbol", "participant", "transcript"])
  } else {
    check("ir event keys", false, "no events returned")
  }

  r = await get(`/api/instruments/${SYMBOL}/price?date=2026-08-19`)
  expectKeys("historical price keys", r.body, ["symbol", "date", "price"])

  // ── distinguishing check: real module vs mock ────────────────────────
  // The mock serves dividend history derived from seeded research data
  // (recent years only); the real stack serves full history from openst.
  const divs = await get(`/api/instruments/${SYMBOL}/dividends`)
  const dates = (divs.body?.history ?? []).map((h) => String(h.date)).filter((d) => /^\d{4}-/.test(d)).sort()
  const detected = dates.length > 0 && dates[0] < "2000-01-01" ? "real" : "mock"
  console.log(`# detected upstream: ${detected}`)
  if (expectedMode !== "any") {
    check(`upstream mode is ${expectedMode}`, detected === expectedMode)
  }

  // ── dividend research: same contract surface on mock and real ────────
  const noAuth = await fetch(`${GATEWAY}/api/instruments/${DIVIDEND_PATH}/dividend-research`)
  check("dividend-research requires auth", noAuth.status === 401)
  const unknownResearch = await get(`/api/instruments/ZZZ/dividend-research`)
  check("dividend-research unknown symbol → 404", unknownResearch.status === 404, `got ${unknownResearch.status}`)
  const badYears = await get(`/api/instruments/${DIVIDEND_PATH}/dividend-research?years=7`)
  check("dividend-research invalid years → 400", badYears.status === 400, `got ${badYears.status}`)
  const badReview = await get(`/api/instruments/${DIVIDEND_PATH}/dividend-research?reviewId=nope`)
  check("dividend-research unknown review → 404", badReview.status === 404, `got ${badReview.status}`)

  const card = await get(`/api/instruments/${DIVIDEND_PATH}/dividend-research?years=10`)
  check("dividend-research card → 200", card.status === 200, `got ${card.status}`)
  expectKeys("dividend card keys", card.body, ["symbol", "sections", "coverage", "provenance"])
  check("dividend card has eleven sections", Array.isArray(card.body?.sections) && card.body.sections.length === 11,
    `got ${card.body?.sections?.length}`)
  check("dividend card keeps listing identity", typeof card.body?.listing === "string" && card.body.listing.length > 0,
    JSON.stringify(card.body?.listing))
  check("dividend card has explicit coverage source", ["provider", "estimated", "unknown"].includes(card.body?.coverage?.currencySource),
    JSON.stringify(card.body?.coverage))
  if (detected === "mock") {
    check("mock card is labelled synthetic", card.body?.synthetic === true)
    check("mock card serves the virtual review", card.body?.review?.id === "aapl-2026-11", card.body?.review?.id)
  } else {
    check("real card is never synthetic", card.body?.synthetic !== true)
    check("real card has no invented review", card.body?.review == null || typeof card.body.review.id === "string")
  }

  const page = await get(`/api/instruments/${DIVIDEND_PATH}/dividend-research/analysis?limit=1`)
  check("dividend archive → 200", page.status === 200, `got ${page.status}`)
  check("dividend archive page shape", Array.isArray(page.body?.items) && (page.body?.nextCursor === null || typeof page.body?.nextCursor === "string"),
    JSON.stringify(page.body))
  const badKind = await get(`/api/instruments/${DIVIDEND_PATH}/dividend-research/analysis?kind=bogus`)
  check("dividend archive invalid kind → 400", badKind.status === 400, `got ${badKind.status}`)

  const scenario = { model: "dcf", basis: "TTM", scenario: "base", perShareBaseline: 5, horizon: 10,
    stageGrowth: 3, discountRate: 8, terminalMode: "growth", terminalGrowth: 2 }
  const value = await post(`/api/instruments/${DIVIDEND_PATH}/dividend-research/valuation`, scenario)
  check("dividend valuation is not a routing failure", value.status === 200 || value.status === 422,
    `got ${value.status}`)
  if (value.status === 200) {
    check("dividend valuation result shape", value.body?.model === "dcf" && Number.isFinite(value.body?.perShare),
      JSON.stringify(value.body))
    const changed = await post(`/api/instruments/${DIVIDEND_PATH}/dividend-research/valuation`, { ...scenario, stageGrowth: 6 })
    check("dividend valuation responds to growth", changed.status === 200 && changed.body?.perShare !== value.body?.perShare,
      `${value.body?.perShare} vs ${changed.body?.perShare}`)
  } else {
    check("real valuation without a stored share basis is explicit", Array.isArray(value.body?.errors) && value.body.errors.length > 0,
      JSON.stringify(value.body))
  }
  const invalid = await post(`/api/instruments/${DIVIDEND_PATH}/dividend-research/valuation`, { ...scenario, discountRate: 2 })
  check("dividend valuation r<=g → 422", invalid.status === 422, `got ${invalid.status}`)
  const negative = await post(`/api/instruments/${DIVIDEND_PATH}/dividend-research/valuation`, { ...scenario, perShareBaseline: -1 })
  check("dividend valuation negative baseline → 422", negative.status === 422, `got ${negative.status}`)
  const minMax = await post(`/api/instruments/${DIVIDEND_PATH}/dividend-research/valuation`,
    { ...scenario, terminalMode: "multiple", terminalGrowth: null, terminalMultiple: 10, presets: [{ source: "custom", min: 20, max: 10 }] })
  check("dividend valuation min>max → 422", minMax.status === 422, `got ${minMax.status}`)

  // ── logos (logos.md §12.4): real stack resolves via provider tier ────
  // The mock only served hand-picked SVG files; the module always returns a
  // usable image — provider-resolved bytes or the initials fallback.
  for (const logoSymbol of [SYMBOL, STACK_TEST_LOGO_SYMBOL]) {
    const res = await fetch(`${GATEWAY}/api/logos/${encodeURIComponent(logoSymbol)}`, { headers: HEADERS })
    const contentType = res.headers.get("content-type") ?? ""
    check(
      `logo ${logoSymbol} renders`,
      res.status === 200 && (contentType.startsWith("image/") || contentType.includes("svg")),
      `got ${res.status} ${contentType}`,
    )
    check(
      `logo ${logoSymbol} cacheable`,
      (res.headers.get("cache-control") ?? "").includes("max-age"),
      `got ${res.headers.get("cache-control")}`,
    )
  }

  console.log(`\n${checks - failures}/${checks} checks passed${failures ? `, ${failures} FAILED` : ""}`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
