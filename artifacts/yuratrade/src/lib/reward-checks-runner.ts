import {
  claimRewardChecks, enqueueRewardChecks, finishRewardCheck,
  type RewardCheckClaim,
} from "./reward-checks-store.server.ts";
import type { Sql } from "./db.ts";

/** Bounded batches and injected transport allow tests without live user data. */
export async function runRewardDepositChecks(
  check: (pocketId: string) => Promise<{ registered: boolean }>,
  options: { sql?: Sql; now?: () => number } = {},
) {
  const clock = options.now ?? Date.now;
  await enqueueRewardChecks(clock(), options.sql);
  const claims = await claimRewardChecks(clock(), options.sql);
  const counts = { checked: 0, succeeded: 0, failed: 0 };
  async function processClaim(claim: RewardCheckClaim) {
    let error: "api_unavailable" | "not_registered" | null = null;
    try {
      if (!(await check(claim.pocket_option_id)).registered) error = "not_registered";
    } catch {
      error = "api_unavailable";
    }
    await finishRewardCheck(claim, error, clock(), options.sql);
    counts.checked++;
    if (error) counts.failed++; else counts.succeeded++;
  }
  let index = 0;
  const results = await Promise.allSettled(Array.from({ length: Math.min(3, claims.length) }, async () => {
    while (index < claims.length) await processClaim(claims[index++]);
  }));
  // Let other in-flight checks settle before allowing a new batch after a DB error.
  const failed = results.find(result => result.status === "rejected");
  if (failed?.status === "rejected") throw failed.reason;
  return counts;
}
