import type { Sql } from "./db.ts";
import { prepareAdminRewards } from "./admin-rewards.ts";
import {
  observeRewardSnapshot,
  parseRewardSnapshot,
  type RewardAccount,
  type RewardSnapshot,
} from "./reward-policy.ts";

async function connection(override?: Sql): Promise<Sql> {
  return override ?? (await import("./db")).getSql();
}

export async function loadRewardAccount(pocketId: string, override?: Sql) {
  const sql = await connection(override);
  const rows = await sql.query<{ revision: number; state: RewardAccount }>(
    "SELECT revision, state FROM pocket_reward_accounts WHERE pocket_option_id = $1", [pocketId],
  );
  return rows[0] ?? null;
}

/** No partner API, FX rate or deposit evidence is needed for an administrator. */
export async function loadAdminRewardAccount(pocketId: string, now = Date.now(), override?: Sql) {
  const saved = await loadRewardAccount(pocketId, override);
  const prepared = prepareAdminRewards(pocketId, saved?.state ?? null, now);
  if (saved && prepared === saved.state) return saved.state;
  return changeRewardAccount(pocketId, previous => prepareAdminRewards(pocketId, previous, now), override);
}

/** Compare-and-swap: balance, spin limit, award and history commit together. */
export async function changeRewardAccount(
  pocketId: string,
  change: (previous: RewardAccount | null) => RewardAccount,
  override?: Sql,
): Promise<RewardAccount> {
  const sql = await connection(override);
  for (let attempt = 0; attempt < 8; attempt++) {
    const previous = await loadRewardAccount(pocketId, sql);
    const next = change(previous?.state ?? null);
    const rows = previous
      ? await sql.query(
        `UPDATE pocket_reward_accounts
         SET state = $2::jsonb, revision = revision + 1, updated_at = now()
         WHERE pocket_option_id = $1 AND revision = $3 RETURNING revision`,
        [pocketId, JSON.stringify(next), previous.revision],
      )
      : await sql.query(
        `INSERT INTO pocket_reward_accounts (pocket_option_id, state)
         VALUES ($1, $2::jsonb) ON CONFLICT DO NOTHING RETURNING revision`,
        [pocketId, JSON.stringify(next)],
      );
    if (rows.length) return next;
  }
  throw new Error("Concurrent reward update; retry");
}

export async function saveRewardObservation(
  pocketId: string, snapshot: RewardSnapshot, rate: number, sampledAt: number, override?: Sql,
) {
  return changeRewardAccount(pocketId,
    (previous) => observeRewardSnapshot(previous, snapshot, rate, sampledAt), override);
}

/** Called only after the provider's account identity has been checked. */
export async function observePartnerRewards(pocketId: string, payload: unknown, sampledAt: number) {
  const snapshot = parseRewardSnapshot(payload, pocketId);
  const { readRewardUsdRubRate } = await import("./reward-fx.server");
  const { rate } = await readRewardUsdRubRate();
  return saveRewardObservation(pocketId, snapshot, rate, sampledAt);
}
