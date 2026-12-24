// Runs the whole Playwright e2e suite green in one command (#262).
//
// No single gateway configuration passes the suite: the 6 `@mock-instruments`
// specs in research-dividend-mock.spec.ts assert virtual data that only
// exists when the gateway's instruments/news/logos upstreams point at the
// example-service mock (docker-compose.mock.yml), while the `@needs-backend`
// specs assert real instruments data (price-bars sim, FX conversion, fund
// catalogue) that the mock cannot serve. So this runner splits the suite:
//
//   1. default gateway (real instruments) — everything except @mock-instruments
//   2. mock override gateway — only @mock-instruments
//   3. restore the default gateway, always (even when a phase fails)
//
// Both phases always run, so one failure never hides the other. Exit code is
// non-zero if either phase or the restore fails.
//
// Usage: `npm run test:e2e` (pretest:e2e resets mock state first).
// Debug one phase by hand: `npm run test:e2e:real`, or switch the gateway
// with docker-compose.mock.yml and run `npm run test:e2e:mock-instruments`.

import { spawn } from "node:child_process"
import { once } from "node:events"
import { readdir } from "node:fs/promises"
import { pathToFileURL } from "node:url"

export const MOCK_TAG = "@mock-instruments"

export function playwrightArgs(mockOnly) {
  return ["playwright", "test", mockOnly ? "--grep" : "--grep-invert", MOCK_TAG]
}

export function composeGatewayArgs(mock) {
  return [
    "compose",
    "-f", "docker-compose.yml",
    ...(mock ? ["-f", "docker-compose.mock.yml"] : []),
    "up", "-d", "gateway",
  ]
}

export async function runE2eAll({ run, waitForGateway, log, specFiles, reset }) {
  await waitForGateway()
  log("phase 1/2: real gateway — all specs except @mock-instruments")
  let realCode = 0
  if (specFiles && reset) {
    try {
      // Each spec file gets a clean seed. Leftover portfolios from one file must
      // not push Top10 off the next file's list or slow every later request.
      for (const file of specFiles) {
        log(`reset before ${file}`)
        const resetCode = await reset()
        if (resetCode !== 0) {
          realCode = resetCode || 1
          break
        }
        const code = await run("npx", [...playwrightArgs(false), file])
        if (code !== 0) realCode = code
      }
    } catch (err) {
      log(`real phase aborted: ${err instanceof Error ? err.message : err}`)
      realCode = 1
    }
  } else {
    realCode = await run("npx", playwrightArgs(false))
  }

  let mockCode = 1
  try {
    log("switching gateway to mock upstreams (docker-compose.mock.yml)")
    await run("docker", composeGatewayArgs(true))
    await waitForGateway()
    log("phase 2/2: mock gateway — @mock-instruments only")
    mockCode = await run("npx", playwrightArgs(true))
  } catch (err) {
    log(`mock phase aborted: ${err instanceof Error ? err.message : err}`)
  } finally {
    log("restoring default gateway")
    const restoreCode = await run("docker", composeGatewayArgs(false))
    await waitForGateway()
    if (restoreCode !== 0) {
      log("WARNING: default gateway restore failed — stack left on mock upstreams")
      return 1
    }
  }

  log(`real phase exit ${realCode}, mock phase exit ${mockCode}`)
  return realCode === 0 && mockCode === 0 ? 0 : 1
}

function log(msg) { process.stdout.write(`[e2e-all] ${msg}\n`) }

async function run(cmd, args) {
  const child = spawn(cmd, args, { stdio: "inherit" })
  const [code] = await once(child, "exit")
  return code ?? 1
}

async function waitForGateway() {
  const base = (process.env.PORTFOLIOST_GATEWAY_URL || "http://localhost:8080").replace(/\/$/, "")
  for (let i = 0; i < 30; i++) {
    try {
      // Any HTTP response proves nginx is up (401 without a token is expected).
      await fetch(`${base}/api/auth/me`)
      return
    } catch {}
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error(`gateway did not come up at ${base} — is the compose stack running?`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = await readdir("tests/e2e")
  const specFiles = files
    .filter((file) => file.endsWith(".spec.ts") && file !== "research-dividend-mock.spec.ts")
    .map((file) => `tests/e2e/${file}`)
  const reset = async () => run("bash", ["scripts/reset-mock-state.sh"])
  process.exitCode = await runE2eAll({ run, waitForGateway, log, specFiles, reset })
}
