import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db.ts";
import { claimRewardChecks, enqueueRewardChecks, finishRewardCheck,
  REWARD_CHECK_INTERVAL_MS, REWARD_CHECK_RETRY_MS, REWARD_CHECK_LEASE_MS,
} from "./reward-checks-store.server.ts";
import { runRewardDepositChecks } from "./reward-checks-runner.ts";
import { loadRewardAccount, saveRewardObservation } from "./rewards-store.server.ts";
import { rewardAvailability } from "./reward-policy.ts";

const now = Date.UTC(2026, 11, 2, 12);
async function fixture() {
  const db = new PGlite();
  await db.exec("CREATE TABLE telegram_pocket_bindings (pocket_option_id TEXT PRIMARY KEY)");
  for (const file of ["0006_reward_accounts.sql", "0007_reward_deposit_checks.sql"]) {
    await db.exec(await readFile(new URL(`../../migrations/${file}`, import.meta.url), "utf8"));
  }
  const sql = Object.assign(async () => { throw new Error("Not used"); }, {
    query: async <T>(query: string, values?: unknown[]) => (await db.query<T>(query, values)).rows,
  }) as Sql;
  return { db, sql };
}

test("queue includes bound accounts and wallets once, excluding shared administrator codes", async () => {
  const { db, sql } = await fixture();
  try {
    await sql.query("INSERT INTO telegram_pocket_bindings VALUES ($1), ($2)", ["123456789", "92535291"]);
    await saveRewardObservation("123456789", { totalUsdCents: 0, firstDepositEarliest: null }, 100, now, sql);
    await saveRewardObservation("987654321", { totalUsdCents: 0, firstDepositEarliest: null }, 100, now, sql);
    await enqueueRewardChecks(now, sql);
    await enqueueRewardChecks(now, sql);
    const rows = await sql.query<{ pocket_option_id: string }>("SELECT pocket_option_id FROM pocket_reward_deposit_checks ORDER BY pocket_option_id");
    assert.deepEqual(rows.map(r => r.pocket_option_id), ["123456789", "987654321"]);
    const batches = await Promise.all([claimRewardChecks(now, sql), claimRewardChecks(now, sql)]);
    assert.equal(batches.flat().length, 2);
    assert.equal(new Set(batches.flat().map(r => r.pocket_option_id)).size, 2);
    assert.equal((await claimRewardChecks(now, sql)).length, 0);
  } finally { await db.close(); }
});

test("expired leases recover; a late worker cannot overwrite a newer claim", async () => {
  const { db, sql } = await fixture();
  try {
    await sql.query("INSERT INTO telegram_pocket_bindings VALUES ($1)", ["123456789"]);
    await enqueueRewardChecks(now, sql);
    const [old] = await claimRewardChecks(now, sql);
    const [current] = await claimRewardChecks(now + REWARD_CHECK_LEASE_MS, sql);
    assert.equal(current.claim_version, old.claim_version + 1);
    await finishRewardCheck(old, null, now + REWARD_CHECK_LEASE_MS, sql);
    assert.equal((await claimRewardChecks(now + REWARD_CHECK_LEASE_MS, sql)).length, 0);
    await finishRewardCheck(current, "api_unavailable", now + REWARD_CHECK_LEASE_MS, sql);
    assert.equal((await claimRewardChecks(now + REWARD_CHECK_LEASE_MS + REWARD_CHECK_RETRY_MS - 1, sql)).length, 0);
    assert.equal((await claimRewardChecks(now + REWARD_CHECK_LEASE_MS + REWARD_CHECK_RETRY_MS, sql)).length, 1);
  } finally { await db.close(); }
});

test("bounded batches isolate failing accounts and limit concurrent provider calls", async () => {
  const { db, sql } = await fixture();
  try {
    for (let n = 0; n < 14; n++) await sql.query("INSERT INTO telegram_pocket_bindings VALUES ($1)", [String(123456700 + n)]);
    let active = 0, peak = 0;
    const result = await runRewardDepositChecks(async id => {
      active++; peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 2)); active--;
      if (id.endsWith("0")) throw new Error("Timeout");
      return { registered: !id.endsWith("1") };
    }, { sql, now: () => now });
    assert.equal(result.checked, 12);
    assert.equal(result.succeeded, 8);
    assert.equal(result.failed, 4);
    assert.ok(peak <= 3);
    assert.equal((await claimRewardChecks(now, sql)).length, 2);
    const rows = await sql.query<{ last_success_at: unknown }>(
      "SELECT last_success_at FROM pocket_reward_deposit_checks WHERE last_error IS NOT NULL");
    assert.equal(rows.length, 4);
    assert.ok(rows.every(row => row.last_success_at === null));
  } finally { await db.close(); }
});

test("background checks establish a baseline, detect new deposits, and never issue coins", async () => {
  const { db, sql } = await fixture();
  try {
    const id = "123456789";
    await sql.query("INSERT INTO telegram_pocket_bindings VALUES ($1)", [id]);
    let clock = now, total = 100_000;
    const check = async (pocketId: string) => {
      await saveRewardObservation(pocketId, { totalUsdCents: total, firstDepositEarliest: null }, 100, clock, sql);
      return { registered: true };
    };
    await runRewardDepositChecks(check, { sql, now: () => clock });
    assert.equal((await loadRewardAccount(id, sql))!.state.access, null);
    clock += REWARD_CHECK_INTERVAL_MS; total += 5000;
    await runRewardDepositChecks(check, { sql, now: () => clock });
    let state = (await loadRewardAccount(id, sql))!.state;
    assert.equal(rewardAvailability(state, clock).active, true);
    assert.equal(state.rewardCycle, 1);
    assert.equal(state.points, 0);
    clock += REWARD_CHECK_INTERVAL_MS;
    await runRewardDepositChecks(check, { sql, now: () => clock });
    state = (await loadRewardAccount(id, sql))!.state;
    assert.equal(state.deposits.length, 1);
    assert.equal(state.points, 0);
    assert.equal(state.rewardCycle, 1);
    const expires = state.access!.until;
    for (const [extra, multiplier] of [[15000, 4], [30000, 10]]) {
      clock += REWARD_CHECK_INTERVAL_MS;
      total += extra;
      await runRewardDepositChecks(check, { sql, now: () => clock });
      state = (await loadRewardAccount(id, sql))!.state;
      assert.equal(state.access!.multiplier, multiplier);
      assert.equal(state.access!.until, expires);
      assert.equal(state.rewardCycle, 1);
      assert.equal(state.points, 0);
      assert.equal(state.history.length, 0); // Automatic checks never spin or award.
    }
  } finally { await db.close(); }
});
