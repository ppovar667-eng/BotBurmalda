import assert from "node:assert/strict";
import test from "node:test";
import { awardRewardSpin, observeRewardSnapshot, rewardAvailability, wheelSlotsFor, REWARD_COIN_CAP, fixedRewardSchedule } from "./reward-policy.ts";

const now = Date.UTC(2026, 11, 2, 12);

function eligible() {
  const baseline = observeRewardSnapshot(null, { totalUsdCents: 100_000, firstDepositEarliest: null }, 100, now);
  return observeRewardSnapshot(baseline, { totalUsdCents: 105_000, firstDepositEarliest: null }, 100, now + 1000);
}

test("wheel UI contains zero-weight ruble sectors for every multiplier", () => {
  for (const multiplier of [1, 4, 10] as const) {
    const slots = wheelSlotsFor(multiplier);
    assert.equal(slots.filter((slot) => slot.unit === "rub").length, 3);
    for (const slot of slots.filter((slot) => slot.unit === "rub")) {
      assert.equal(slot.weight, 0);
      assert.ok([5000, 20000, 50000].includes(slot.value));
    }
  }
});

test("server schedules and awarded balances remain coin-only and capped", () => {
  for (const [multiplier, recent] of [[1, 0], [4, 2_000_000], [10, 5_000_000], [10, 0]] as const) {
    const schedule = fixedRewardSchedule(1, multiplier, recent);
    assert.ok(schedule.every((prize) => prize >= 0 && prize <= REWARD_COIN_CAP));
    assert.ok(schedule.every((prize) => ![5000, 20000, 50000].includes(prize)));
  }
  let account = eligible();
  for (let i = 0; i < 3; i++) {
    account = awardRewardSpin(account, now + i * 86_400_000 + 1000);
    assert.ok(account.points <= REWARD_COIN_CAP);
    assert.ok(![5000, 20000, 50000].includes(account.history[0].prize));
  }
  assert.deepEqual(rewardAvailability(account, now + 2000).wheelSlots.filter((slot) => slot.unit === "rub").map((slot) => slot.value), [5000, 20000, 50000]);
});
