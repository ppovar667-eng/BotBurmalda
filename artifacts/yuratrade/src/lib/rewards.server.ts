import { readPartnerStatus } from "./pocket-gate.server";
import { changeRewardAccount, loadRewardAccount, loadAdminRewardAccount } from "./rewards-store.server";
import { awardRewardSpin, rewardAvailability, type RewardAccount } from "./reward-policy.ts";
import type { RewardView } from "./rewards-api";
import { syncRewardDeposits } from "./reward-sync.ts";
import { isAdminId } from "./pocket-admin.ts";
import { prepareAdminRewards } from "./admin-rewards.ts";

type Identity = { telegramUserId: string; pocketOptionId: string };

function view(account: RewardAccount, checkUnavailable = false, permanentAccess = false): RewardView {
  const now = Date.now();
  const availability = rewardAvailability(account, now);
  return {
    points: account.points,
    history: account.history,
    serverNow: now,
    ...availability,
    permanentAccess,
    accessUntil: permanentAccess ? null : availability.accessUntil,
    canSpin: !checkUnavailable && availability.canSpin,
    checkedAt: account.observedAt,
    checkUnavailable,
  };
}

async function sync(identity: Identity, strict = false) {
  if (isAdminId(identity.pocketOptionId)) {
    return { account: await loadAdminRewardAccount(identity.pocketOptionId), checkUnavailable: false };
  }
  return syncRewardDeposits(identity.pocketOptionId, {
    load: loadRewardAccount,
    check: (id) => readPartnerStatus(id, true),
    now: Date.now,
  }, strict);
}

export async function readRewardsForIdentity(identity: Identity): Promise<RewardView> {
  const result = await sync(identity);
  return view(result.account, result.checkUnavailable, isAdminId(identity.pocketOptionId));
}

export async function spinRewardsForIdentity(identity: Identity): Promise<RewardView> {
  await sync(identity, true);
  const account = await changeRewardAccount(identity.pocketOptionId, (previous) => {
    if (!previous) throw new Error("Reward account not found");
    const now = Date.now();
    const prepared = isAdminId(identity.pocketOptionId)
      ? prepareAdminRewards(identity.pocketOptionId, previous, now) : previous;
    return awardRewardSpin(prepared, now);
  });
  return view(account, false, isAdminId(identity.pocketOptionId));
}
