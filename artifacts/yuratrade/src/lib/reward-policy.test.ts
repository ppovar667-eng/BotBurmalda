import assert from "node:assert/strict";
import test from "node:test";
import {
  awardRewardSpin, firstDepositEarliest, observeRewardSnapshot, parseRewardSnapshot,
  REWARD_ACCESS_MS, REWARD_DAY_MS, REWARD_COIN_CAP, rewardAvailability, fixedRewardSchedule, wheelSlotsFor,
} from "./reward-policy.ts";
import { parseCbrUsdRate } from "./reward-fx.server.ts";

const now = Date.UTC(2026, 11, 2, 12);
const baseline = () => observeRewardSnapshot(null,
  { totalUsdCents: 100_000, firstDepositEarliest: null }, 100, now);
const eligible = (usdCents = 5000) => observeRewardSnapshot(baseline(),
  { totalUsdCents: 100_000 + usdCents, firstDepositEarliest: null }, 100, now + 1000);

test("fixed schedules and fortune-wheel sectors match the tier", () => {
  // Low tier (5k–20k): 100 / 500 / 0
  assert.deepEqual(fixedRewardSchedule(1, 1), [100, 500, 0]);
  // Mid tier (20k–50k): 400 / 0 / 0
  assert.deepEqual(fixedRewardSchedule(1, 4), [400, 0, 0]);
  // High tier with real deposits ≥50k → zeros; admin-style (recent=0) keeps 700
  assert.deepEqual(fixedRewardSchedule(1, 10, 5_000_000), [0, 0, 0]);
  assert.deepEqual(fixedRewardSchedule(1, 10, 0), [700, 0, 0]);
  assert.deepEqual(fixedRewardSchedule(2, 10), [0, 0, 0]);
  assert.deepEqual(fixedRewardSchedule(1000, 1), [0, 0, 0]);
  assert.deepEqual(wheelSlotsFor(1), [100, 50, 500, 1000, 0]);
  assert.deepEqual(wheelSlotsFor(4), [400, 500, 1000, 10_000, 0]);
  assert.deepEqual(wheelSlotsFor(10), [700, 25_000, 55_000, 0]);
});

test("lifetime totals are only a baseline, never invented recent deposits", () => {
  const account = baseline();
  assert.equal(account.totalUsdCents, 100_000);
  assert.equal(account.deposits.length, 0);
  assert.equal(rewardAvailability(account, now).canSpin, false);
  const unchanged = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents, firstDepositEarliest: null }, 100, now + 1000);
  assert.equal(rewardAvailability(unchanged, now + 1000).canSpin, false);
});

test("recent first-deposit date permits initial access, old/unknown/future dates do not", () => {
  for (const first of [null, now - REWARD_ACCESS_MS, now + 1000]) {
    const account = observeRewardSnapshot(null, { totalUsdCents: 5000, firstDepositEarliest: first }, 100, now);
    assert.equal(rewardAvailability(account, now).active, false);
  }
  const account = observeRewardSnapshot(null,
    { totalUsdCents: 5000, firstDepositEarliest: now - REWARD_DAY_MS }, 100, now);
  assert.equal(account.access?.until, now + 2 * REWARD_DAY_MS);
  assert.equal(rewardAvailability(account, now).active, true);
});

test("new deposits aggregate within three days and apply inclusive ×1, ×4 and ×10 tiers", () => {
  assert.equal(eligible(4999).access, null);
  for (const [amount, multiplier, expectedFirst] of [
    [5000, 1, 100],
    [19999, 1, 100],
    [20000, 4, 400],
    [49999, 4, 400],
    [50000, 10, 0],
    [125000, 10, 0],
  ] as const) {
    const account = eligible(amount);
    assert.equal(account.access?.multiplier, multiplier);
    assert.equal(account.rewardCycle, 1);
    assert.equal(account.access?.until, now + REWARD_ACCESS_MS);
    const spun = awardRewardSpin(account, now + 1000);
    const schedule = fixedRewardSchedule(1, multiplier as 1 | 4 | 10, amount * 100); // approximate recent in kopecks via usd*rate
    // For the test helper the recent is driven by the usdCents * rate (100)
    assert.deepEqual(rewardAvailability(account, now + 1000).cycleRewards, 
      fixedRewardSchedule(1, multiplier as 1 | 4 | 10, recentDepositsApprox(account)));
    assert.deepEqual(rewardAvailability(account, now + 1000).wheelSlots, wheelSlotsFor(multiplier as 1 | 4 | 10));
    assert.equal(spun.points, expectedFirst);
    assert.equal(spun.history[0].basePrize, expectedFirst);
    assert.equal(spun.history[0].multiplier, multiplier);
  }
  let account = observeRewardSnapshot(baseline(),
    { totalUsdCents: 102_000, firstDepositEarliest: null }, 100, now + 1000);
  assert.equal(account.access, null);
  account = observeRewardSnapshot(account,
    { totalUsdCents: 105_000, firstDepositEarliest: null }, 100, now + 2000);
  assert.equal(account.access?.multiplier, 1);
});

// Helper only for the test above (mirrors internal recent)
function recentDepositsApprox(account: ReturnType<typeof eligible>): number {
  return account.deposits.reduce((s, d) => s + d.rubKopecks, 0);
}

test("one spin per 24 hours, zero consumes a spin, at most three per access period", () => {
  let account = awardRewardSpin(eligible(), now + 1000);
  assert.equal(account.points, 100);
  assert.throws(() => awardRewardSpin(account, now + REWARD_DAY_MS), /not available/);
  account = awardRewardSpin(account, now + REWARD_DAY_MS + 1000);
  assert.equal(account.history[0].prize, 500);
  assert.equal(account.points, 600);
  assert.equal(rewardAvailability(account, now + REWARD_DAY_MS + 1000).canSpin, false);
  account = awardRewardSpin(account, now + 2 * REWARD_DAY_MS + 1000);
  assert.equal(account.access?.spins, 3);
  assert.equal(account.points, 600);
  assert.equal(account.history.length, 3);
  assert.throws(() => awardRewardSpin(account, now + 2.5 * REWARD_DAY_MS));
  assert.equal(rewardAvailability(account, now + REWARD_ACCESS_MS).active, false);
});

test("access does not extend or renew on recheck without a NEW qualifying deposit", () => {
  const start = eligible();
  let account = observeRewardSnapshot(start,
    { totalUsdCents: start.totalUsdCents, firstDepositEarliest: null }, 100, now + 2 * REWARD_DAY_MS);
  assert.equal(account.access?.until, start.access?.until);
  assert.equal(account.rewardCycle, 1);
  account = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents, firstDepositEarliest: null }, 100, now + 3 * REWARD_DAY_MS);
  assert.equal(rewardAvailability(account, now + 3 * REWARD_DAY_MS).active, false);
  account = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents + 5000, firstDepositEarliest: null }, 100, now + 3 * REWARD_DAY_MS + 1000);
  assert.equal(rewardAvailability(account, now + 3 * REWARD_DAY_MS + 1000).active, true);
  assert.equal(account.access?.until, now + 6 * REWARD_DAY_MS);
  assert.equal(account.rewardCycle, 2);
});

test("larger top-ups upgrade only future prizes without resetting cooldown, expiry or used slots", () => {
  const spun = awardRewardSpin(eligible(), now + 1000);
  const upgraded = observeRewardSnapshot(spun,
    { totalUsdCents: 120_000, firstDepositEarliest: null }, 100, now + 2000);
  assert.equal(upgraded.access?.multiplier, 4);
  assert.equal(upgraded.rewardCycle, 1);
  assert.equal(upgraded.access?.until, spun.access?.until);
  assert.equal(upgraded.access?.spins, 1);
  assert.equal(upgraded.lastSpinAt, spun.lastSpinAt);
  assert.equal(rewardAvailability(upgraded, now + 2000).canSpin, false);
  assert.equal(upgraded.points, 100);
  assert.equal(upgraded.history[0].prize, 100);
  const second = awardRewardSpin(upgraded, now + REWARD_DAY_MS + 1000);
  const third = awardRewardSpin(second, now + 2 * REWARD_DAY_MS + 1000);
  assert.equal(second.history[0].prize, 0);
  assert.equal(third.history[0].prize, 0);
  assert.equal(third.points, 100);
});

test("first access pays the tier schedule; every later access pays zero", () => {
  let account = eligible();
  const results: number[][] = [];
  for (let cycle = 0; cycle < 8; cycle++) {
    const start = now + cycle * REWARD_ACCESS_MS;
    if (cycle > 0) {
      account = observeRewardSnapshot(account,
        { totalUsdCents: account.totalUsdCents, firstDepositEarliest: null }, 100, start);
      account = observeRewardSnapshot(account,
        { totalUsdCents: account.totalUsdCents + 5000, firstDepositEarliest: null }, 100, start + 1000);
    }
    const prizes: number[] = [];
    for (let slot = 0; slot < 3; slot++) {
      const before = rewardAvailability(account, start + slot * REWARD_DAY_MS + 1000);
      assert.equal(before.nextPrize, fixedRewardSchedule(cycle + 1, 1)[slot]);
      account = awardRewardSpin(account, start + slot * REWARD_DAY_MS + 1000);
      prizes.push(account.history[0].prize);
      account = JSON.parse(JSON.stringify(account));
    }
    results.push(prizes);
  }
  assert.deepEqual(results[0], [100, 500, 0]);
  assert.ok(results.slice(1).every((prizes) => prizes.every((prize) => prize === 0)));
  assert.equal(account.points, 600);
  assert.equal(account.rewardCycle, 3);
  assert.equal(account.history.length, 10);
});

test("missed spins are not transferred to the next newly unlocked cycle", () => {
  let account = eligible();
  account = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents, firstDepositEarliest: null }, 100, now + REWARD_ACCESS_MS);
  account = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents + 5000, firstDepositEarliest: null }, 100, now + REWARD_ACCESS_MS + 1000);
  assert.equal(account.rewardCycle, 2);
  account = awardRewardSpin(account, now + REWARD_ACCESS_MS + 1000);
  assert.equal(account.points, 0);
});

test("legacy balances, history and used slots survive without restoring a first-spin award", () => {
  const legacy = eligible();
  delete legacy.rewardCycle;
  legacy.points = 50_000;
  legacy.access!.spins = 1;
  legacy.access!.multiplier = 10;
  legacy.lastSpinAt = now + 1000;
  legacy.history = [{ at: now + 1000, basePrize: 5000, prize: 50_000, multiplier: 10 }];
  assert.equal(rewardAvailability(legacy, now + REWARD_DAY_MS + 1000).multiplier, 10);
  const spun = awardRewardSpin(legacy, now + REWARD_DAY_MS + 1000);
  assert.equal(spun.points, 50_000);
  assert.equal(spun.history[0].prize, 0);
  assert.deepEqual(spun.history[1], legacy.history[0]);
  assert.equal(spun.rewardCycle, 1);
  assert.equal(spun.access!.multiplier, 10);
});

test("cached accounts created under the old ×1 policy get the correct tier before awarding", () => {
  const account = eligible(20000);
  account.access!.multiplier = 1;
  assert.equal(rewardAvailability(account, now + 1000).multiplier, 4);
  const spun = awardRewardSpin(account, now + 1000);
  assert.equal(spun.history[0].prize, 400);
  assert.equal(spun.access!.multiplier, 4);
});

test("an expired high tier does not carry into a later 5,000-ruble grant", () => {
  let account = awardRewardSpin(eligible(50000), now + 1000);
  account = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents, firstDepositEarliest: null }, 100, now + REWARD_ACCESS_MS);
  assert.equal(rewardAvailability(account, now + REWARD_ACCESS_MS).active, false);
  account = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents + 5000, firstDepositEarliest: null }, 100, now + REWARD_ACCESS_MS + 1000);
  assert.equal(account.rewardCycle, 2);
  assert.equal(account.access!.multiplier, 1);
  const spun = awardRewardSpin(account, now + REWARD_ACCESS_MS + 1000);
  assert.equal(spun.history[0].prize, 0);
  // Previous high-tier award was 0 under new rules, so points stay 0
  assert.equal(spun.points, 0);
});

test("every multiplier stays below the exchange threshold across all future access periods", () => {
  for (const [amount, multiplier] of [[20000, 4], [50000, 10]]) {
    let account = eligible(amount);
    for (let cycle = 0; cycle < 4; cycle++) {
      const start = now + cycle * REWARD_ACCESS_MS;
      if (cycle) {
        account = observeRewardSnapshot(account,
          { totalUsdCents: account.totalUsdCents, firstDepositEarliest: null }, 100, start);
        account = observeRewardSnapshot(account,
          { totalUsdCents: account.totalUsdCents + amount, firstDepositEarliest: null }, 100, start + 1000);
      }
      for (let slot = 0; slot < 3; slot++) {
        account = awardRewardSpin(account, start + slot * REWARD_DAY_MS + 1000);
        const recent = account.deposits.reduce((s, d) => s + d.rubKopecks, 0);
        assert.equal(account.history[0].basePrize, fixedRewardSchedule(cycle + 1, multiplier as 1 | 4 | 10, recent)[slot]);
        assert.ok(account.history[0].prize <= account.history[0].basePrize);
        assert.ok(account.points <= REWARD_COIN_CAP);
        assert.ok(account.points < 1000);
      }
    }
    // Under new rules high tier pays 0; mid tier pays 400 on first cycle only
    assert.equal(account.points, multiplier === 10 ? 0 : 400);
  }
});

test("the lifetime cap survives a later balance decrease and never deletes old balances", () => {
  const at = now + REWARD_DAY_MS + 1000;
  // High tier now awards 0, so use a mid-tier path to reach the cap via multiple cycles is not possible;
  // instead seed a high earned balance and verify the cap still blocks further awards.
  const earned = awardRewardSpin(eligible(20000), now + 1000);
  assert.equal(earned.points, 400);
  earned.earnedCoins = 700;
  earned.points = 700;
  const again = awardRewardSpin(earned, at);
  assert.equal(again.points, 700);
  assert.equal(again.earnedCoins, 700);
  assert.equal(again.history[0].prize, 0);
  const legacy = eligible(20000);
  legacy.points = 5000;
  const saved = awardRewardSpin(legacy, now + 1000);
  assert.equal(saved.points, 5000);
  assert.equal(saved.history[0].prize, 0);
  assert.equal(saved.earnedCoins, 5000);
});

test("wheel sectors show capped future awards and the actual previously credited prize", () => {
  const high = eligible(50000);
  assert.deepEqual(rewardAvailability(high, now + 1000).cycleRewards, [0, 0, 0]);
  assert.deepEqual(rewardAvailability(high, now + 1000).wheelSlots, [700, 25_000, 55_000, 0]);
  const earned = awardRewardSpin(high, now + 1000);
  const state = rewardAvailability(earned, now + 1000);
  assert.deepEqual(state.cycleRewards, [0, 0, 0]);
  assert.deepEqual(state.wheelSlots, [700, 25_000, 55_000, 0]);
  assert.equal(state.capReached, false); // no coins earned
  assert.equal(state.remainingCoins, 700);
  assert.equal(state.coinCap, 700);
  const first = awardRewardSpin(eligible(), now + 1000);
  const upgraded = observeRewardSnapshot(first,
    { totalUsdCents: 150_000, firstDepositEarliest: null }, 100, now + 2000);
  assert.deepEqual(rewardAvailability(upgraded, now + 2000).cycleRewards, [100, 0, 0]);
});

test("sparse observations cannot fabricate a deposit inside the last three days", () => {
  const account = observeRewardSnapshot(baseline(),
    { totalUsdCents: 200_000, firstDepositEarliest: null }, 100, now + 4 * REWARD_DAY_MS);
  assert.equal(account.access, null);
  assert.equal(account.deposits.length, 0);
});

test("a proven recent first deposit unlocks access after an old zero-deposit baseline", () => {
  const old = observeRewardSnapshot(null, { totalUsdCents: 0, firstDepositEarliest: null }, 100, now - 10 * REWARD_DAY_MS);
  const updated = observeRewardSnapshot(old, {
    totalUsdCents: 5000, firstDepositEarliest: now - REWARD_DAY_MS,
  }, 100, now);
  assert.equal(rewardAvailability(updated, now).active, true);
  assert.equal(updated.access?.until, now + 2 * REWARD_DAY_MS);
  assert.equal(updated.deposits[0].from, now - REWARD_DAY_MS);
});
test("decreasing totals fail closed and out-of-order responses cannot double-count", () => {
  const start = eligible();
  assert.throws(() => observeRewardSnapshot(start,
    { totalUsdCents: 0, firstDepositEarliest: null }, 100, now + 2000), /decreased/);
  assert.equal(observeRewardSnapshot(start,
    { totalUsdCents: 200_000, firstDepositEarliest: null }, 100, now), start);
  assert.throws(() => observeRewardSnapshot(start,
    { totalUsdCents: 200_000, firstDepositEarliest: null }, NaN, now + 2000));
});

test("provider parser requires matching identity, explicit deposit sum, and valid count", () => {
  const payload = { uid: "123456789", sum_deposits: "50.00", count_deposits: 1, date_ftd: "2026-12-02 12:00:00", balance: 99_999 };
  assert.equal(parseRewardSnapshot(payload, "123456789").totalUsdCents, 5000);
  for (const invalid of [{ ...payload, uid: "987654321" }, { ...payload, sum_deposits: undefined }, { ...payload, count_deposits: 0 }, { ...payload, sum_deposits: -1 }]) {
    assert.throws(() => parseRewardSnapshot(invalid, "123456789"));
  }
  assert.equal(firstDepositEarliest("2026-02-31"), null);
  assert.equal(firstDepositEarliest("2026-12-02 12:00:00"), Date.UTC(2026, 11, 2) - 14 * 3_600_000);
});

test("CBR parser handles comma decimals and nominal, without a made-up fallback", () => {
  assert.deepEqual(parseCbrUsdRate('<ValCurs Date="02.12.2026"><Valute><CharCode>USD</CharCode><Nominal>1</Nominal><Value>79,5501</Value></Valute></ValCurs>'), { rate: 79.5501, date: "02.12.2026" });
  assert.throws(() => parseCbrUsdRate("<html>unavailable</html>"));
});
