import { createServerFn } from "@tanstack/react-start";
import { pocketGateMiddleware } from "./pocket-gate.middleware";
import type { RewardAccount, WheelSlot } from "./reward-policy";

export type RewardView = {
  points: number;
  history: RewardAccount["history"];
  serverNow: number;
  active: boolean;
  canSpin: boolean;
  nextSpinAt: number | null;
  accessUntil: number | null;
  multiplier: number;
  cycleNumber: number;
  cycleRewards: readonly [number, number, number];
  wheelSlots: readonly WheelSlot[];
  spinPosition: number;
  nextPrize: number | null;
  remainingSpins: number;
  recentRub: number;
  checkedAt: number;
  checkUnavailable: boolean;
  permanentAccess: boolean;
  coinCap: number;
  remainingCoins: number;
  capReached: boolean;
};

export const readRewards = createServerFn({ method: "POST" })
  .middleware([pocketGateMiddleware])
  .handler(async ({ context }): Promise<RewardView> => {
    const { readRewardsForIdentity } = await import("./rewards.server");
    return readRewardsForIdentity(context.pocketGateIdentity);
  });

export const spinRewards = createServerFn({ method: "POST" })
  .middleware([pocketGateMiddleware])
  .handler(async ({ context }): Promise<RewardView> => {
    const { spinRewardsForIdentity } = await import("./rewards.server");
    return spinRewardsForIdentity(context.pocketGateIdentity);
  });
