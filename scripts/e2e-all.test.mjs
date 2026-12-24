import { test } from "node:test"
import assert from "node:assert/strict"
import { composeGatewayArgs, playwrightArgs, runE2eAll } from "./e2e-all.mjs"

test("playwrightArgs splits on the @mock-instruments tag", () => {
  assert.deepEqual(playwrightArgs(false), ["playwright", "test", "--grep-invert", "@mock-instruments"])
  assert.deepEqual(playwrightArgs(true), ["playwright", "test", "--grep", "@mock-instruments"])
})

test("composeGatewayArgs adds the mock override only for the mock phase", () => {
  assert.deepEqual(composeGatewayArgs(false), ["compose", "-f", "docker-compose.yml", "up", "-d", "gateway"])
  assert.deepEqual(composeGatewayArgs(true), [
    "compose", "-f", "docker-compose.yml", "-f", "docker-compose.mock.yml", "up", "-d", "gateway",
  ])
})

function harness({ realCode = 0, mockCode = 0, switchThrows = false, restoreCode = 0 } = {}) {
  const calls = []
  const run = async (cmd, args) => {
    calls.push([cmd, ...args])
    if (cmd === "npx" && args.includes("--grep-invert")) return realCode
    if (cmd === "npx") return mockCode
    if (args.includes("docker-compose.mock.yml") && switchThrows) throw new Error("compose boom")
    if (args.includes("docker-compose.mock.yml")) return 0
    return restoreCode
  }
  return { calls, run, waitForGateway: async () => {}, log: () => {} }
}

test("green run: real phase, mock switch, mock phase, restore — in order", async () => {
  const h = harness()
  assert.equal(await runE2eAll(h), 0)
  assert.deepEqual(h.calls, [
    ["npx", "playwright", "test", "--grep-invert", "@mock-instruments"],
    ["docker", "compose", "-f", "docker-compose.yml", "-f", "docker-compose.mock.yml", "up", "-d", "gateway"],
    ["npx", "playwright", "test", "--grep", "@mock-instruments"],
    ["docker", "compose", "-f", "docker-compose.yml", "up", "-d", "gateway"],
  ])
})

test("real-phase failure still runs the mock phase and restores, exit 1", async () => {
  const h = harness({ realCode: 1 })
  assert.equal(await runE2eAll(h), 1)
  assert.equal(h.calls.length, 4)
  assert.deepEqual(h.calls.at(-1), ["docker", "compose", "-f", "docker-compose.yml", "up", "-d", "gateway"])
})

test("mock-phase failure exits 1 after restoring", async () => {
  const h = harness({ mockCode: 2 })
  assert.equal(await runE2eAll(h), 1)
  assert.equal(h.calls.length, 4)
})

test("gateway switch failure still restores the default gateway", async () => {
  const h = harness({ switchThrows: true })
  assert.equal(await runE2eAll(h), 1)
  assert.deepEqual(h.calls, [
    ["npx", "playwright", "test", "--grep-invert", "@mock-instruments"],
    ["docker", "compose", "-f", "docker-compose.yml", "-f", "docker-compose.mock.yml", "up", "-d", "gateway"],
    ["docker", "compose", "-f", "docker-compose.yml", "up", "-d", "gateway"],
  ])
})

test("restore failure exits 1 even when both phases pass", async () => {
  const h = harness({ restoreCode: 1 })
  assert.equal(await runE2eAll(h), 1)
})

test("per-spec mode resets before every real spec file", async () => {
  const calls = []
  const run = async (cmd, args) => {
    calls.push([cmd, ...args])
    return 0
  }
  const reset = async () => {
    calls.push(["reset"])
    return 0
  }
  const code = await runE2eAll({
    run,
    waitForGateway: async () => {},
    log: () => {},
    specFiles: ["tests/e2e/a.spec.ts", "tests/e2e/b.spec.ts"],
    reset,
  })
  assert.equal(code, 0)
  assert.deepEqual(calls.slice(0, 4), [
    ["reset"],
    ["npx", "playwright", "test", "--grep-invert", "@mock-instruments", "tests/e2e/a.spec.ts"],
    ["reset"],
    ["npx", "playwright", "test", "--grep-invert", "@mock-instruments", "tests/e2e/b.spec.ts"],
  ])
})
