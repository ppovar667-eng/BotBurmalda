export const REWARD_DAY_MS = 86_400_000;
export const REWARD_ACCESS_MS = 3 * REWARD_DAY_MS;

export type RewardDeposit = {
  rubKopecks: number;
  /** Earliest possible deposit time, NOT an invented transaction timestamp. */
  from: number;
  throughUsdCents: number;
};

export type RewardAccount = {
  totalUsdCents: number;
  observedAt: number;
  consumedUsdCents: number;
  deposits: RewardDeposit[];
  access: { until: number; multiplier: 1 | 4 | 10; spins: number } | null;
  points: number;
  /** Persistent grant number; independent of the capped history and devices. */
  rewardCycle?: number;
  lastSpinAt: number | null;
  history: { at: number; basePrize: number; prize: number; multiplier: number }[];
};

export type RewardSnapshot = {
  totalUsdCents: number;
  firstDepositEarliest: number | null;
};

export function fixedRewardSchedule(cycle: number): readonly [number, number, number] {
  if (cycle === 1) return [500, 0, 100];
  if (cycle === 2) return [100, 0, 0];
  return [0, 0, 0];
}

export function rewardCycleFor(account: RewardAccount): number {
  // Existing active/expired grants retain their used slots; no balances reset.
  return account.rewardCycle ?? (account.access ? 1 : 0);
}

/** Unknown provider timezone: use the earliest possible instant for that date. */
export function firstDepositEarliest(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]|$)/.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.getTime() - 14 * 3_600_000;
}

export function parseRewardSnapshot(payload: unknown, pocketId: string): RewardSnapshot {
  if (!payload || typeof payload !== "object") throw new Error("Invalid deposit data");
  const root = payload as Record<string, unknown>;
  const user = (root.user ?? root.data ?? root) as Record<string, unknown>;
  const raw = user?.sum_deposits;
  const total = typeof raw === "number" || (typeof raw === "string" && raw.trim() !== "") ? Number(raw) : NaN;
  const count = Number(user?.count_deposits);
  if (String(user?.uid) !== pocketId || !Number.isFinite(total) || total < 0 ||
      !Number.isSafeInteger(Math.round(total * 100)) || !Number.isInteger(count) || count < 0 ||
      (count === 0 && total > 0)) throw new Error("Unconfirmed deposit data");
  return { totalUsdCents: Math.round(total * 100), firstDepositEarliest: firstDepositEarliest(user.date_ftd) };
}

export function observeRewardSnapshot(
  previous: RewardAccount | null,
  snapshot: RewardSnapshot,
  usdRub: number,
  now: number,
): RewardAccount {
  if (!Number.isFinite(usdRub) || usdRub <= 0) throw new Error("Exchange rate unavailable");
  if (previous && now <= previous.observedAt) return previous;
  if (previous && snapshot.totalUsdCents < previous.totalUsdCents) {
    // Do not turn corrections/resets of the lifetime counter into new deposits.
    throw new Error("Deposit counter decreased");
  }
  const account: RewardAccount = previous
    ? { ...previous, deposits: [...previous.deposits], access: previous.access ? { ...previous.access } : null }
    : {
      totalUsdCents: 0, observedAt: now, consumedUsdCents: 0, deposits: [],
      access: null, points: 0, lastSpinAt: null, history: [],
    };
  account.rewardCycle = previous ? rewardCycleFor(previous) : 0;
  if (account.access) account.access.multiplier = 1;
  const delta = snapshot.totalUsdCents - account.totalUsdCents;
  const from = previous
    ? previous.totalUsdCents === 0 && snapshot.firstDepositEarliest !== null
      ? Math.max(previous.observedAt, snapshot.firstDepositEarliest)
      : previous.observedAt
    : snapshot.firstDepositEarliest;
  // On first contact old deposits become a baseline, never recent deposits.
  // Between observations the earliest possible time is used conservatively.
  if (delta > 0 && from !== null && from <= now && from > now - REWARD_ACCESS_MS) {
    const rubKopecks = Math.floor(delta * usdRub);
    if (!Number.isSafeInteger(rubKopecks)) throw new Error("Invalid deposit amount");
    account.deposits.push({ rubKopecks, from, throughUsdCents: snapshot.totalUsdCents });
  }
  account.totalUsdCents = snapshot.totalUsdCents;
  account.observedAt = now;
  account.deposits = account.deposits.filter((deposit) => deposit.from > now - REWARD_ACCESS_MS);
  const recentRub = account.deposits.reduce((sum, deposit) => sum + deposit.rubKopecks, 0);
  const unused = account.deposits.filter((deposit) => deposit.throughUsdCents > account.consumedUsdCents);
  const unusedRub = unused.reduce((sum, deposit) => sum + deposit.rubKopecks, 0);
  if ((!account.access || account.access.until <= now) && recentRub >= 500_000 && unusedRub >= 500_000) {
    const newestLowerBound = Math.max(...unused.map((deposit) => deposit.from));
    account.access = { until: newestLowerBound + REWARD_ACCESS_MS, multiplier: 1, spins: 0 };
    // Three is a terminal stage: all later grants remain zero, even after long gaps.
    account.rewardCycle = Math.min(3, account.rewardCycle + 1);
    account.consumedUsdCents = snapshot.totalUsdCents;
  }
  return account;
}

export function rewardAvailability(account: RewardAccount, now: number) {
  const active = !!account.access && account.access.until > now;
  const nextSpinAt = account.lastSpinAt === null ? null : account.lastSpinAt + REWARD_DAY_MS;
  const cycleNumber = Math.max(1, rewardCycleFor(account));
  const cycleRewards = fixedRewardSchedule(cycleNumber);
  return {
    active,
    canSpin: active && account.access!.spins < 3 && (nextSpinAt === null || nextSpinAt <= now),
    nextSpinAt,
    accessUntil: account.access?.until ?? null,
    multiplier: 1,
    cycleNumber,
    cycleRewards,
    spinPosition: Math.min(3, account.access?.spins ?? 0),
    nextPrize: active && account.access!.spins < 3 ? cycleRewards[account.access!.spins] : null,
    remainingSpins: active ? Math.max(0, 3 - account.access!.spins) : 0,
    recentRub: account.deposits.filter((deposit) => deposit.from > now - REWARD_ACCESS_MS)
      .reduce((sum, deposit) => sum + deposit.rubKopecks, 0) / 100,
  };
}

export function awardRewardSpin(account: RewardAccount, now: number): RewardAccount {
  if (!rewardAvailability(account, now).canSpin || !account.access) throw new Error("Spin not available");
  const cycle = Math.max(1, rewardCycleFor(account));
  const prize = fixedRewardSchedule(cycle)[account.access.spins];
  if (prize === undefined) throw new Error("Invalid spin position");
  if (!Number.isSafeInteger(account.points + prize)) throw new Error("Invalid points balance");
  return {
    ...account,
    rewardCycle: cycle,
    access: { ...account.access, multiplier: 1, spins: account.access.spins + 1 },
    points: account.points + prize,
    lastSpinAt: now,
    history: [{ at: now, basePrize: prize, prize, multiplier: 1 }, ...account.history].slice(0, 10),
  };
}
