import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db.ts";
import { awardRewardSpin, REWARD_ACCESS_MS, REWARD_DAY_MS } from "./reward-policy.ts";
import { changeRewardAccount, loadRewardAccount, saveRewardObservation } from "./rewards-store.server.ts";
import { loadAdminRewardAccount } from "./rewards-store.server.ts";
import { prepareAdminRewards } from "./admin-rewards.ts";
import { ADMIN_IDS } from "./pocket-admin.ts";

test("reward persistence atomically rejects parallel double spins and isolates accounts", async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL("../../migrations/0006_reward_accounts.sql", import.meta.url), "utf8"));
    const sql = Object.assign(
      async () => { throw new Error("Tagged SQL not used in this test"); },
      { query: async <T>(query: string, values?: unknown[]) => (await db.query<T>(query, values)).rows },
    ) as Sql;
    const now = Date.UTC(2026, 11, 2, 12);
    const id = "123456789";
    await saveRewardObservation(id, { totalUsdCents: 100_000, firstDepositEarliest: null }, 100, now, sql);
    await Promise.all(Array.from({ length: 4 }, () =>
      saveRewardObservation(id, { totalUsdCents: 105_000, firstDepositEarliest: null }, 100, now + 1000, sql)));
    const initial = (await loadRewardAccount(id, sql))!.state;
    assert.equal(initial.deposits.length, 1);
    assert.equal(initial.access?.until, now + REWARD_ACCESS_MS);
    const results = await Promise.allSettled(Array.from({ length: 6 }, () =>
      changeRewardAccount(id, (previous) => awardRewardSpin(previous!, now + 2000), sql)));
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    const reloaded = (await loadRewardAccount(id, sql))!.state;
    assert.equal(reloaded.points, 50);
    assert.equal(reloaded.history.length, 1);
    assert.equal(reloaded.access?.spins, 1);
    assert.equal(reloaded.rewardCycle, 1);
    const second = await changeRewardAccount(id,
      (previous) => awardRewardSpin(previous!, now + REWARD_DAY_MS + 2000), sql);
    assert.equal(second.points, 150);
    assert.equal(second.history[0].prize, 100);
    const third = await changeRewardAccount(id,
      (previous) => awardRewardSpin(previous!, now + 2 * REWARD_DAY_MS + 2000), sql);
    assert.equal(third.points, 150);
    await saveRewardObservation(id, { totalUsdCents: 105_000, firstDepositEarliest: null }, 100, now + REWARD_ACCESS_MS, sql);
    await saveRewardObservation(id, { totalUsdCents: 110_000, firstDepositEarliest: null }, 100, now + REWARD_ACCESS_MS + 1000, sql);
    const renewed = await changeRewardAccount(id,
      (previous) => awardRewardSpin(previous!, now + REWARD_ACCESS_MS + 2000), sql);
    assert.equal(renewed.points, 150);
    assert.equal(renewed.rewardCycle, 2);
    assert.equal((await loadRewardAccount(id, sql))!.state.points, 150);
    assert.equal(await loadRewardAccount("987654321", sql), null);
  } finally {
    await db.close();
  }
});

test("permanent admin wallets persist maximum rank and atomically reject duplicate spins", async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL("../../migrations/0006_reward_accounts.sql", import.meta.url), "utf8"));
    const sql = Object.assign(async () => { throw new Error("Not used"); }, {
      query: async <T>(query: string, values?: unknown[]) => (await db.query<T>(query, values)).rows,
    }) as Sql;
    const id = ADMIN_IDS[0], now = Date.UTC(2026, 11, 2, 12);
    await Promise.all(Array.from({ length: 4 }, () => loadAdminRewardAccount(id, now, sql)));
    const first = (await loadRewardAccount(id, sql))!;
    assert.equal(first.state.access!.multiplier, 10);
    assert.equal(first.state.deposits.length, 0);
    await loadAdminRewardAccount(id, now + 1000, sql);
    assert.equal((await loadRewardAccount(id, sql))!.revision, first.revision);
    const results = await Promise.allSettled(Array.from({ length: 6 }, () =>
      changeRewardAccount(id, previous => awardRewardSpin(prepareAdminRewards(id, previous, now + 1000), now + 1000), sql)));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    const saved = (await loadRewardAccount(id, sql))!.state;
    assert.equal(saved.points, 700);
    assert.equal(saved.history.length, 1);
    assert.equal(saved.access!.spins, 1);
    const renewed = await loadAdminRewardAccount(id, now + 100 * REWARD_DAY_MS, sql);
    assert.equal(renewed.points, 700);
    assert.equal(renewed.access!.multiplier, 10);
    assert.equal(renewed.access!.spins, 0);
    assert.deepEqual(renewed.history, saved.history);
    await assert.rejects(loadAdminRewardAccount("143217274", now, sql), /Administrator/);
    assert.equal(await loadRewardAccount("143217274", sql), null);
  } finally { await db.close(); }
});
