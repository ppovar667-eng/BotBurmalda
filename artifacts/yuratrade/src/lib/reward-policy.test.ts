import assert from "node:assert/strict";
import test from "node:test";
import { fixedRewardSchedule, slotIndexForPrize, wheelSlotsFor, type WheelSlot } from "./reward-policy.ts";

const displaySlots = (values: readonly number[]): WheelSlot[] => [
  ...values.map((value, index) => ({ id: `coin-${index}`, label: String(value), value, unit: "coins" as const, weight: 1 })),
  { id: "rub-5", label: "5", value: 5000, unit: "rub", weight: 0 },
  { id: "rub-20", label: "20", value: 20000, unit: "rub", weight: 0 },
  { id: "rub-50", label: "50", value: 50000, unit: "rub", weight: 0 },
];

test("5k, 20k and 50k tier schedules pay the requested coins, then zero", () => {
  assert.deepEqual(fixedRewardSchedule(1, 1), [500, 100, 0]);
  assert.deepEqual(fixedRewardSchedule(1, 4), [400, 100, 0]);
  assert.deepEqual(fixedRewardSchedule(1, 10, 5_000_000), [500, 100, 0]);
  assert.deepEqual(fixedRewardSchedule(2, 10), [0, 0, 0]);
});

test("each tier wheel contains the first and second actual coin prizes", () => {
  assert.ok(wheelSlotsFor(1).includes(500) && wheelSlotsFor(1).includes(100));
  assert.ok(wheelSlotsFor(4).includes(400) && wheelSlotsFor(4).includes(100));
  assert.ok(wheelSlotsFor(10).includes(500) && wheelSlotsFor(10).includes(100));
});

test("ruble sectors never become winning stops", () => {
  for (const multiplier of [1, 4, 10] as const) {
    const slots = displaySlots(wheelSlotsFor(multiplier));
    for (const prize of [0, 100, 400, 500]) {
      const index = slotIndexForPrize(slots, prize);
      assert.equal(slots[index].unit, "coins");
    }
  }
});
