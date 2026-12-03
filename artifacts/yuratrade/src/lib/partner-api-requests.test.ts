import assert from "node:assert/strict";
import test from "node:test";
import { createPartnerRequestCoordinator } from "./partner-api-requests.ts";

test("parallel checks for the same account share one request and fresh result", async () => {
  let calls = 0;
  let now = 0;
  const coordinator = createPartnerRequestCoordinator<number>({
    now: () => now, sleep: async (ms) => { now += ms; },
  });
  const load = async () => ++calls;
  assert.deepEqual(await Promise.all([
    coordinator.read("account-a", load, "background"),
    coordinator.read("account-a", load),
  ]), [1, 1]);
  assert.equal(coordinator.hasFresh("account-a"), true);
  assert.equal(await coordinator.read("account-a", load), 1);
  now += 30_001;
  assert.equal(coordinator.hasFresh("account-a"), false);
  assert.equal(await coordinator.read("account-a", load), 2);
  assert.equal(calls, 2);
});

test("provider failures never grant access or enter the success cache", async () => {
  const coordinator = createPartnerRequestCoordinator<boolean>({ intervalMs: 0 });
  await assert.rejects(coordinator.read("account-a", async () => {
    throw new Error("provider unavailable");
  }), /provider unavailable/);
  assert.equal(await coordinator.read("account-a", async () => false), false);
  // Results must not leak between accounts.
  assert.equal(await coordinator.read("account-b", async () => true), true);
});

test("foreground verification overtakes queued polls and requests are spaced", async () => {
  let now = 0;
  const starts: Array<[string, number]> = [];
  let finishFirst!: () => void;
  const firstPending = new Promise<void>((resolve) => { finishFirst = resolve; });
  const coordinator = createPartnerRequestCoordinator<string>({
    now: () => now,
    sleep: async (ms) => { now += ms; },
  });
  const load = (id: string) => async () => {
    starts.push([id, now]);
    if (id === "first") await firstPending;
    return id;
  };
  const first = coordinator.read("first", load("first"), "background");
  await Promise.resolve();
  const poll = coordinator.read("poll", load("poll"), "background");
  const login = coordinator.read("login", load("login"));
  finishFirst();
  await Promise.all([first, poll, login]);
  assert.deepEqual(starts.map(([id]) => id), ["first", "login", "poll"]);
  assert.ok(starts[1][1] - starts[0][1] >= 1_500);
  assert.ok(starts[2][1] - starts[1][1] >= 1_500);
});

test("a foreground duplicate promotes its existing background request", async () => {
  const starts: string[] = [];
  const coordinator = createPartnerRequestCoordinator<string>({ intervalMs: 0 });
  const load = (id: string) => async () => { starts.push(id); return id; };
  const first = coordinator.read("poll", load("poll"), "background");
  const second = coordinator.read("login", load("login"), "background");
  const promoted = coordinator.read("login", load("should-not-run"));
  assert.equal(second, promoted);
  await Promise.all([first, second, promoted]);
  assert.deepEqual(starts, ["login", "poll"]);
});
