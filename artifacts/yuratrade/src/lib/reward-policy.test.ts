import assert from "node:assert/strict";
import test from "node:test";
import {
  awardRewardSpin, firstDepositEarliest, observeRewardSnapshot, parseRewardSnapshot,
  REWARD_ACCESS_MS, REWARD_DAY_MS, rewardAvailability, rewardMultiplier,
} from "./reward-policy.ts";
import { parseCbrUsdRate } from "./reward-fx.server.ts";

const now = Date.UTC(2026, 11, 2, 12);
const baseline = () => observeRewardSnapshot(null,
  { totalUsdCents: 100_000, firstDepositEarliest: null }, 100, now);
const eligible = (usdCents = 5000) => observeRewardSnapshot(baseline(),
  { totalUsdCents: 100_000 + usdCents, firstDepositEarliest: null }, 100, now + 1000);

test("wheel tiers have exact ruble boundaries", () => {
  assert.deepEqual([499999, 500000, 1999999, 2000000, 4999999, 5000000]
    .map(rewardMultiplier), [0, 1, 1, 4, 4, 10]);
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

test("new deposits aggregate within three days and award x1/x4/x10", () => {
  for (const [amount, multiplier] of [[5000, 1], [20000, 4], [50000, 10]]) {
    const account = eligible(amount);
    assert.equal(account.access?.multiplier, multiplier);
    assert.equal(account.access?.until, now + REWARD_ACCESS_MS);
    const spun = awardRewardSpin(account, 500, now + 1000);
    assert.equal(spun.points, 500 * multiplier);
    assert.equal(spun.history[0].multiplier, multiplier);
  }
  let account = observeRewardSnapshot(baseline(),
    { totalUsdCents: 102_000, firstDepositEarliest: null }, 100, now + 1000);
  assert.equal(account.access, null);
  account = observeRewardSnapshot(account,
    { totalUsdCents: 105_000, firstDepositEarliest: null }, 100, now + 2000);
  assert.equal(account.access?.multiplier, 1);
});

test("one spin per 24 hours, zero consumes a spin, at most three per access period", () => {
  let account = awardRewardSpin(eligible(), 0, now + 1000);
  assert.equal(account.points, 0);
  assert.throws(() => awardRewardSpin(account, 100, now + REWARD_DAY_MS), /not available/);
  account = awardRewardSpin(account, 100, now + REWARD_DAY_MS + 1000);
  account = awardRewardSpin(account, 100, now + 2 * REWARD_DAY_MS + 1000);
  assert.equal(account.access?.spins, 3);
  assert.equal(account.points, 200);
  assert.equal(account.history.length, 3);
  assert.throws(() => awardRewardSpin(account, 100, now + 2.5 * REWARD_DAY_MS));
  assert.equal(rewardAvailability(account, now + REWARD_ACCESS_MS).active, false);
});

test("access does not extend or renew on recheck without a NEW qualifying deposit", () => {
  const start = eligible();
  let account = observeRewardSnapshot(start,
    { totalUsdCents: start.totalUsdCents, firstDepositEarliest: null }, 100, now + 2 * REWARD_DAY_MS);
  assert.equal(account.access?.until, start.access?.until);
  account = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents, firstDepositEarliest: null }, 100, now + 3 * REWARD_DAY_MS);
  assert.equal(rewardAvailability(account, now + 3 * REWARD_DAY_MS).active, false);
  account = observeRewardSnapshot(account,
    { totalUsdCents: account.totalUsdCents + 5000, firstDepositEarliest: null }, 100, now + 3 * REWARD_DAY_MS + 1000);
  assert.equal(rewardAvailability(account, now + 3 * REWARD_DAY_MS + 1000).active, true);
  assert.equal(account.access?.until, now + 6 * REWARD_DAY_MS);
});

test("upgrade does not reset cooldown, expiry or spin count", () => {
  const spun = awardRewardSpin(eligible(), 500, now + 1000);
  const upgraded = observeRewardSnapshot(spun,
    { totalUsdCents: 120_000, firstDepositEarliest: null }, 100, now + 2000);
  assert.equal(upgraded.access?.multiplier, 4);
  assert.equal(upgraded.access?.until, spun.access?.until);
  assert.equal(upgraded.access?.spins, 1);
  assert.equal(upgraded.lastSpinAt, spun.lastSpinAt);
  assert.equal(rewardAvailability(upgraded, now + 2000).canSpin, false);
});

test("sparse observations cannot fabricate a deposit inside the last three days", () => {
  const account = observeRewardSnapshot(baseline(),
    { totalUsdCents: 200_000, firstDepositEarliest: null }, 100, now + 4 * REWARD_DAY_MS);
  assert.equal(account.access, null);
  assert.equal(account.deposits.length, 0);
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
