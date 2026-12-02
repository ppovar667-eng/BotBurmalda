import { isAdminId } from "./pocket-admin.ts";
import { REWARD_ACCESS_MS, REWARD_DAY_MS, rewardCycleFor, type RewardAccount } from "./reward-policy.ts";

/** Called only for the Pocket ID resolved from the authenticated server identity. */
export function prepareAdminRewards(id: string, previous: RewardAccount | null, now: number): RewardAccount {
  if (!isAdminId(id)) throw new Error("Administrator wheel access required");
  const account = previous ?? {
    totalUsdCents: 0, observedAt: now, consumedUsdCents: 0, deposits: [],
    access: null, points: 0, lastSpinAt: null, history: [], rewardCycle: 0,
  };
  const access = account.access;
  const renew = !access || access.until <= now ||
    (access.spins >= 3 && account.lastSpinAt !== null && account.lastSpinAt + REWARD_DAY_MS <= now);
  if (renew) {
    return {
      ...account,
      rewardCycle: Math.min(3, rewardCycleFor(account) + 1),
      access: { until: now + REWARD_ACCESS_MS, multiplier: 10, spins: 0 },
    };
  }
  if (access.multiplier === 10) return account;
  return { ...account, access: { ...access, multiplier: 10 } };
}
