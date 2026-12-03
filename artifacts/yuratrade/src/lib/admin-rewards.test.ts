import assert from "node:assert/strict";
import test from "node:test";
import { prepareAdminRewards } from "./admin-rewards.ts";
import { ADMIN_IDS } from "./pocket-admin.ts";
import { awardRewardSpin, rewardAvailability, REWARD_COIN_CAP } from "./reward-policy.ts";

const now = Date.UTC(2026, 11, 2, 12);

test("admin awards remain coin-only and within the cap", () => {
  for (const id of ADMIN_IDS) {
    let account = prepareAdminRewards(id, null, now);
    account = awardRewardSpin(account, now);
    assert.equal(account.points, 700);
    assert.ok(account.points <= REWARD_COIN_CAP);
    assert.ok(![5000, 20000, 50000].includes(account.history[0].prize));
    assert.ok(rewardAvailability(account, now).wheelSlots.every((slot) => slot.unit !== "rub" || slot.weight === 0));
  }
});
