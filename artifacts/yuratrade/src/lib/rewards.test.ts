import assert from "node:assert/strict";
import test from "node:test";
import {
  applyRewardSpin,
  parseRewardState,
  pickRewardPrize,
  REWARD_PRIZES,
  rewardDayKey,
} from "./rewards.ts";

test("reward state starts empty and preserves the uploaded format", () => {
  assert.deepEqual(parseRewardState(null), { points: 0, lastSpinDay: null, history: [] });
  const old = { points: 5000, lastSpinDay: "2026-12-01", history: [{ day: "2026-12-01", prize: 5000 }] };
  assert.deepEqual(parseRewardState(JSON.stringify(old)), old);
});

test("rewards reject corrupted balances and history instead of resetting them", () => {
  for (const raw of ["invalid", "null", '{"points":-1,"lastSpinDay":null,"history":[]}', '{"points":0,"history":[]}', '{"points":0,"lastSpinDay":null,"history":[null]}']) {
    assert.throws(() => parseRewardState(raw));
  }
});

test("one spin adds points and cannot be repeated on the same day", () => {
  const next = applyRewardSpin(parseRewardState(null), 5000, "2026-12-02");
  assert.equal(next.points, 5000);
  assert.deepEqual(next.history, [{ day: "2026-12-02", prize: 5000 }]);
  assert.throws(() => applyRewardSpin(next, 100, "2026-12-02"), /Already spun/);
  const tomorrow = applyRewardSpin(next, 100, "2026-12-03");
  assert.equal(tomorrow.points, 5100);
  assert.deepEqual(parseRewardState(JSON.stringify(tomorrow)), tomorrow);
});

test("zero points consumes the daily spin and history is capped at ten", () => {
  let state = parseRewardState(null);
  for (let i = 1; i <= 12; i++) state = applyRewardSpin(state, 0, `2026-12-${String(i).padStart(2, "0")}`);
  assert.equal(state.points, 0);
  assert.equal(state.history.length, 10);
  assert.equal(state.lastSpinDay, "2026-12-12");
  assert.throws(() => applyRewardSpin(state, 0, "2026-12-12"));
  assert.throws(() => applyRewardSpin(state, 42, "2026-12-13"), /Invalid reward prize/);
});

test("reward day uses the local date and random selection only returns uploaded prizes", () => {
  assert.equal(rewardDayKey(new Date(2026, 0, 2, 0, 1)), "2026-01-02");
  assert.deepEqual(REWARD_PRIZES, [0, 5000, 20000, 50000, 100, 500, 1000]);
  for (let i = 0; i < 100; i++) {
    assert.ok((REWARD_PRIZES as readonly number[]).includes(pickRewardPrize()));
  }
});
