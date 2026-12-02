import assert from "node:assert/strict";
import test from "node:test";
import { prepareAdminRewards } from "./admin-rewards.ts";
import { ADMIN_IDS } from "./pocket-admin.ts";
import { awardRewardSpin, REWARD_DAY_MS, REWARD_ACCESS_MS, rewardAvailability } from "./reward-policy.ts";

const now = Date.UTC(2026, 11, 2, 12);

test("every configured administrator gets maximum rank without deposits", () => {
  for (const id of ADMIN_IDS) {
    const account = prepareAdminRewards(id, null, now);
    assert.equal(account.points, 0);
    assert.deepEqual(account.deposits, []);
    assert.equal(account.totalUsdCents, 0);
    const available = rewardAvailability(account, now);
    assert.equal(available.active, true);
    assert.equal(available.canSpin, true);
    assert.equal(available.multiplier, 10);
    assert.deepEqual(available.cycleRewards, [700, 0, 0]);
    assert.strictEqual(prepareAdminRewards(id, account, now + 1000), account);
  }
});

test("ordinary accounts cannot receive the admin wheel grant", () => {
  for (const id of ["143217274", "123456789", "", ` ${ADMIN_IDS[0]}`]) {
    assert.throws(() => prepareAdminRewards(id, null, now), /Administrator/);
  }
});

test("granting maximum rank preserves an existing balance, history and cooldown", () => {
  const id = ADMIN_IDS[0];
  const account = awardRewardSpin(prepareAdminRewards(id, null, now), now);
  account.access!.multiplier = 1;
  const prepared = prepareAdminRewards(id, account, now + 1000);
  assert.equal(prepared.points, 700);
  assert.deepEqual(prepared.history, account.history);
  assert.equal(prepared.lastSpinAt, now);
  assert.equal(prepared.access!.spins, 1);
  assert.equal(prepared.access!.until, account.access!.until);
  assert.equal(prepared.access!.multiplier, 10);
  assert.equal(prepared.rewardCycle, 1);
  assert.throws(() => awardRewardSpin(prepared, now + REWARD_DAY_MS - 1), /not available/);
  assert.equal(rewardAvailability(prepared, now + REWARD_DAY_MS).canSpin, true);
});

test("daily admin spins keep working indefinitely without resetting the base reward schedule", () => {
  const id = ADMIN_IDS[0];
  let account = prepareAdminRewards(id, null, now);
  for (let day = 0; day < 30; day++) {
    const time = now + day * REWARD_DAY_MS;
    account = prepareAdminRewards(id, JSON.parse(JSON.stringify(account)), time);
    assert.equal(rewardAvailability(account, time).canSpin, true);
    assert.equal(rewardAvailability(account, time).multiplier, 10);
    account = awardRewardSpin(account, time);
    assert.throws(() => awardRewardSpin(account, time + 1), /not available/);
  }
  assert.equal(account.points, 700);
  assert.equal(account.history.length, 10);
  assert.equal(account.rewardCycle, 3);
  account = prepareAdminRewards(id, account, now + 365 * REWARD_DAY_MS);
  assert.equal(rewardAvailability(account, now + 365 * REWARD_DAY_MS).canSpin, true);
  assert.equal(account.points, 700);
  assert.equal(account.access!.multiplier, 10);
});

test("an expired administrator grant renews without discarding a still-active daily cooldown", () => {
  const id = ADMIN_IDS[0];
  let account = prepareAdminRewards(id, null, now);
  account = awardRewardSpin(account, now + REWARD_ACCESS_MS - 1000);
  const renewed = prepareAdminRewards(id, account, now + REWARD_ACCESS_MS);
  assert.equal(renewed.access!.spins, 0);
  assert.equal(renewed.points, 700);
  assert.equal(renewed.lastSpinAt, account.lastSpinAt);
  assert.equal(rewardAvailability(renewed, now + REWARD_ACCESS_MS).canSpin, false);
  assert.equal(rewardAvailability(renewed, account.lastSpinAt! + REWARD_DAY_MS).canSpin, true);
});
