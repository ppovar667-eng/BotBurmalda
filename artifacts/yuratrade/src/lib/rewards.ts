export const REWARD_PRIZES = [0, 5000, 20000, 50000, 100, 500, 1000] as const;
export const REWARD_STORAGE_KEY = "prime-bot-rewards-v1";

export type RewardState = {
  points: number;
  lastSpinDay: string | null;
  history: { day: string; prize: number }[];
};

export function rewardDayKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function parseRewardState(raw: string | null): RewardState {
  if (raw === null) return { points: 0, lastSpinDay: null, history: [] };
  const parsed = JSON.parse(raw) as RewardState;
  const validDay = (value: unknown): value is string =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (
    !parsed ||
    !Number.isSafeInteger(parsed.points) ||
    parsed.points < 0 ||
    !(parsed.lastSpinDay === null || validDay(parsed.lastSpinDay)) ||
    !Array.isArray(parsed.history) ||
    !parsed.history.every((entry) =>
      entry && validDay(entry.day) &&
      REWARD_PRIZES.includes(entry.prize as typeof REWARD_PRIZES[number])
    )
  ) {
    throw new Error("Invalid reward history");
  }
  return { ...parsed, history: parsed.history.slice(0, 10) };
}

export function applyRewardSpin(state: RewardState, prize: number, day: string): RewardState {
  if (state.lastSpinDay === day) throw new Error("Already spun today");
  if (!REWARD_PRIZES.includes(prize as typeof REWARD_PRIZES[number])) {
    throw new Error("Invalid reward prize");
  }
  const points = state.points + prize;
  if (!Number.isSafeInteger(points)) throw new Error("Invalid reward balance");
  return {
    points,
    lastSpinDay: day,
    history: [{ day, prize }, ...state.history].slice(0, 10),
  };
}

export function pickRewardPrize(): number {
  const bytes = new Uint32Array(1);
  // Reject the incomplete range so every sector has exactly equal probability.
  const limit = 2 ** 32 - (2 ** 32 % REWARD_PRIZES.length);
  do {
    crypto.getRandomValues(bytes);
  } while (bytes[0] >= limit);
  return REWARD_PRIZES[bytes[0] % REWARD_PRIZES.length];
}
