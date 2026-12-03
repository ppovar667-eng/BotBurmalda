import assert from "node:assert/strict";
import test from "node:test";
import { fixedRewardSchedule, slotIndexForPrize, wheelSlotsFor, type WheelSlot } from "./reward-policy.ts";

const rubleSlots: readonly WheelSlot[] = [
  { id: "rub-5", label: "5", value: 5000, unit: "rub", weight: 0 },
  { id: "rub-20", label: "20", value: 20000, unit: "rub", weight: 0 },
  { id: "rub-50", label: "50", value: 50000, unit: "rub", weight: 0 },
];

function displaySlots(values: readonly number[]): readonly WheelSlot[] {
  return [
    ...values.map((value, index) => ({ id: `coin-${value}-${index}`, label: String(value), value, unit: "coins" as const, weight: value === 0 ? 20 : 10 })),
    ...rubleSlots,
  ];
}

test("ruble sectors are display sectors with zero weight", () => {
  for (const multiplier of [1, 4, 10] as const) {
    const slots = displaySlots(wheelSlotsFor(multiplier));
    assert.deepEqual(slots.filter((slot) => slot.unit === "rub").map((slot) => slot.label), ["5", "20", "50"]);
    assert.ok(slots.filter((slot) => slot.unit === "rub").every((slot) => slot.weight === 0));
  }
});

test("credited prizes stop on coin sectors only", () => {
  for (const multiplier of [1, 4, 10] as const) {
    const slots = displaySlots(wheelSlotsFor(multiplier));
    for (const prize of [0, 100, 400, 500, 700, 1000]) {
      const index = slotIndexForPrize(slots, prize);
      assert.equal(slots[index].unit, "coins");
      assert.ok(slots[index].weight > 0);
    }
  }
});

test("server award schedules remain coin-only", () => {
  assert.deepEqual(fixedRewardSchedule(1, 1, 0), [100, 500, 0]);
  assert.deepEqual(fixedRewardSchedule(1, 4, 2_000_000), [400, 0, 0]);
  assert.deepEqual(fixedRewardSchedule(1, 10, 5_000_000), [0, 0, 0]);
  assert.deepEqual(fixedRewardSchedule(1, 10, 0), [700, 0, 0]);
  assert.deepEqual(fixedRewardSchedule(2, 10, 0), [0, 0, 0]);
});
