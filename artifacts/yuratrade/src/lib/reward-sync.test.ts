import assert from "node:assert/strict";
import test from "node:test";
import { syncRewardDeposits } from "./reward-sync.ts";
import type { RewardAccount } from "./reward-policy.ts";

const now = Date.UTC(2026, 11, 2, 12);
function account(observedAt = now): RewardAccount {
  return { totalUsdCents: 10_000, observedAt, consumedUsdCents: 0, deposits: [],
    access: null, points: 600, rewardCycle: 1, lastSpinAt: null, history: [] };
}

test("recent verified deposits use the bounded cache without additional API requests", async () => {
  const result = await syncRewardDeposits("123456789", {
    now: () => now + 29_999,
    load: async () => ({ state: account() }),
    check: async () => { throw new Error("Should not call the provider"); },
  }, true);
  assert.equal(result.account.points, 600);
  assert.equal(result.checkUnavailable, false);
});

test("expired cache requires a newly persisted observation for the same account", async () => {
  let saved = { state: account(now - 60_000) };
  const result = await syncRewardDeposits("123456789", {
    now: () => now,
    load: async id => { assert.equal(id, "123456789"); return saved; },
    check: async id => { assert.equal(id, "123456789"); saved = { state: account() }; return { registered: true }; },
  }, true);
  assert.equal(result.account.observedAt, now);
  assert.equal(result.checkUnavailable, false);
});

test("API outage preserves the visible balance but strictly prevents a spin", async () => {
  const deps = {
    now: () => now, load: async () => ({ state: account(now - 60_000) }),
    check: async () => { throw new Error("Provider timeout"); },
  };
  const result = await syncRewardDeposits("123456789", deps);
  assert.equal(result.account.points, 600);
  assert.equal(result.checkUnavailable, true);
  await assert.rejects(syncRewardDeposits("123456789", deps, true), /timeout/);
});

test("missing observation, disappeared registration and stale persistence never grant confirmation", async () => {
  for (const registered of [true, false]) {
    const deps = {
      now: () => now, load: async () => ({ state: account(now - 60_000) }),
      check: async () => ({ registered }),
    };
    assert.equal((await syncRewardDeposits("123456789", deps)).checkUnavailable, true);
    await assert.rejects(syncRewardDeposits("123456789", deps, true));
  }
  await assert.rejects(syncRewardDeposits("123456789", {
    now: () => now, load: async () => null, check: async () => ({ registered: true }),
  }));
});

test("a future-dated observation cannot suppress a real provider check", async () => {
  let calls = 0;
  const result = await syncRewardDeposits("123456789", {
    now: () => now, load: async () => ({ state: account(now + 60_000) }),
    check: async () => { calls++; return { registered: true }; },
  });
  assert.equal(calls, 1);
  assert.equal(result.checkUnavailable, false);
});
