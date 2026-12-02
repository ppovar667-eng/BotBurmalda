import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Gift, Sparkles, Coins, RotateCw } from "lucide-react";
import { useLanguage } from "@/lib/language";
import {
  applyRewardSpin,
  parseRewardState,
  pickRewardPrize,
  REWARD_PRIZES,
  REWARD_STORAGE_KEY,
  rewardDayKey,
  type RewardState,
} from "@/lib/rewards";

export const Route = createFileRoute("/rewards")({
  component: RewardsPage,
  head: () => ({ meta: [{ title: "Колесо фортуны · PRIME BOT" }] }),
});

function RewardsPage() {
  const { language, t } = useLanguage();
  const [state, setState] = useState<RewardState>({ points: 0, lastSpinDay: null, history: [] });
  const [ready, setReady] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [day, setDay] = useState("");
  const busy = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const format = (value: number) => value.toLocaleString(language === "uk" ? "uk-UA" : language === "en" ? "en-US" : "ru-RU");

  useEffect(() => {
    const refresh = () => {
      setDay(rewardDayKey());
      if (busy.current) return;
      try {
        setState(parseRewardState(localStorage.getItem(REWARD_STORAGE_KEY)));
        setError(false);
      } catch {
        setError(true);
      }
      setReady(true);
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    const midnightCheck = window.setInterval(refresh, 30_000);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      window.clearInterval(midnightCheck);
      window.clearTimeout(timer.current);
    };
  }, []);

  const alreadySpun = state.lastSpinDay === day;
  const spin = () => {
    if (!ready || error || busy.current || alreadySpun) return;
    busy.current = true;
    setResult(null);
    try {
      // Re-read before awarding, including changes made in another tab.
      const current = parseRewardState(localStorage.getItem(REWARD_STORAGE_KEY));
      const today = rewardDayKey();
      setDay(today);
      if (current.lastSpinDay === today) {
        setState(current);
        busy.current = false;
        return;
      }
      const prize = pickRewardPrize();
      const next = applyRewardSpin(current, prize, today);
      // Save before the animation so navigation/reload cannot discard the award.
      localStorage.setItem(REWARD_STORAGE_KEY, JSON.stringify(next));
      setSpinning(true);
      timer.current = window.setTimeout(() => {
        setState(next);
        setResult(prize);
        setSpinning(false);
        busy.current = false;
      }, 900);
    } catch {
      setError(true);
      busy.current = false;
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-4">
      <section className="panel overflow-hidden p-5">
        <div className="flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-blue-soft uppercase">
          <Gift className="size-4" /> {t("rewards.club")}
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-fg">{t("rewards.title")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("rewards.intro")}</p>
        <div className="mt-5 rounded-2xl border border-white/10 bg-black/20 p-4 text-center">
          <p className="text-xs text-dim">{t("rewards.balance")}</p>
          <p className="mt-1 flex items-center justify-center gap-2 text-3xl font-extrabold text-blue-soft">
            <Coins className="size-7" /> {ready && !error ? format(state.points) : "—"}
          </p>
          <p className="text-xs text-dim">{t("rewards.notMoney")}</p>
        </div>
      </section>

      <section className="panel p-5" aria-busy={spinning}>
        <div className="mx-auto grid max-w-xs grid-cols-2 gap-2">
          {REWARD_PRIZES.map((prize) => (
            <div key={prize} className={`rounded-xl border px-3 py-3 text-center ${result === prize && !spinning ? "border-blue-soft bg-blue/15" : "border-white/10 bg-white/5"}`}>
              <div className="text-lg font-extrabold text-fg">{format(prize)}</div>
              <div className="text-[11px] text-dim">{t("rewards.points")}</div>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={spin}
          disabled={!ready || error || spinning || alreadySpun}
          className="btn-prime mt-4 flex min-h-12 w-full items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCw className={`size-4 ${spinning ? "animate-spin motion-reduce:animate-none" : ""}`} />
          {spinning ? t("rewards.spinning") : alreadySpun ? t("rewards.tomorrow") : t("rewards.spin")}
        </button>
        {error ? <p role="alert" className="mt-3 text-sm text-red-400">{t("rewards.storageError")}</p> : null}
        {result !== null && !spinning ? (
          <p role="status" className="mt-3 rounded-xl border border-blue/20 bg-blue/5 px-3 py-3 text-center text-sm font-semibold text-blue-soft">
            <Sparkles className="mr-1 inline size-4" />
            {t("rewards.result", { prize: format(result) })}
          </p>
        ) : null}
        <p className="mt-3 text-center text-xs text-dim">
          {alreadySpun ? t("rewards.nextDay") : t("rewards.free")}
        </p>
      </section>

      <section className="panel p-4">
        <h2 className="font-bold text-fg">{t("rewards.history")}</h2>
        {state.history.length ? (
          <div className="mt-3 space-y-2">
            {state.history.map((entry, index) => (
              <div key={`${entry.day}-${index}`} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-sm">
                <span className="text-muted">{entry.day}</span>
                <b className="text-fg">+{format(entry.prize)} {t("rewards.points")}</b>
              </div>
            ))}
          </div>
        ) : <p className="mt-2 text-sm text-dim">{ready ? t("rewards.empty") : t("gate.loadingAccess")}</p>}
      </section>

      <p className="px-1 text-xs leading-relaxed text-dim">{t("rewards.disclaimer")}</p>
    </div>
  );
}
