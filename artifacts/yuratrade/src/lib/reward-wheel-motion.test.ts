import assert from "node:assert/strict";
import test from "node:test";
import { rotationForSlot } from "./reward-wheel-motion.ts";

test("every fixed sector, including zero, stops with its middle at the top pointer", () => {
  for (const from of [0, 300, 1740, -60, 19440]) {
    for (const index of [0, 1, 2]) {
      const rotation = rotationForSlot(from, index, 3);
      assert.ok(rotation >= from + 4 * 360);
      assert.equal((rotation + index * 120 + 60) % 360, 0);
    }
  }
});

test("reduced motion and reloads retain the real result without extra rotations", () => {
  for (const index of [0, 1, 2]) {
    const rotation = rotationForSlot(0, index, 3, 0);
    assert.ok(rotation < 360);
    assert.equal((rotation + index * 120 + 60) % 360, 0);
  }
  assert.throws(() => rotationForSlot(0, 3, 3));
  assert.throws(() => rotationForSlot(0, 0, 0));
});
