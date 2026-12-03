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

export function rewardPresentationKey(id: string | null, state: Pick<RewardView,
  "cycleNumber" | "accessUntil" | "multiplier" | "spinPosition" | "history"
>) {
  return [id, state.cycleNumber, state.accessUntil, state.multiplier,
    state.spinPosition, state.history[0]?.at ?? ""].join(":");
}

export function targetWheelIndex(slots: readonly { value: number; unit: "rub" | "coins"; weight: number }[], prize: number): number {
  const candidates = slots.map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => slot.unit === "coins" && slot.weight > 0);
  if (!candidates.length) return 0;
  const exact = candidates.find(({ slot }) => slot.value === prize);
  if (exact) return exact.index;
  const fallback = candidates.reduce((best, candidate) =>
    candidate.slot.value <= prize && candidate.slot.value >= best.slot.value ? candidate : best
  );
  return fallback.index;
}
