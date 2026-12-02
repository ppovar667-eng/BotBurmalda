import type { RewardAccount } from "./reward-policy.ts";

export const REWARD_SYNC_CACHE_MS = 30_000;
type Dependencies = {
  load: (id: string) => Promise<{ state: RewardAccount } | null>;
  check: (id: string) => Promise<{ registered: boolean }>;
  now: () => number;
};

export async function syncRewardDeposits(id: string, deps: Dependencies, strict = false) {
  const saved = await deps.load(id);
  const age = saved ? deps.now() - saved.state.observedAt : Infinity;
  if (saved && age >= 0 && age < REWARD_SYNC_CACHE_MS) {
    return { account: saved.state, checkUnavailable: false };
  }
  try {
    const checkedAfter = deps.now();
    if (!(await deps.check(id)).registered) throw new Error("Partner registration not confirmed");
    const current = await deps.load(id);
    if (!current || current.state.observedAt < checkedAfter) throw new Error("Reward deposit sync unavailable");
    return { account: current.state, checkUnavailable: false };
  } catch (error) {
    // A saved balance remains visible, but a failed check cannot authorize a spin.
    if (strict || !saved) throw error;
    return { account: saved.state, checkUnavailable: true };
  }
}
