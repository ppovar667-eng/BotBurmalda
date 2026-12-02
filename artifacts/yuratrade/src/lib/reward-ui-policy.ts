import type { RewardView } from "./rewards-api.ts";

export const REWARD_UI_POLL_MS = 15_000;
export const REWARD_AUTOMATIC_QUERY_OPTIONS = {
  staleTime: 30_000,
  refetchInterval: REWARD_UI_POLL_MS,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: "always",
  refetchOnReconnect: "always",
  retry: false,
} as const;

/** Poll timestamps change frequently; only an actual grant/award change resets the wheel. */
export function rewardPresentationKey(id: string | null, state: Pick<RewardView,
  "cycleNumber" | "accessUntil" | "multiplier" | "spinPosition" | "history"
>) {
  return [id, state.cycleNumber, state.accessUntil, state.multiplier,
    state.spinPosition, state.history[0]?.at ?? ""].join(":");
}
