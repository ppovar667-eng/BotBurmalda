import type { Sql } from "./db.ts";
import { ADMIN_IDS } from "./pocket-admin.ts";

export const REWARD_CHECK_INTERVAL_MS = 5 * 60_000;
export const REWARD_CHECK_RETRY_MS = 60_000;
export const REWARD_CHECK_LEASE_MS = 3 * 60_000;
export const REWARD_CHECK_BATCH_SIZE = 12;
export type RewardCheckClaim = { pocket_option_id: string; claim_version: number };

async function connection(override?: Sql): Promise<Sql> {
  return override ?? (await import("./db")).getSql();
}

export async function enqueueRewardChecks(now: number, override?: Sql) {
  const sql = await connection(override);
  await sql.query(
    `INSERT INTO pocket_reward_deposit_checks (pocket_option_id, next_check_at)
     SELECT pocket_option_id, to_timestamp($1::double precision / 1000)
     FROM (
       SELECT pocket_option_id FROM telegram_pocket_bindings
       UNION SELECT pocket_option_id FROM pocket_reward_accounts
     ) candidates
     WHERE NOT (pocket_option_id = ANY($2::text[]))
     ON CONFLICT DO NOTHING`,
    [now, [...ADMIN_IDS]],
  );
}

export async function claimRewardChecks(now: number, override?: Sql): Promise<RewardCheckClaim[]> {
  const sql = await connection(override);
  return sql.query<RewardCheckClaim>(
    `WITH due AS (
       SELECT pocket_option_id FROM pocket_reward_deposit_checks
       WHERE next_check_at <= to_timestamp($1::double precision / 1000)
         AND (lease_until IS NULL OR lease_until <= to_timestamp($1::double precision / 1000))
       ORDER BY next_check_at, pocket_option_id
       LIMIT $2 FOR UPDATE SKIP LOCKED
     )
     UPDATE pocket_reward_deposit_checks checks
     SET lease_until = to_timestamp(($1::double precision + $3) / 1000),
         claim_version = checks.claim_version + 1
     FROM due WHERE checks.pocket_option_id = due.pocket_option_id
     RETURNING checks.pocket_option_id, checks.claim_version`,
    [now, REWARD_CHECK_BATCH_SIZE, REWARD_CHECK_LEASE_MS],
  );
}

export async function finishRewardCheck(
  claim: RewardCheckClaim, error: "api_unavailable" | "not_registered" | null,
  now: number, override?: Sql,
) {
  const sql = await connection(override);
  const delay = error === "api_unavailable" ? REWARD_CHECK_RETRY_MS : REWARD_CHECK_INTERVAL_MS;
  await sql.query(
    `UPDATE pocket_reward_deposit_checks
     SET lease_until = NULL,
         next_check_at = to_timestamp(($3::double precision + $4) / 1000),
         last_checked_at = to_timestamp($3::double precision / 1000),
         last_success_at = CASE WHEN $5::text IS NULL THEN to_timestamp($3::double precision / 1000) ELSE last_success_at END,
         last_error = $5
     WHERE pocket_option_id = $1 AND claim_version = $2`,
    [claim.pocket_option_id, claim.claim_version, now, delay, error],
  );
}
