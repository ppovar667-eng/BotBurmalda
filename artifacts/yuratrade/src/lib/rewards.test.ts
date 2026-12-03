import assert from "node:assert/strict";
import test from "node:test";
import { applyRewardSpin, parseRewardState, pickRewardPrize, REWARD_PRIZES, rewardDayKey, RUBLE_WHEEL_SLOTS } from "./rewards.ts";

test("reward state starts empty", () => {
  assert.deepEqual(parseRewardState(null), { points: 0, lastSpinDay: null, history: [] });
});

test("one spin adds only uploaded coin prizes", () => {
  const next = applyRewardSpin(parseRewardState(null), 100, "2026-12-02");
  assert.equal(next.points, 100);
  assert.throws(() => applyRewardSpin(next, 5000, "2026-12-03"), /Invalid reward prize|Ruble prizes/);
});

test("ruble sectors are display-only with zero weight", () => {
  assert.deepEqual(RUBLE_WHEEL_SLOTS.map((slot) => [slot.value, slot.unit, slot.weight]), [
    [5000, "rub", 0], [20000, "rub", 0], [50000, "rub", 0],
  ]);
});

test("random selection never returns ruble prizes", () => {
  assert.deepEqual(REWARD_PRIZES, [0, 100, 500, 1000]);
  for (let i = 0; i < 100; i++) {
    assert.ok((REWARD_PRIZES as readonly number[]).includes(pickRewardPrize()));
  }
});
