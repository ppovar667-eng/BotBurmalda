export const REWARD_PRIZES = [0, 100, 500, 1000] as const;
export const REWARD_STORAGE_KEY = "prime-bot-rewards-v1";

export type RewardState = {
  points: number;
  lastSpinDay: string | null;
  history: { day: string; prize: number }[];
};

export type RewardWheelSlot = {
  id: string;
  label: string;
  value: number;
  unit: "rub" | "coins";
  weight: number;
};

export const RUBLE_WHEEL_SLOTS: readonly RewardWheelSlot[] = [
  { id: "rub-5000", label: "5 000 ₽", value: 5000, unit: "rub", weight: 0 },
  { id: "rub-20000", label: "20 000 ₽", value: 20000, unit: "rub", weight: 0 },
  { id: "rub-50000", label: "50 000 ₽", value: 50000, unit: "rub", weight: 0 },
];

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
    !Number.isSafeInteger(parsed.points) || parsed.points < 0 ||
    !(parsed.lastSpinDay === null || validDay(parsed.lastSpinDay)) ||
    !Array.isArray(parsed.history) ||
    !parsed.history.every((entry) => entry && validDay(entry.day) &&
      REWARD_PRIZES.includes(entry.prize as typeof REWARD_PRIZES[number]))
  ) throw new Error("Invalid reward history");
  return { ...parsed, history: parsed.history.slice(0, 10) };
}

export function applyRewardSpin(state: RewardState, prize: number, day: string): RewardState {
  if (state.lastSpinDay === day) throw new Error("Already spun today");
  if (!REWARD_PRIZES.includes(prize as typeof REWARD_PRIZES[number])) throw new Error("Invalid reward prize");
  if (prize === 5000 || prize === 20000 || prize === 50000) throw new Error("Ruble prizes cannot be awarded");
  const points = state.points + prize;
  if (!Number.isSafeInteger(points)) throw new Error("Invalid reward balance");
  return { points, lastSpinDay: day, history: [{ day, prize }, ...state.history].slice(0, 10) };
}

export function pickRewardPrize(): number {
  const slots = REWARD_PRIZES;
  const bytes = new Uint32Array(1);
  const limit = 2 ** 32 - (2 ** 32 % slots.length);
  do crypto.getRandomValues(bytes); while (bytes[0] >= limit);
  return slots[bytes[0] % slots.length];
}
