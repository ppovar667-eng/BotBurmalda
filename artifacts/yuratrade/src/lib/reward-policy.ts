export const REWARD_DAY_MS = 86_400_000;
export const REWARD_ACCESS_MS = 3 * REWARD_DAY_MS;
export const REWARD_COIN_CAP = 700;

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
  /** Lifetime earnings prevent spending or a later balance adjustment from resetting the cap. */
  earnedCoins?: number;
  /** Persistent grant number; independent of the capped history and devices. */
  rewardCycle?: number;
  lastSpinAt: number | null;
  history: { at: number; basePrize: number; prize: number; multiplier: number }[];
};

export type RewardSnapshot = {
  totalUsdCents: number;
  firstDepositEarliest: number | null;
};

export type RewardMultiplier = 1 | 4 | 10;

/** Sectors shown on the fortune wheel. The credited spin is chosen separately. */
export function wheelSlotsFor(multiplier: RewardMultiplier): readonly number[] {
  if (multiplier === 10) return [700, 25_000, 55_000, 0];
  if (multiplier === 4) return [400, 500, 1000, 10_000, 0];
  return [100, 50, 500, 1000, 0];
}

/**
 * Exact credits for the three daily spins of an access period.
 * - cycle !== 1 → always zeros (subsequent access periods)
 * - 5k–20k (mult 1): 100 / 500 / 0
 * - 20k–50k (mult 4): 400 / 0 / 0
 * - ≥50k real deposits (mult 10 + high recent): 0 / 0 / 0
 * - admin (mult 10, no/low recent deposits): 700 / 0 / 0 (preserves prior admin behaviour)
 */
export function fixedRewardSchedule(
  cycle: number,
  multiplier: RewardMultiplier = 1,
  recentRubKopecks = 0,
): readonly [number, number, number] {
  if (cycle !== 1) return [0, 0, 0];
  // Real high-tier deposits force zeros; admins (recent ≈ 0) keep the previous high award.
  if (multiplier === 10 && recentRubKopecks >= 5_000_000) return [0, 0, 0];
  if (multiplier === 10) return [700, 0, 0];
  if (multiplier === 4) return [400, 0, 0];
  return [100, 500, 0];
}

/** Stop on the credited amount. A capped partial credit uses the largest sector that does not exceed it. */
export function slotIndexForPrize(slots: readonly number[], prize: number): number {
  const exact = slots.indexOf(prize);
  if (exact >= 0) return exact;
  let index = 0;
  let best = -1;
  slots.forEach((value, i) => {
    if (value <= prize && value >= best) {
      best = value;
      index = i;
    }
  });
  return index;
}

export function rewardMultiplier(recentRubKopecks: number): 1 | 4 | 10 {
  return recentRubKopecks >= 5_000_000 ? 10 : recentRubKopecks >= 2_000_000 ? 4 : 1;
}

function recentDeposits(account: RewardAccount, now: number): number {
  return account.deposits.filter(deposit => deposit.from > now - REWARD_ACCESS_MS)
    .reduce((sum, deposit) => sum + deposit.rubKopecks, 0);
}

function currentMultiplier(account: RewardAccount, now: number): 1 | 4 | 10 {
  const recent = rewardMultiplier(recentDeposits(account, now));
  // A higher tier applies to future awards; it never resets the existing grant.
  const stored = account.access && account.access.until > now ? account.access.multiplier : 1;
  return Math.max(stored, recent) as 1 | 4 | 10;
}

export function rewardCoinAllowance(account: RewardAccount): number {
  return Math.max(0, REWARD_COIN_CAP - Math.max(account.points, account.earnedCoins ?? 0));
}

function cappedCycleRewards(account: RewardAccount, multiplier: RewardMultiplier, now: number): readonly [number, number, number] {
  const recent = recentDeposits(account, now);
  const base = fixedRewardSchedule(Math.max(1, rewardCycleFor(account)), multiplier, recent);
  const used = Math.min(3, account.access?.spins ?? 0);
  const paid = account.history.slice(0, used).reverse();
  let remaining = rewardCoinAllowance(account);
  const prizes = base.map((value, index) => {
    if (index < used) return paid[index]?.prize ?? 0;
    const prize = Math.min(value, remaining);
    remaining -= prize;
    return prize;
  });
  return [prizes[0], prizes[1], prizes[2]];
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
    account.access = { until: newestLowerBound + REWARD_ACCESS_MS, multiplier: rewardMultiplier(recentRub), spins: 0 };
    // Three is a terminal stage: all later grants remain zero, even after long gaps.
    account.rewardCycle = Math.min(3, account.rewardCycle + 1);
    account.consumedUsdCents = snapshot.totalUsdCents;
  }
  if (account.access && account.access.until > now) {
    account.access.multiplier = currentMultiplier(account, now);
  }
  return account;
}

export function rewardAvailability(account: RewardAccount, now: number) {
  const active = !!account.access && account.access.until > now;
  const nextSpinAt = account.lastSpinAt === null ? null : account.lastSpinAt + REWARD_DAY_MS;
  const cycleNumber = Math.max(1, rewardCycleFor(account));
  const multiplier = currentMultiplier(account, now);
  const cycleRewards = cappedCycleRewards(account, multiplier, now);
  const remainingCoins = rewardCoinAllowance(account);
  return {
    active,
    canSpin: active && account.access!.spins < 3 && (nextSpinAt === null || nextSpinAt <= now),
    nextSpinAt,
    accessUntil: account.access?.until ?? null,
    multiplier,
    cycleNumber,
    cycleRewards,
    wheelSlots: wheelSlotsFor(multiplier),
    coinCap: REWARD_COIN_CAP,
    remainingCoins,
    capReached: remainingCoins === 0,
    spinPosition: Math.min(3, account.access?.spins ?? 0),
    nextPrize: active && account.access!.spins < 3 ? cycleRewards[account.access!.spins] : null,
    remainingSpins: active ? Math.max(0, 3 - account.access!.spins) : 0,
    recentRub: recentDeposits(account, now) / 100,
  };
}

export function awardRewardSpin(account: RewardAccount, now: number): RewardAccount {
  const availability = rewardAvailability(account, now);
  if (!availability.canSpin || !account.access) throw new Error("Spin not available");
  const cycle = Math.max(1, rewardCycleFor(account));
  const multiplier = availability.multiplier;
  const recent = recentDeposits(account, now);
  const basePrize = fixedRewardSchedule(cycle, multiplier, recent)[account.access.spins];
  if (basePrize === undefined) throw new Error("Invalid spin position");
  const prize = availability.nextPrize;
  if (prize === null) throw new Error("Invalid spin position");
  if (!Number.isSafeInteger(account.points + prize)) throw new Error("Invalid points balance");
  return {
    ...account,
    rewardCycle: cycle,
    access: { ...account.access, multiplier, spins: account.access.spins + 1 },
    points: account.points + prize,
    earnedCoins: Math.max(account.points, account.earnedCoins ?? 0) + prize,
    lastSpinAt: now,
    history: [{ at: now, basePrize, prize, multiplier }, ...account.history].slice(0, 10),
  };
}
