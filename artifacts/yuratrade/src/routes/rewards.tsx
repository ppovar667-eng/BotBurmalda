import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Sparkles, Coins, RotateCw } from "lucide-react";
import { useLanguage } from "@/lib/language";
import { parseRewardState, REWARD_PRIZES, REWARD_STORAGE_KEY } from "@/lib/rewards";
import { readRewards, spinRewards } from "@/lib/rewards-api";
import { usePocket } from "@/lib/pocket";

export const Route = createFileRoute("/rewards")({
  component: RewardsRoute,
  head: () => ({ meta: [{ title: "Колесо фортуны · PRIME BOT" }] }),
});

function RewardsRoute() {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><RewardsPage /></QueryClientProvider>;
}

function RewardsPage() {
  const { language, t } = useLanguage();
  const { id } = usePocket();
  const client = useQueryClient();
  const queryKey = ["rewards", id] as const;
  const query = useQuery({
    queryKey,
    queryFn: () => readRewards(),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const state = query.data;
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  const [legacyPoints, setLegacyPoints] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const locale = language === "uk" ? "uk-UA" : language === "en" ? "en-US" : "ru-RU";
  const format = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 2 });
  const formatDate = (value: number) => new Date(value).toLocaleString(locale);
  const mutation = useMutation({
    mutationFn: () => spinRewards(),
    retry: false,
    onMutate: () => {
      setResult(null);
      setSpinning(true);
    },
    onSuccess: (next) => {
      client.setQueryData(queryKey, next);
      timer.current = window.setTimeout(() => {
        setResult(next.history[0]?.prize ?? null);
        setSpinning(false);
      }, 900);
    },
    onError: () => {
      setSpinning(false);
      // If a response was lost after commit, reload the saved result; never re-spin.
      void client.invalidateQueries({ queryKey });
    },
  });

  useEffect(() => {
    // Keep old device-only points separate: never trust them as server awards.
    try {
      const raw = localStorage.getItem(REWARD_STORAGE_KEY);
      if (raw) setLegacyPoints(parseRewardState(raw).points);
    } catch {
      // The old value is left untouched; it is not used for eligibility or awards.
    }
    return () => {
      window.clearTimeout(timer.current);
    };
  }, []);

  const multiplier = state?.multiplier ?? 1;
  const error = query.isError || mutation.isError;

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
          <p data-testid="text-reward-balance" className="mt-1 flex items-center justify-center gap-2 text-3xl font-extrabold text-blue-soft">
            <Coins className="size-7" /> {state ? format(state.points) : "—"}
          </p>
          <p className="text-xs text-dim">{t("rewards.notMoney")}</p>
        </div>
      </section>

      <section className="panel space-y-3 p-5" data-testid="status-reward-access">
        <h2 className="font-bold text-fg">{t("rewards.accessTitle")}</h2>
        <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{t("rewards.rules")}</p>
        {state ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
            <p>{t("rewards.confirmedDeposits", { amount: format(state.recentRub) })}</p>
            <p data-testid="text-reward-multiplier" className="mt-1 font-bold text-blue-soft">{t("rewards.multiplier", { value: multiplier })}</p>
            <p className="mt-1 text-muted">
              {state.active && state.accessUntil
                ? t("rewards.accessUntil", { date: formatDate(state.accessUntil), count: state.remainingSpins })
                : t("rewards.locked")}
            </p>
            {state.active && !state.canSpin && state.nextSpinAt ? (
              <p className="mt-1 text-muted">{t("rewards.nextSpinAt", { date: formatDate(state.nextSpinAt) })}</p>
            ) : null}
          </div>
        ) : <p role="status" className="text-sm text-muted">{t("rewards.checking")}</p>}
        <button
          type="button"
          data-testid="button-refresh-rewards"
          className="text-sm font-semibold text-blue-soft disabled:opacity-50"
          disabled={query.isFetching || mutation.isPending || spinning}
          onClick={() => { mutation.reset(); void query.refetch(); }}
        >
          {query.isFetching ? t("rewards.checking") : t("rewards.refresh")}
        </button>
        <p className="text-xs leading-relaxed text-dim">{t("rewards.trackingNote")}</p>
      </section>

      <section className="panel p-5" aria-busy={spinning}>
        <div className="mx-auto grid max-w-xs grid-cols-2 gap-2">
          {REWARD_PRIZES.map((prize) => (
            <div key={prize} className={`rounded-xl border px-3 py-3 text-center ${result === prize * multiplier && !spinning ? "border-blue-soft bg-blue/15" : "border-white/10 bg-white/5"}`}>
              <div className="text-lg font-extrabold text-fg">{format(prize * multiplier)}</div>
              <div className="text-[11px] text-dim">{t("rewards.points")}</div>
            </div>
          ))}
        </div>
        <button
          type="button"
          data-testid="button-spin-rewards"
          onClick={() => mutation.mutate()}
          disabled={!state?.canSpin || query.isError || spinning || mutation.isPending}
          className="btn-prime mt-4 flex min-h-12 w-full items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCw className={`size-4 ${spinning ? "animate-spin motion-reduce:animate-none" : ""}`} />
          {spinning ? t("rewards.spinning") : !state?.active ? t("rewards.depositToSpin") : !state.canSpin ? t("rewards.tomorrow") : t("rewards.spin")}
        </button>
        {error ? <p role="alert" data-testid="status-reward-error" className="mt-3 text-sm text-red-400">{t("rewards.serverError")}</p> : null}
        {result !== null && !spinning ? (
          <p role="status" data-testid="text-reward-result" className="mt-3 rounded-xl border border-blue/20 bg-blue/5 px-3 py-3 text-center text-sm font-semibold text-blue-soft">
            <Sparkles className="mr-1 inline size-4" />
            {t("rewards.result", { prize: format(result) })}
          </p>
        ) : null}
        <p className="mt-3 text-center text-xs text-dim">
          {t("rewards.dailyLimit")}
        </p>
      </section>

      <section className="panel p-4">
        <h2 className="font-bold text-fg">{t("rewards.history")}</h2>
        {state?.history.length ? (
          <div className="mt-3 space-y-2">
            {state.history.map((entry, index) => (
              <div key={`${entry.at}-${index}`} data-testid={`row-reward-${entry.at}`} className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm">
                <span className="text-muted">{formatDate(entry.at)}</span>
                <b className="shrink-0 text-fg">+{format(entry.prize)} · ×{entry.multiplier}</b>
              </div>
            ))}
          </div>
        ) : <p className="mt-2 text-sm text-dim">{query.isPending ? t("gate.loadingAccess") : t("rewards.empty")}</p>}
      </section>

      {legacyPoints !== null ? (
        <p className="px-1 text-xs leading-relaxed text-dim">{t("rewards.legacyPoints", { amount: format(legacyPoints) })}</p>
      ) : null}
      <p className="px-1 text-xs leading-relaxed text-dim">{t("rewards.disclaimer")}</p>
    </div>
  );
}
