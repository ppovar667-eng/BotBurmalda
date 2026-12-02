import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Coins, RotateCw, Lock } from "lucide-react";
import { useLanguage } from "@/lib/language";
import { parseRewardState, REWARD_STORAGE_KEY } from "@/lib/rewards";
import { readRewards, spinRewards } from "@/lib/rewards-api";
import { usePocket } from "@/lib/pocket";
import { RewardWheel, rotationForSlot, WHEEL_SPIN_MS } from "@/components/reward-wheel";
import { REWARD_AUTOMATIC_QUERY_OPTIONS, rewardPresentationKey } from "@/lib/reward-ui-policy";

export const Route = createFileRoute("/rewards")({
  component: RewardsRoute,
  head: () => ({ meta: [{ title: "Колесо бонусов · PRIME BOT" }] }),
});

const SCHEME: readonly (readonly [number, number, number])[] = [[500, 0, 100], [100, 0, 0], [0, 0, 0]];

function RewardsRoute() {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><RewardsPage /></QueryClientProvider>;
}

type Frozen = { slots: readonly number[]; used: number; index: number; snapshotKey: string };

function RewardsPage() {
  const { language, t } = useLanguage();
  const { id } = usePocket();
  const client = useQueryClient();
  const queryKey = ["rewards", id] as const;
  const query = useQuery({
    queryKey, queryFn: () => readRewards(), ...REWARD_AUTOMATIC_QUERY_OPTIONS,
  });
  const state = query.data;
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const [rotation, setRotation] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [legacyPoints, setLegacyPoints] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const rotationRef = useRef(0);
  rotationRef.current = rotation;
  const locale = language === "uk" ? "uk-UA" : language === "en" ? "en-US" : "ru-RU";
  const format = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 2 });
  const formatDate = (value: number) => new Date(value).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const mutation = useMutation({
    mutationFn: () => spinRewards(),
    retry: false,
    onMutate: () => {
      window.clearTimeout(timer.current);
      setResult(null);
      setFrozen(null);
      setSpinning(true);
    },
    onSuccess: (next) => {
      // Server state commits immediately, independent of the animation.
      client.setQueryData(queryKey, next);
      const prize = next.history[0]?.prize ?? 0;
      // Deposit verification may have just upgraded the tier or opened a new grant.
      // Animate the actual committed award, never the stale pre-request slots.
      const slots = next.cycleRewards;
      const pos = Math.min(Math.max(next.spinPosition - 1, 0), 2);
      const index = slots[pos] === prize ? pos : Math.max(slots.indexOf(prize), 0);
      setFrozen({ slots, used: pos, index, snapshotKey: rewardPresentationKey(id, next) });
      setRotation(rotationForSlot(rotationRef.current, index, slots.length, reduced ? 0 : 4));
      timer.current = window.setTimeout(() => {
        setResult(prize);
        setSpinning(false);
      }, reduced ? 0 : WHEEL_SPIN_MS + 80);
    },
    onError: () => {
      setSpinning(false);
      // Lost response after commit: reload saved state, never re-spin.
      void client.invalidateQueries({ queryKey });
    },
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(REWARD_STORAGE_KEY);
      if (raw) setLegacyPoints(parseRewardState(raw).points);
    } catch {
      // Old device value stays untouched and is never used for awards.
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => {
      window.clearTimeout(timer.current);
      mq.removeEventListener("change", on);
    };
  }, []);

  const cycle = state?.cycleNumber ?? 1;
  const terminal = cycle >= 3;
  const busy = spinning || mutation.isPending;
  const shownFrozen = frozen && (busy || (state && frozen.snapshotKey === rewardPresentationKey(id, state))) ? frozen : null;
  const slots = shownFrozen?.slots ?? state?.cycleRewards ?? SCHEME[0];
  const used = shownFrozen ? shownFrozen.used : (state?.spinPosition ?? 0);
  const highlight = shownFrozen ? shownFrozen.index : null;
  const error = query.isError || mutation.isError || !!state?.checkUnavailable;
  const canSpin = !!state?.canSpin && !query.isError && !busy;

  useEffect(() => {
    if (busy || !frozen) return;
    if (!state || frozen.snapshotKey !== rewardPresentationKey(id, state)) {
      setFrozen(null);
      setResult(null);
    }
  }, [state, id, busy, frozen]);

  useEffect(() => {
    if (mutation.isError && query.isSuccess && query.dataUpdatedAt >= mutation.submittedAt) {
      mutation.reset();
    }
  }, [mutation.isError, mutation.submittedAt, mutation.reset, query.isSuccess, query.dataUpdatedAt]);

  useEffect(() => {
    if (!state || busy || shownFrozen) return;
    // Reopening or refreshing must show the last used sector, not a boundary.
    setRotation(rotationForSlot(0, Math.max(0, state.spinPosition - 1), 3, 0));
  }, [state?.spinPosition, state?.cycleNumber, busy, shownFrozen]);

  const reason = !state
    ? t("rewards.checking")
    : state.checkUnavailable
      ? t("rewards.checkUnavailable")
    : !state.active
      ? t("rewards.locked")
      : state.permanentAccess && !state.canSpin && state.nextSpinAt
        ? t("rewards.nextSpinAt", { date: formatDate(state.nextSpinAt) })
      : state.remainingSpins <= 0
        ? t("rewards.noSpinsLeft")
        : !state.canSpin && state.nextSpinAt
          ? t("rewards.nextSpinAt", { date: formatDate(state.nextSpinAt) })
          : null;

  const label = spinning || mutation.isPending
    ? t("rewards.spinning")
    : state?.checkUnavailable ? t("rewards.retryCheck")
    : !state?.active ? t("rewards.depositToSpin")
    : state.remainingSpins <= 0 && terminal && !state.permanentAccess ? t("rewards.finished")
    : !state.canSpin ? t("rewards.tomorrow") : state.capReached ? t("rewards.spinZero") : t("rewards.spin");

  return (
    <div className="mx-auto w-full max-w-lg space-y-4">
      <section className="panel rise overflow-hidden p-5">
        <div className="flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-blue-soft uppercase">
          <Gift className="size-4" aria-hidden="true" /> {t("rewards.club")}
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-fg">{t("rewards.title")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("rewards.intro")}</p>
        <p data-testid="text-reward-fixed-terms" className="mt-3 rounded-xl border border-blue-soft/30 bg-blue/5 p-3 text-sm leading-relaxed text-fg">
          {t("rewards.fixedTerms")}
        </p>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
          <div>
            <p className="text-xs text-dim">{t("rewards.balance")}</p>
            <p className="text-[11px] text-dim">{t("rewards.notMoney")}</p>
          </div>
          <p data-testid="text-reward-balance" className="flex items-center gap-2 font-mono text-2xl font-bold text-blue-soft tabular-nums">
            <Coins className="size-6" aria-hidden="true" /> {state ? format(state.points) : "—"}
          </p>
        </div>
      </section>

      <section className="panel rise rise-2 p-5" aria-busy={busy}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span data-testid="text-reward-cycle" className="rounded-full bg-blue/10 px-3 py-1 font-semibold text-blue-soft">{t("rewards.currentPeriod", { n: cycle })}</span>
          {state ? <span data-testid="text-reward-multiplier" className="rounded-full border border-blue-soft/30 bg-blue/10 px-3 py-1 font-bold text-blue-soft">{t("rewards.multiplier", { n: state.multiplier })}</span> : null}
        </div>
        <RewardWheel
          slots={slots}
          usedCount={used}
          rotation={rotation}
          spinning={spinning}
          reducedMotion={reduced}
          highlight={highlight}
          formatValue={format}
          unit={t("rewards.points")}
          ariaLabel={t("rewards.wheelLabel", { list: slots.map((v) => format(v)).join(", ") })}
        />
        {terminal || state?.capReached ? (
          <p data-testid="text-reward-terminal" className="mt-4 flex gap-2 rounded-xl border border-warn/30 bg-warn/5 px-3 py-2 text-sm leading-relaxed text-fg">
            <Lock className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" /> {t(state?.capReached ? "rewards.capReached" : "rewards.terminal")}
          </p>
        ) : null}
        <button
          type="button"
          data-testid="button-spin-rewards"
          onClick={() => mutation.mutate()}
          disabled={!canSpin}
          aria-describedby={reason ? "spin-reason" : undefined}
          className="btn-prime mt-4 flex min-h-12 w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-soft disabled:cursor-not-allowed"
        >
          <RotateCw aria-hidden="true" className={`size-4 ${busy ? "animate-spin motion-reduce:animate-none" : ""}`} />
          {label}
        </button>
        {reason && !busy ? <p id="spin-reason" data-testid="text-spin-reason" className="mt-2 text-center text-sm text-muted">{reason}</p> : null}
        <div aria-live="polite" role="status">
          {result !== null && !spinning ? (
            <p data-testid="text-reward-result" className="pop mt-3 rounded-xl border border-blue/25 bg-blue/5 px-3 py-3 text-center text-sm font-semibold text-blue-soft">
              {result > 0 ? t("rewards.result", { prize: format(result) }) : t("rewards.resultZero")}
            </p>
          ) : null}
        </div>
        {error ? <p role="alert" data-testid="status-reward-error" className="mt-3 text-sm text-loss">{t("rewards.serverError")}</p> : null}
        <p className="mt-3 text-center text-xs text-dim">{t("rewards.dailyLimit")}</p>
      </section>

      <section className="panel rise rise-4 space-y-3 p-5" data-testid="status-reward-access">
        <h2 className="font-bold text-fg">{t("rewards.accessTitle")}</h2>
        <p className="text-sm leading-relaxed text-muted">{t(state?.permanentAccess ? "rewards.adminRules" : "rewards.rules")}</p>
        {!error ? <p role="status" aria-live="polite" data-testid="status-reward-auto-open" className="text-sm text-blue-soft">
          {state?.permanentAccess ? t("rewards.adminPermanent") : state?.active ? t("rewards.autoOpened") : t("rewards.waitingAuto")}
        </p> : null}
        {state ? (
          <div className="space-y-1 rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
            <p data-testid="text-reward-coin-cap">{t("rewards.remainingAllowance", { remaining: format(state.remainingCoins), limit: format(state.coinCap) })}</p>
            {state.permanentAccess ? <p data-testid="text-reward-admin-access" className="font-semibold text-blue-soft">{t("rewards.adminPermanent")}</p> : <p>{t("rewards.confirmedDeposits", { amount: format(state.recentRub) })}</p>}
            {!state.permanentAccess ? <p data-testid="text-reward-checked-at" className="text-muted">
              {t("rewards.checkedAt", { date: formatDate(state.checkedAt) })}
            </p> : null}
            {!state.permanentAccess ? <p className="text-muted">
              {state.active && state.accessUntil ? t("rewards.accessUntil", { date: formatDate(state.accessUntil), count: state.remainingSpins }) : t("rewards.locked")}
            </p> : null}
          </div>
        ) : query.isPending ? (
          <div className="h-16 animate-pulse rounded-xl bg-white/5 motion-reduce:animate-none" role="status" aria-label={t("rewards.checking")} />
        ) : null}
        {error ? <button
          type="button"
          data-testid="button-refresh-rewards"
          className="btn-ghost text-sm text-blue-soft disabled:opacity-50"
          disabled={query.isFetching || busy}
          onClick={() => { mutation.reset(); setFrozen(null); setResult(null); void query.refetch(); }}
        >
          {query.isFetching ? t("rewards.checking") : t("rewards.refresh")}
        </button> : null}
        {!state?.permanentAccess ? <>
          <p className="text-xs leading-relaxed text-dim">{t("rewards.trackingNote")}</p>
          <p className="text-sm leading-relaxed text-muted">{t("rewards.autoChecks")}</p>
        </> : null}
      </section>

      <section className="panel p-4">
        <h2 className="font-bold text-fg">{t("rewards.history")}</h2>
        {state?.history.length ? (
          <ul className="mt-3 space-y-2">
            {state.history.map((entry, index) => (
              <li key={`${entry.at}-${index}`} data-testid={`row-reward-${entry.at}`} className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm">
                <span className="text-muted">{formatDate(entry.at)}</span>
                <b className={`shrink-0 font-mono tabular-nums ${entry.prize > 0 ? "text-fg" : "text-dim"}`}>+{format(entry.prize)} {t("rewards.points")}</b>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-dim">{query.isPending ? t("gate.loadingAccess") : t("rewards.empty")}</p>}
      </section>

      {legacyPoints !== null ? <p className="px-1 text-xs leading-relaxed text-dim">{t("rewards.legacyPoints", { amount: format(legacyPoints) })}</p> : null}
      <p className="px-1 text-xs leading-relaxed text-dim">{t("rewards.disclaimer")}</p>
    </div>
  );
}
