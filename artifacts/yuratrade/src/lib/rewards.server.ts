import { readPartnerStatus } from "./pocket-gate.server";
import { changeRewardAccount, loadRewardAccount } from "./rewards-store.server";
import { awardRewardSpin, rewardAvailability, type RewardAccount } from "./reward-policy.ts";
import { pickRewardPrize } from "./rewards.ts";
import type { RewardView } from "./rewards-api";

type Identity = { telegramUserId: string; pocketOptionId: string };

function view(account: RewardAccount): RewardView {
  const now = Date.now();
  return {
    points: account.points,
    history: account.history,
    serverNow: now,
    ...rewardAvailability(account, now),
  };
}

async function sync(identity: Identity) {
  const saved = await loadRewardAccount(identity.pocketOptionId);
  if (saved && Date.now() - saved.state.observedAt < 30_000) return saved.state;
  // Even shared admin access codes must not grant free spins or money-like awards.
  const status = await readPartnerStatus(identity.pocketOptionId, true);
  if (!status.registered) throw new Error("Partner registration not confirmed");
  const record = await loadRewardAccount(identity.pocketOptionId);
  if (!record) throw new Error("Reward deposit sync unavailable");
  return record.state;
}

export async function readRewardsForIdentity(identity: Identity): Promise<RewardView> {
  return view(await sync(identity));
}

export async function spinRewardsForIdentity(identity: Identity): Promise<RewardView> {
  await sync(identity);
  const prize = pickRewardPrize();
  const account = await changeRewardAccount(identity.pocketOptionId, (previous) => {
    if (!previous) throw new Error("Reward account not found");
    return awardRewardSpin(previous, prize, Date.now());
  });
  return view(account);
}
