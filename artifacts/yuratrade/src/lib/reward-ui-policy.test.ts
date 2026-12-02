import assert from "node:assert/strict";
import test from "node:test";
import { REWARD_AUTOMATIC_QUERY_OPTIONS, rewardPresentationKey } from "./reward-ui-policy.ts";

const state = {
  cycleNumber: 1, accessUntil: 100000, multiplier: 1, spinPosition: 1,
  history: [{ at: 1000, basePrize: 500, prize: 500, multiplier: 1 }],
};

test("eligibility refreshes without a button and resumes automatically after leaving the Mini App", () => {
  assert.equal(REWARD_AUTOMATIC_QUERY_OPTIONS.refetchInterval, 15_000);
  assert.equal(REWARD_AUTOMATIC_QUERY_OPTIONS.refetchOnWindowFocus, "always");
  assert.equal(REWARD_AUTOMATIC_QUERY_OPTIONS.refetchOnReconnect, "always");
  assert.equal(REWARD_AUTOMATIC_QUERY_OPTIONS.refetchIntervalInBackground, false);
});

test("a new grant, tier, account or externally saved spin releases the previous wheel result", () => {
  const key = rewardPresentationKey("123456789", state);
  for (const changed of [
    { ...state, cycleNumber: 2 },
    { ...state, accessUntil: 200000 },
    { ...state, multiplier: 4 },
    { ...state, spinPosition: 2 },
    { ...state, history: [{ ...state.history[0], at: 2000 }] },
  ]) {
    assert.notEqual(rewardPresentationKey("123456789", changed), key);
  }
  assert.notEqual(rewardPresentationKey("987654321", state), key);
});

test("routine polling timestamps do not reset an unchanged wheel or repeat an award animation", () => {
  assert.equal(
    rewardPresentationKey("123456789", { ...state, serverNow: 999999, checkedAt: 999999 } as typeof state),
    rewardPresentationKey("123456789", state),
  );
});
