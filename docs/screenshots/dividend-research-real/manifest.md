# Dividend research — real-stack acceptance manifest (portfoliost#225)

Pre-production acceptance against the **real instruments stack** (real
PostgreSQL/Redis/cachest/openst and the merged instruments image), not the
example-service mock. The local stack is disposable; no production data or
writes are used.

## Run

```bash
# real instruments upstream is the default deploy/services.env
docker compose up -d --build instruments
docker compose restart gateway
npx playwright test research-dividend-real-acceptance.spec.ts
npm run test:stack
```

The spec captures:

- `snapshot-desktop-light-en.png` — 1440×900, light, EN;
- `snapshot-mobile-dark-pl.png` — 390×844, dark, PL;
- `valuation-desktop-light-en.png` — workbench and PV breakdown shell.

## Reference → tab mapping

| Tab | Route | Real-stack evidence |
|---|---|---|
| Snapshot | `dividends/snapshot` | live price/coverage, **Not reviewed** when no authored review exists |
| What changed | `dividends/what-changed` | empty/unavailable state without a review update |
| Financial Overview | `dividends/financial-overview` | real statement charts or unavailable state |
| Company Profile | `dividends/company-profile` | issuer identity/key facts |
| Dividend Policy | `dividends/dividend-policy` | real paid history or `not_applicable` |
| Recent Quarter | `dividends/recent-quarter` | review narrative or unavailable |
| Investment Thesis | `dividends/investment-thesis` | review narrative or unavailable |
| Risks & Bear Case | `dividends/risks` | review narrative or unavailable |
| Valuation | `dividends/valuation` | real evidence, no invented fair value |
| Conclusion | `dividends/conclusion` | authored conclusion only |
| All our analysis | `dividends/all-analysis` | real archive or empty state |

## What is proved

- All eleven tabs render on the real backend; no synthetic label or mock review
  appears.
- A missing review is **Not reviewed**, not a zero/fabricated opinion.
- The tab strip is keyboard reachable; the quick dialog has `role=dialog`,
  `aria-modal`, and Escape closes it.
- The workbench exposes three scenarios, five distinct models, a five-row
  forecast grid, CSV and no save action.
- 1440/390 viewports, light/dark and EN/PL render without page-level horizontal
  overflow.
- Legacy General information and bare `/dividends` redirect remain intact.
- `npm run test:stack` proves the real API card/archive/valuation contract and
  the mock/real parity matrix.

## Limitations visible in the real stack

The local real stack has no authored review bundle, so review-dependent prose,
authored fair value/safety and archive entries are honestly absent. This is the
intended pre-production state: the UI must not install virtual sample content.
Production content import remains a separate owner-authorised gate.