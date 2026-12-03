import assert from "node:assert/strict";
import test from "node:test";
import { targetWheelIndex } from "./reward-ui-policy.ts";

test("server coin prize always maps to a coin sector, never a ruble sector", () => {
  const slots = [
    { value: 100, unit: "coins" as const, weight: 10 },
    { value: 500, unit: "coins" as const, weight: 10 },
    { value: 5000, unit: "rub" as const, weight: 0 },
    { value: 20000, unit: "rub" as const, weight: 0 },
  ];
  assert.equal(targetWheelIndex(slots, 500), 1);
  assert.equal(slots[targetWheelIndex(slots, 500)].unit, "coins");
});
