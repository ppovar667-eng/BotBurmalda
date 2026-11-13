import assert from "node:assert/strict";
import test from "node:test";
import {
  classifySignalAttempt,
  markSignalUnverified,
  readSignalJournal,
  markExpiredPendingSignals,
  recordSignalOutcome,
  recordSignalStarted,
  readSignalJournalTotals,
  recentlyUsedSignalSymbols,
  signalJournalCsv,
  signalRecordId,
  signalPriceMove,
  summarizeSignals,
  type StartedSignal,
  type SignalJournalEntry,
} from "./signal-journal.ts";

const values = new Map<string, string>();
const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const fakeWindow = {
  localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  },
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
} as unknown as Window;

Object.defineProperty(globalThis, "window", {
  value: fakeWindow,
  configurable: true,
});

test("signal records are local, idempotent, and settle only once", () => {
  const signal: StartedSignal = {
    id: "",
    symbol: "EURUSD_otc",
    name: 'EUR/USD "OTC"',
    group: "fx",
    direction: "call",
    openPrice: 1.0842,
    payout: 92,
    seconds: 60,
    analysisSeconds: 60,
    step: 0,
    startedAt: 1_750_000_000_000,
    ruleScore: 0.31,
    aiConfidence: 84,
    aiProbability: 0.64,
    aiExpectedValue: 0.22,
    aiBrierScore: 0.19,
    aiBaselineBrier: 0.25,
    aiSamples: 420,
    aiValidationTrades: 18,
    aiValidationReturn: 0.14,
    strategyVersion: "direct-ai-v1",
    note: "Trend agrees",
    bars: [[1.08, 1.09, 1.07, 1.0842]],
  };
  signal.id = signalRecordId(signal);

  assert.equal(recordSignalStarted(signal), true);
  assert.equal(recordSignalStarted(signal), true);
  assert.equal(readSignalJournal().length, 1);
  assert.equal(recordSignalOutcome(signal.id, 1.085, "win"), true);
  assert.equal(recordSignalOutcome(signal.id, 1.086, "loss"), false);
  assert.equal(readSignalJournal()[0].outcome, "win");
  assert.equal(readSignalJournal()[0].aiProbability, 0.64);
  assert.equal(readSignalJournal()[0].aiConfidence, 84);

  const oldJournal = Array.from({ length: 500 }, (_, index) => ({
    ...signal,
    id: `legacy-${index}`,
    closePrice: signal.openPrice + 0.001,
    settledAt: signal.startedAt + index + 1,
    outcome: "win" as const,
  }));
  values.set("vprime_signal_journal_v1", JSON.stringify(oldJournal));
  assert.equal(readSignalJournalTotals().settled, 500);

  const afterLimit = { ...signal, id: "after-limit", startedAt: signal.startedAt + 10_000 };
  assert.equal(recordSignalStarted(afterLimit), true);
  assert.equal(recordSignalOutcome(afterLimit.id, afterLimit.openPrice - 0.001, "loss"), true);
  assert.equal(readSignalJournal().length, 500);
  assert.deepEqual(readSignalJournalTotals(), {
    settled: 501,
    wins: 500,
    losses: 1,
    draws: 0,
    hitRate: (500 / 501) * 100,
  });
});

test("journal statistics use payout-aware break-even and one-unit returns", () => {
  const base: Omit<SignalJournalEntry, "id" | "outcome" | "payout"> = {
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    group: "fx",
    direction: "call",
    openPrice: 1.08,
    seconds: 60,
    analysisSeconds: 60,
    step: 0,
    startedAt: 1,
    ruleScore: 0.3,
    strategyVersion: "consensus-filter-v1",
    note: "",
    bars: [],
  };
  const entries: SignalJournalEntry[] = [
    { ...base, id: "win", payout: 92, outcome: "win" },
    { ...base, id: "loss", payout: 80, outcome: "loss" },
    { ...base, id: "draw", payout: 92, outcome: "draw" },
    { ...base, id: "pending", payout: 92, outcome: "pending" },
  ];
  const summary = summarizeSignals(entries);

  assert.equal(summary.total, 4);
  assert.equal(summary.settled, 3);
  assert.equal(summary.pending, 1);
  assert.equal(summary.decided, 2);
  assert.equal(summary.hitRate, 50);
  assert.ok(Math.abs(summary.netUnits + 0.08) < 1e-10);
  assert.ok(summary.breakEvenRate !== null && summary.breakEvenRate > 53 && summary.breakEvenRate < 55);
});

test("a loss counts only after all three overlays lose", () => {
  const attempts = [0, 1, 2, 3].map((step) => ({
    id: `loss-step-${step}`,
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    group: "fx" as const,
    direction: "call" as const,
    openPrice: 1.08,
    payout: 92,
    seconds: 60,
    analysisSeconds: 60,
    step,
    startedAt: step + 1,
    outcome: classifySignalAttempt("call", -1, step),
    strategyVersion: "test",
    note: "",
    bars: [],
  }));
  const summary = summarizeSignals(attempts);

  assert.deepEqual(attempts.map((attempt) => attempt.outcome), [
    "overlay",
    "overlay",
    "overlay",
    "loss",
  ]);
  assert.equal(summarizeSignals(attempts.slice(0, 3)).losses, 0);
  assert.equal(summarizeSignals(attempts.slice(0, 3)).hitRate, null);
  assert.equal(summary.losses, 1);
  assert.equal(summary.settled, 1);
  assert.equal(summary.decided, 1);
  assert.equal(summary.hitRate, 0);
  assert.equal(summary.netUnits, -1);
});

test("small price changes are not rounded into a draw", () => {
  const open = 1.080001;
  const lowerClose = 1.080004;
  const higherClose = 1.080006;

  assert.equal(Number(open.toFixed(5)), Number(lowerClose.toFixed(5)));
  assert.equal(signalPriceMove(open, lowerClose), 1);
  assert.equal(classifySignalAttempt("put", signalPriceMove(open, lowerClose), 3), "loss");
  assert.equal(signalPriceMove(open, higherClose), 1);
  assert.equal(classifySignalAttempt("call", signalPriceMove(open, higherClose), 3), "win");
  assert.equal(signalPriceMove(open, open), 0);
});

test("legacy draws with unequal saved prices are corrected from the verified price move", () => {
  const signal: StartedSignal = {
    id: "legacy-rounded-draw",
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    group: "fx",
    direction: "put",
    openPrice: 1.080001,
    payout: 92,
    seconds: 60,
    analysisSeconds: 60,
    step: 3,
    startedAt: 1_750_000_000_000,
    strategyVersion: "test",
    note: "",
    bars: [],
  };
  const previousJournal = values.get("vprime_signal_journal_v1");
  values.set("vprime_signal_journal_v1", JSON.stringify([
    { ...signal, closePrice: 1.080004, settledAt: signal.startedAt + 60_000, outcome: "draw" },
  ]));

  assert.equal(readSignalJournal()[0]?.outcome, "loss");
  if (previousJournal === undefined) values.delete("vprime_signal_journal_v1");
  else values.set("vprime_signal_journal_v1", previousJournal);
});

test("stored totals migrate with a legacy draw that was actually a loss", () => {
  const previousJournal = values.get("vprime_signal_journal_v1");
  const signal: StartedSignal = {
    id: "legacy-draw-total",
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    group: "fx",
    direction: "put",
    openPrice: 1.080001,
    payout: 92,
    seconds: 60,
    analysisSeconds: 60,
    step: 3,
    startedAt: 1_750_000_000_000,
    strategyVersion: "test",
    note: "",
    bars: [],
  };
  values.set("vprime_signal_journal_v1", JSON.stringify({
    version: 2,
    entries: [
      { ...signal, closePrice: 1.080004, settledAt: signal.startedAt + 60_000, outcome: "draw" },
    ],
    totals: {
      fx: { settled: 1, wins: 0, losses: 0, draws: 1, hitRate: null },
      crypto: { settled: 0, wins: 0, losses: 0, draws: 0, hitRate: null },
      stock: { settled: 0, wins: 0, losses: 0, draws: 0, hitRate: null },
      commodity: { settled: 0, wins: 0, losses: 0, draws: 0, hitRate: null },
    },
  }));

  assert.deepEqual(readSignalJournalTotals(), {
    settled: 1,
    wins: 0,
    losses: 1,
    draws: 0,
    hitRate: 0,
  });
  if (previousJournal === undefined) values.delete("vprime_signal_journal_v1");
  else values.set("vprime_signal_journal_v1", previousJournal);
});

test("a win after one or more overlays is counted once and draws end the series", () => {
  const outcomes = [
    classifySignalAttempt("put", 1, 0),
    classifySignalAttempt("put", 1, 1),
    classifySignalAttempt("put", -1, 2),
    classifySignalAttempt("call", 0, 0),
  ];

  assert.deepEqual(outcomes, ["overlay", "overlay", "win", "draw"]);
  const base: Omit<SignalJournalEntry, "id" | "outcome"> = {
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    group: "fx",
    direction: "call",
    openPrice: 1.08,
    payout: 92,
    seconds: 60,
    analysisSeconds: 60,
    step: 0,
    startedAt: 1,
    strategyVersion: "test",
    note: "",
    bars: [],
  };
  const summary = summarizeSignals([
    { ...base, id: "overlay-1", outcome: outcomes[0] },
    { ...base, id: "overlay-2", outcome: outcomes[1] },
    { ...base, id: "win", outcome: outcomes[2] },
    { ...base, id: "draw", outcome: outcomes[3] },
  ]);
  assert.equal(summary.wins, 1);
  assert.equal(summary.losses, 0);
  assert.equal(summary.draws, 1);
  assert.equal(summary.settled, 2);
  assert.equal(summary.decided, 1);
  assert.equal(summary.hitRate, 100);
  assert.equal(summary.netUnits, 0.92);
});

test("cached intermediate losses are removed once and only terminal results increase totals", () => {
  const previousJournal = values.get("vprime_signal_journal_v1");
  const signal: StartedSignal = {
    id: "cached-overlay",
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    group: "fx",
    direction: "call",
    openPrice: 1.08,
    payout: 92,
    seconds: 60,
    analysisSeconds: 60,
    step: 0,
    startedAt: 1_750_000_000_000,
    strategyVersion: "test",
    note: "",
    bars: [],
  };
  const empty = { settled: 0, wins: 0, losses: 0, draws: 0, hitRate: null };
  values.set("vprime_signal_journal_v1", JSON.stringify({
    version: 3,
    entries: [{ ...signal, closePrice: 1.079, outcome: "overlay" }],
    totals: { fx: { ...empty, settled: 1, losses: 1, hitRate: 0 }, crypto: empty, stock: empty, commodity: empty },
  }));
  const migrated = { settled: 0, wins: 0, losses: 0, draws: 0, hitRate: null };
  assert.deepEqual(readSignalJournalTotals(), migrated);
  assert.deepEqual(readSignalJournalTotals(), migrated);
  assert.equal(recordSignalOutcome(signal.id, 1.079, "overlay"), true);
  assert.deepEqual(readSignalJournalTotals(), migrated);

  const next = { ...signal, id: "new-overlay", step: 1, startedAt: signal.startedAt + 1 };
  assert.equal(recordSignalStarted(next), true);
  assert.equal(JSON.parse(values.get("vprime_signal_journal_v1")!).version, 4);
  assert.deepEqual(readSignalJournalTotals(), migrated);
  assert.equal(recordSignalOutcome(next.id, 1.079, "overlay"), true);
  assert.equal(recordSignalOutcome(next.id, 1.079, "overlay"), true);
  assert.deepEqual(readSignalJournalTotals(), migrated);

  const draw = { ...signal, id: "equal-price", startedAt: signal.startedAt + 2 };
  assert.equal(recordSignalStarted(draw), true);
  assert.equal(recordSignalOutcome(draw.id, draw.openPrice, "draw"), true);
  assert.deepEqual(readSignalJournalTotals(), { ...migrated, settled: 1, draws: 1 });
  const final = { ...signal, id: "third-overlay-loss", step: 3, startedAt: signal.startedAt + 3 };
  assert.equal(recordSignalStarted(final), true);
  assert.equal(recordSignalOutcome(final.id, 1.079, "loss"), true);
  assert.equal(recordSignalOutcome(final.id, 1.079, "loss"), true);
  assert.deepEqual(readSignalJournalTotals(), { settled: 2, wins: 0, losses: 1, draws: 1, hitRate: 0 });
  if (previousJournal === undefined) values.delete("vprime_signal_journal_v1");
  else values.set("vprime_signal_journal_v1", previousJournal);
});

test("recently used FX pairs are excluded while pending and cooldown outcomes are recent", () => {
  const entry = (
    id: string,
    symbol: string,
    outcome: SignalJournalEntry["outcome"],
    startedAt: number,
    settledAt?: number,
    group: SignalJournalEntry["group"] = "fx",
  ): SignalJournalEntry => ({
    id,
    symbol,
    name: symbol,
    group,
    direction: "call",
    openPrice: 1,
    payout: 92,
    seconds: 60,
    analysisSeconds: 60,
    step: 0,
    startedAt,
    ...(settledAt === undefined ? {} : { settledAt }),
    outcome,
    strategyVersion: "test",
    note: "",
    bars: [],
  });
  const symbols = recentlyUsedSignalSymbols([
    entry("recent-loss", "EURUSD_otc", "loss", 80_000, 91_000),
    entry("older-repeat", "EURUSD_otc", "win", 70_000, 88_000),
    entry("pending", "GBPUSD_otc", "pending", 1),
    entry("old", "USDJPY_otc", "win", 70_000, 79_999),
    entry("not-fx", "BTCUSD_otc", "loss", 80_000, 95_000, "crypto"),
  ], 100_000, 20_000);

  assert.deepEqual(symbols, ["EURUSD_otc", "GBPUSD_otc"]);
});

test("CSV export escapes text fields and includes candle inputs", () => {
  const csv = signalJournalCsv(readSignalJournal());
  assert.match(csv, /EUR\/USD ""OTC""/);
  assert.match(csv, /"candles"/);
  assert.match(csv, /"analysisSeconds"/);
  assert.match(csv, /"aiConfidence"/);
  assert.match(csv, /"aiProbability"/);
  assert.match(csv, /\[\[1\.08,1\.09,1\.07,1\.0842\]\]/);
});

test("expired pending signals become unverified and stay out of hit-rate totals", () => {
  const signal: StartedSignal = {
    id: "",
    symbol: "GBPUSD_otc",
    name: "GBP/USD OTC",
    group: "fx",
    direction: "put",
    openPrice: 1.27,
    payout: 80,
    seconds: 60,
    analysisSeconds: 60,
    step: 0,
    startedAt: 1_750_000_100_000,
    ruleScore: 0.2,
    strategyVersion: "expiry-adaptive-filter-v1",
    note: "",
    bars: [],
  };
  signal.id = signalRecordId(signal);
  recordSignalStarted(signal);

  const entries = markExpiredPendingSignals(signal.startedAt + signal.seconds * 1000 + 120_001, 120_000);
  const saved = entries.find((entry) => entry.id === signal.id);

  assert.equal(saved?.outcome, "unverified");
  const summary = summarizeSignals(saved ? [saved] : []);
  assert.equal(summary.unverified, 1);
  assert.equal(summary.settled, 0);
  assert.equal(summary.hitRate, null);
});

test("batch tags persist and an unverifiable batch result is never given a made-up close price", () => {
  values.clear();
  const signal: StartedSignal = {
    id: "",
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    group: "fx",
    direction: "call",
    openPrice: 1.08,
    payout: 92,
    seconds: 120,
    analysisSeconds: 120,
    step: 0,
    startedAt: 1_760_000_000_000,
    batchRunId: "signal-test-local",
    batchPosition: 7,
    strategyVersion: "batch-test",
    note: "",
    bars: [],
  };
  signal.id = signalRecordId(signal);
  assert.equal(recordSignalStarted(signal), true);
  assert.equal(readSignalJournal()[0].batchRunId, "signal-test-local");
  assert.equal(readSignalJournal()[0].batchPosition, 7);

  assert.equal(markSignalUnverified(signal.id, signal.startedAt + 130_000), true);
  const saved = readSignalJournal()[0];
  assert.equal(saved.outcome, "unverified");
  assert.equal(saved.closePrice, undefined);
  assert.equal(saved.settledAt, signal.startedAt + 130_000);
  assert.match(signalJournalCsv([saved]), /"batchPosition"/);
});

test.after(() => {
  if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
  else Reflect.deleteProperty(globalThis, "window");
});