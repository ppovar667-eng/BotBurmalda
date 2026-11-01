import assert from "node:assert/strict";
import test from "node:test";
import {
  activeGeminiModel,
  acceptsMarketAiReview,
  analyzeMarketCandidates,
  GEMINI_MAX_OUTPUT_TOKENS,
  DIRECT_AI_HISTORY_CANDLES,
  DIRECT_AI_MODEL,
  DIRECT_AI_SYSTEM_PROMPT,
  geminiGenerationConfig,
  isMarketAiTimeout,
  marketAiApiErrorMessage,
  MIN_DIRECT_AI_CANDLES,
  parseMarketAiReview,
  PROXY_AI_MODEL,
  requestMarketAiReviewOnce,
} from "./market-ai.server.ts";
import type { MarketCandle } from "./signal-model.server.ts";
import { SIGNAL_ANALYSIS_TIMEOUT_MS } from "./signal-config.ts";

test("market analysis requires the managed Replit Gemini integration", () => {
  assert.equal(DIRECT_AI_MODEL, "gemini-3.8-flash");
  assert.throws(
    () => activeGeminiModel({ GEMINI_PRIMARY_API_KEY: "unused", GEMINI_API_KEY: "unused" }),
    /Gemini от Replit не настроен/,
  );
  assert.deepEqual(
    activeGeminiModel({
      AI_INTEGRATIONS_GEMINI_BASE_URL: "https://gemini.invalid",
      AI_INTEGRATIONS_GEMINI_API_KEY: "managed-key",
      GEMINI_PRIMARY_API_KEY: "unused",
    }),
    {
      model: "gemini-3.8-flash",
      label: "Gemini 3.8 Flash",
      proxyBaseUrl: "https://gemini.invalid",
    },
  );
});

test("proxy Gemini Flash keeps the required output token limit without extra reasoning delay", () => {
  const proxyConfig = geminiGenerationConfig("system", PROXY_AI_MODEL);
  const directConfig = geminiGenerationConfig("system", DIRECT_AI_MODEL);
  assert.equal(PROXY_AI_MODEL, "gemini-3.8-flash");
  assert.equal(proxyConfig.maxOutputTokens, GEMINI_MAX_OUTPUT_TOKENS);
  assert.equal(directConfig.maxOutputTokens, GEMINI_MAX_OUTPUT_TOKENS);
});

test("Gemini gateway deadline responses are recognized as timeouts", () => {
  assert.equal(isMarketAiTimeout({ status: 408 }), true);
  assert.equal(isMarketAiTimeout({ status: 504 }), true);
  assert.equal(isMarketAiTimeout({ status: 503 }), false);
  const timeout = new Error("request deadline");
  timeout.name = "TimeoutError";
  assert.equal(isMarketAiTimeout(timeout), true);
});

const validReview = JSON.stringify({
  decision: "signal",
  symbol: "EURUSD_otc",
  direction: "call",
  confidence: 84,
  explanation: {
    pairSelection: "В запросе была одна пара, сравнения с другими не было.",
    candleEvidence: "Несколько последних свечей закрылись выше открытия, диапазон не расширяется.",
    directionRationale: "Последовательность свечей поддерживает краткосрочное движение вверх.",
    riskFactors: "Короткий горизонт и смена импульса могут опровергнуть этот сценарий.",
    invalidation: "Сценарий ослабнет, если следующие свечи закрепятся ниже недавних минимумов.",
  },
});

function risingCandles(count: number, startTime = 6_000, interval = 60): MarketCandle[] {
  const candles: MarketCandle[] = [];
  let close = 1;
  for (let index = 0; index < count; index += 1) {
    const open = close;
    close += 0.0001;
    candles.push({
      time: startTime + index * interval,
      open,
      high: close + 0.00005,
      low: open - 0.00005,
      close,
    });
  }
  return candles;
}

test("direct AI review accepts only an allowed pair with a valid structured response", () => {
  const review = parseMarketAiReview(validReview, ["EURUSD_otc"]);
  assert.equal(review?.decision, "signal");
  if (review?.decision !== "signal") return;
  assert.equal(review.symbol, "EURUSD_otc");
  assert.equal(review.confidence, 84);
  assert.match(review.explanation, /свечей/);
});

test("direct AI review rejects malformed responses and pairs outside the candidate pool", () => {
  assert.equal(parseMarketAiReview("not json", ["EURUSD_otc"]), null);
  assert.equal(parseMarketAiReview(validReview, ["GBPUSD_otc"]), null);
  assert.equal(
    parseMarketAiReview(JSON.stringify({ decision: "signal", symbol: "EURUSD_otc" }), ["EURUSD_otc"]),
    null,
  );
});

test("direct AI review normalizes common JSON variations without changing the allowed pair", () => {
  const response = `\`\`\`json
${JSON.stringify({
  result: {
    status: "SIGNAL",
    pair: "EUR/USD OTC",
    side: "CALL (up)",
    confidence: "0.84",
    analysis: {
      pair_selection: "В запросе была одна пара.",
      candle_evidence: "Последние свечи закрылись выше открытия. ".repeat(12),
      direction_rationale: "Свечи поддерживают движение вверх.",
      risk_factors: "Импульс может быстро измениться.",
      invalidation: "Сценарий ослабнет при движении вниз.",
    },
    providerMetadata: { version: 2 },
  },
})}
\`\`\``;

  const review = parseMarketAiReview(response, ["EURUSD_otc"]);
  assert.equal(review?.decision, "signal");
  if (review?.decision !== "signal") return;
  assert.equal(review.symbol, "EURUSD_otc");
  assert.equal(review.direction, "call");
  assert.equal(review.confidence, 84);
  assert.ok(review.explanation.length > 240);
});

test("direct AI review rejects an unknown symbol even when the response is otherwise usable", () => {
  const response = JSON.stringify({
    decision: "signal",
    symbol: "GBPUSD_otc",
    direction: "put",
    confidence: 82,
    explanation: { candleEvidence: "Свечи снижаются." },
  });
  assert.equal(parseMarketAiReview(response, ["EURUSD_otc"]), null);
});

test("a direct AI signal uses the AI decision without a confidence threshold or classifier agreement", () => {
  const review = parseMarketAiReview(validReview, ["EURUSD_otc"]);
  assert.ok(review);
  assert.equal(acceptsMarketAiReview(review, ["EURUSD_otc"]), true);
  assert.equal(acceptsMarketAiReview(review, ["GBPUSD_otc"]), false);

  const lowerConfidence = parseMarketAiReview(
    JSON.stringify({ ...JSON.parse(validReview), confidence: 0 }),
    ["EURUSD_otc"],
  );
  assert.equal(acceptsMarketAiReview(lowerConfidence, ["EURUSD_otc"]), true);
});

test("Gemini receives one pair, technical context, and no abstention option or confidence threshold", () => {
  assert.match(DIRECT_AI_SYSTEM_PROMPT, /одну OTC-валютную пару/);
  assert.match(DIRECT_AI_SYSTEM_PROMPT, /до 64 последних закрытых OHLC-свечей выбранного интервала/);
  assert.match(DIRECT_AI_SYSTEM_PROMPT, /Подстраивай прогноз под expirySeconds/);
  assert.match(DIRECT_AI_SYSTEM_PROMPT, /ADX 14 и \+DI\/-DI/);
  assert.match(DIRECT_AI_SYSTEM_PROMPT, /старшим таймфреймом/);
  assert.match(DIRECT_AI_SYSTEM_PROMPT, /четырьмя свечами ранее/);
  assert.match(DIRECT_AI_SYSTEM_PROMPT, /выбери направление вверх или вниз/);
  assert.doesNotMatch(DIRECT_AI_SYSTEM_PROMPT, /\bpass\b|abstain|no_signal/i);
  assert.doesNotMatch(DIRECT_AI_SYSTEM_PROMPT, /порог уверенности/);
  assert.equal(DIRECT_AI_HISTORY_CANDLES, 128);
});

test("analysis request transfers verified OHLC, indicators, quality, higher timeframe, and quote context", async () => {
  const candles = risingCandles(101);
  const last = candles.at(-1)!;
  let userContent = "";
  const result = await analyzeMarketCandidates(
    120,
    60,
    [{
      symbol: "EURUSD_otc",
      name: "EUR/USD OTC",
      candles,
      currentPrice: 1.12345,
      quoteAgeMs: 125,
    }],
    {
      nowSeconds: last.time + 30,
      request: async (messages) => {
        userContent = messages.find((message) => message.role === "user")?.content ?? "";
        return {
          choices: [{ message: { content: validReview }, finish_reason: "stop" }],
        };
      },
    },
  );

  assert.equal(result.decision, "signal");
  const input = JSON.parse(userContent) as {
    symbol: string;
    expirySeconds: number;
    candleSeconds: number;
    currentPrice: number;
    quoteAgeMs: number;
    trend: {
      direction: string;
      latestClose: number;
      closeFourCandlesEarlier: number;
      changePercent: number;
    };
    volatility: { periodCandles: number; standardDeviation: number };
    quoteVsLastCloseBps: number;
    dataQuality: {
      closedCandleCount: number;
      latestClosedCandleTime: number | null;
      missingIntervals: number;
      isFresh: boolean;
    };
    technicalIndicators: {
      ema: { ema50Slope5Bps: number | null };
      rsi14: number | null;
      directionalMovement: {
        adx14: number | null;
        plusDi14: number | null;
        minusDi14: number | null;
      };
    };
    higherTimeframe: {
      candleSeconds: number;
      candles: Array<{ time: number; open: number; high: number; low: number; close: number }>;
      technicalIndicators: { recentReturnBps: { bars14: number | null } };
    } | null;
    closes: number[];
    candles: Array<{ time: number; open: number; high: number; low: number; close: number }>;
  };
  assert.equal(input.symbol, "EURUSD_otc");
  assert.equal(input.expirySeconds, 120);
  assert.equal(input.candleSeconds, 60);
  assert.equal(input.currentPrice, 1.12345);
  assert.equal(input.quoteAgeMs, 125);
  assert.equal(input.closes.length, 64);
  assert.equal(input.candles.length, 64);
  assert.equal(input.candles[0]?.time, candles[36]?.time);
  assert.equal(input.dataQuality.closedCandleCount, 100);
  assert.equal(input.dataQuality.latestClosedCandleTime, candles[99]?.time);
  assert.equal(input.dataQuality.missingIntervals, 0);
  assert.equal(input.dataQuality.isFresh, true);
  assert.ok(Number.isFinite(input.quoteVsLastCloseBps));
  assert.notEqual(input.technicalIndicators.ema.ema50Slope5Bps, null);
  assert.equal(input.technicalIndicators.rsi14, 100);
  assert.ok(input.technicalIndicators.directionalMovement.adx14! > 20);
  assert.ok(
    input.technicalIndicators.directionalMovement.plusDi14! >
      input.technicalIndicators.directionalMovement.minusDi14!,
  );
  assert.equal(input.higherTimeframe?.candleSeconds, 300);
  assert.equal(input.higherTimeframe?.candles.length, 16);
  assert.ok(input.higherTimeframe?.technicalIndicators.recentReturnBps.bars14! > 0);
  assert.equal(input.trend.latestClose, input.closes.at(-1));
  assert.equal(input.trend.closeFourCandlesEarlier, input.closes.at(-5));
  assert.ok(input.trend.changePercent > 0);
  assert.equal(input.volatility.periodCandles, 12);
  assert.ok(input.volatility.standardDeviation > 0);
});

test("the updated AI analysis uses matched 5- and 15-minute candle contexts", async () => {
  for (const scenario of [
    { expirySeconds: 5 * 60, candleSeconds: 300, higherSeconds: 900 },
    { expirySeconds: 60 * 60, candleSeconds: 900, higherSeconds: 3_600 },
  ]) {
    const candles = risingCandles(64, 6_000, scenario.candleSeconds);
    const last = candles.at(-1)!;
    let userContent = "";
    const result = await analyzeMarketCandidates(
      scenario.expirySeconds,
      scenario.candleSeconds,
      [{
        symbol: "EURUSD_otc",
        name: "EUR/USD OTC",
        candles,
        currentPrice: last.close,
        quoteAgeMs: 0,
      }],
      {
        nowSeconds: last.time + scenario.candleSeconds + 30,
        request: async (messages) => {
          userContent = messages.find((message) => message.role === "user")?.content ?? "";
          return { choices: [{ message: { content: validReview }, finish_reason: "stop" }] };
        },
      },
    );
    const input = JSON.parse(userContent) as {
      expirySeconds: number;
      candleSeconds: number;
      higherTimeframe: { candleSeconds: number } | null;
    };
    assert.equal(result.decision, "signal");
    assert.equal(input.expirySeconds, scenario.expirySeconds);
    assert.equal(input.candleSeconds, scenario.candleSeconds);
    assert.equal(input.higherTimeframe?.candleSeconds, scenario.higherSeconds);
  }
});

test("weak ADX is passed to Gemini instead of suppressing the signal", async () => {
  const candles = Array.from({ length: 64 }, (_, index) => ({
    time: 6_000 + index * 60,
    open: 1.1,
    high: 1.10005,
    low: 1.09995,
    close: 1.1,
  }));
  let input: unknown;
  const readInput = () => input as {
    technicalIndicators: {
      directionalMovement: { adx14: number | null };
    };
  };
  const result = await analyzeMarketCandidates(
    120,
    60,
    [{
      symbol: "EURUSD_otc",
      name: "EUR/USD OTC",
      candles,
      currentPrice: 1.1,
      quoteAgeMs: 0,
    }],
    {
      nowSeconds: candles.at(-1)!.time + 30,
      request: async (messages) => {
        input = JSON.parse(messages.find((message) => message.role === "user")?.content ?? "{}");
        return { choices: [{ message: { content: validReview }, finish_reason: "stop" }] };
      },
    },
  );

  assert.equal(result.decision, "signal");
  assert.ok(readInput().technicalIndicators.directionalMovement.adx14! < 20);
});

test("minimum history keeps indicators available for Gemini", async () => {
  const candles = risingCandles(31);
  let input: unknown;
  const readInput = () => input as {
    technicalIndicators: {
      directionalMovement: { adx14: number | null };
    };
  };
  const result = await analyzeMarketCandidates(
    120,
    60,
    [{
      symbol: "EURUSD_otc",
      name: "EUR/USD OTC",
      candles,
      currentPrice: candles.at(-1)!.close,
      quoteAgeMs: 0,
    }],
    {
      nowSeconds: candles.at(-1)!.time + 60,
      request: async (messages) => {
        input = JSON.parse(messages.find((message) => message.role === "user")?.content ?? "{}");
        return { choices: [{ message: { content: validReview }, finish_reason: "stop" }] };
      },
    },
  );

  assert.equal(result.decision, "signal");
  assert.ok(Number.isFinite(readInput().technicalIndicators.directionalMovement.adx14));
});

test("analysis submits only one pair even when multiple candidates are provided", async () => {
  const candles = risingCandles(30);
  const last = candles.at(-1)!;
  let userContent = "";
  await analyzeMarketCandidates(
    120,
    60,
    [
      {
        symbol: "EURUSD_otc",
        name: "EUR/USD OTC",
        candles,
        currentPrice: 1.1,
        quoteAgeMs: 0,
      },
      {
        symbol: "GBPUSD_otc",
        name: "GBP/USD OTC",
        candles,
        currentPrice: 1.2,
        quoteAgeMs: 0,
      },
    ],
    {
      nowSeconds: last.time + 60,
      request: async (messages) => {
        userContent = messages.find((message) => message.role === "user")?.content ?? "";
        return { choices: [{ message: { content: validReview }, finish_reason: "STOP" }] };
      },
    },
  );
  const input = JSON.parse(userContent) as { symbol: string; pair: string };
  assert.equal(input.symbol, "EURUSD_otc");
  assert.equal(input.pair, "EUR/USD OTC");
});

test("managed Gemini is used first and retried only after an error", async () => {
  const candles = risingCandles(40);
  const last = candles.at(-1)!;
  let primaryCalls = 0;
  let fallbackCalls = 0;
  const result = await analyzeMarketCandidates(
    120,
    60,
    [{
      symbol: "EURUSD_otc",
      name: "EUR/USD OTC",
      candles,
      currentPrice: candles.at(-1)!.close,
      quoteAgeMs: 0,
    }],
    {
      nowSeconds: last.time + 60,
      request: async () => {
        primaryCalls += 1;
        throw new Error("primary provider unavailable");
      },
      fallbackRequest: async () => {
        fallbackCalls += 1;
        return { choices: [{ message: { content: validReview }, finish_reason: "STOP" }] };
      },
    },
  );

  assert.equal(result.decision, "signal");
  assert.equal(primaryCalls, 1);
  assert.equal(fallbackCalls, 1);
});

test("a successful primary Gemini response does not call the fallback", async () => {
  const candles = risingCandles(40);
  const last = candles.at(-1)!;
  let fallbackCalls = 0;
  const result = await analyzeMarketCandidates(
    120,
    60,
    [{
      symbol: "EURUSD_otc",
      name: "EUR/USD OTC",
      candles,
      currentPrice: candles.at(-1)!.close,
      quoteAgeMs: 0,
    }],
    {
      nowSeconds: last.time + 60,
      request: async () => ({
        choices: [{ message: { content: validReview }, finish_reason: "STOP" }],
      }),
      fallbackRequest: async () => {
        fallbackCalls += 1;
        return { choices: [{ message: { content: validReview }, finish_reason: "STOP" }] };
      },
    },
  );

  assert.equal(result.decision, "signal");
  assert.equal(fallbackCalls, 0);
});

test("the primary Gemini request receives the full remaining analysis budget", async () => {
  const candles = risingCandles(40);
  const last = candles.at(-1)!;
  const budget = 8_000;
  let receivedTimeout: number | undefined;
  const result = await analyzeMarketCandidates(
    120,
    60,
    [{
      symbol: "EURUSD_otc",
      name: "EUR/USD OTC",
      candles,
      currentPrice: candles.at(-1)!.close,
      quoteAgeMs: 0,
    }],
    {
      nowSeconds: last.time + 60,
      timeoutMs: budget,
      request: async (_messages, options) => {
        receivedTimeout = options?.timeoutMs;
        return { choices: [{ message: { content: validReview }, finish_reason: "STOP" }] };
      },
    },
  );

  assert.equal(result.decision, "signal");
  assert.equal(receivedTimeout, budget);
});

test("stale candle history is rejected before calling the AI", async () => {
  const candles = risingCandles(40);
  const last = candles.at(-1)!;
  let aiCalled = false;
  const result = await analyzeMarketCandidates(
    60,
    60,
    [{
      symbol: "EURUSD_otc",
      name: "EUR/USD OTC",
      candles,
      currentPrice: 1.2,
      quoteAgeMs: 0,
    }],
    {
      nowSeconds: last.time + 60 * 5,
      request: async () => {
        aiCalled = true;
        return { choices: [{ message: { content: validReview }, finish_reason: "stop" }] };
      },
    },
  );

  assert.deepEqual(result, {
    decision: "pass",
    reason: "Последняя закрытая свеча слишком старая для надёжного анализа. Сигнал не выдан.",
  });
  assert.equal(aiCalled, false);
});

test("a quote older than two seconds is rejected before calling the AI", async () => {
  const candles = risingCandles(20);
  const last = candles.at(-1)!;
  let aiCalled = false;
  const result = await analyzeMarketCandidates(
    120,
    60,
    [{
      symbol: "EURUSD_otc",
      name: "EUR/USD OTC",
      candles,
      currentPrice: 1.2,
      quoteAgeMs: 2_001,
    }],
    {
      nowSeconds: last.time + 30,
      request: async () => {
        aiCalled = true;
        return { choices: [{ message: { content: validReview }, finish_reason: "STOP" }] };
      },
    },
  );
  assert.deepEqual(result, {
    decision: "pass",
    reason: "Текущий тик старше 2 секунд или недоступен. Сигнал не выдан.",
  });
  assert.equal(aiCalled, false);
});

test("a valid AI abstention preserves its reason for the interface", () => {
  const reason = "Направление не подтверждается последовательностью свечей.";
  assert.deepEqual(
    parseMarketAiReview(JSON.stringify({ decision: "pass", reason }), ["EURUSD_otc"]),
    { decision: "pass", reason },
  );
});

test("local data checks stop the request when a candidate has too few candles", async () => {
  const result = await analyzeMarketCandidates(60, 60, [{
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    currentPrice: 1,
    quoteAgeMs: 0,
    candles: Array.from({ length: MIN_DIRECT_AI_CANDLES - 1 }, (_, index) => ({
      time: index * 60,
      open: 1,
      high: 1.01,
      low: 0.99,
      close: 1,
    })),
  }]);

  assert.deepEqual(result, {
    decision: "pass",
    reason: `После проверки данных нужно не менее ${MIN_DIRECT_AI_CANDLES} закрытых корректных свечей на пару.`,
  });
});

test("direct AI rejects an otherwise large candle set when invalid rows leave too little history", async () => {
  const result = await analyzeMarketCandidates(60, 60, [{
    symbol: "EURUSD_otc",
    name: "EUR/USD OTC",
    currentPrice: 1,
    quoteAgeMs: 0,
    candles: [
      ...Array.from({ length: MIN_DIRECT_AI_CANDLES - 1 }, (_, index) => ({
        time: index * 60 + 60,
        open: 1,
        high: 1.01,
        low: 0.99,
        close: 1,
      })),
      { time: 2_000, open: Number.NaN, high: 1.01, low: 0.99, close: 1 },
    ],
  }]);

  assert.equal(result.decision, "pass");
});

test("Gemini request failures produce actionable messages without exposing raw errors", () => {
  assert.equal(GEMINI_MAX_OUTPUT_TOKENS, 8_192);
  assert.match(marketAiApiErrorMessage({ status: 429 }), /ограничил запросы/);
  assert.match(marketAiApiErrorMessage({ status: 401 }), /отклонил подключение/);
  assert.match(marketAiApiErrorMessage({ status: 504 }), /Не удалось получить ответ от ИИ/);
  assert.match(marketAiApiErrorMessage({ status: 503 }), /временно недоступен/);
});

test("Gemini token-limit truncation fails explicitly instead of parsing partial JSON", async () => {
  await assert.rejects(
    requestMarketAiReviewOnce(
      async () => ({
        choices: [{
          message: { content: "{\"direction\":\"up\",\"explanation\":\"partial" },
          finish_reason: "MAX_TOKENS",
        }],
      }),
      [{ role: "user", content: "Проведи короткий анализ." }],
      ["EURUSD_otc"],
    ),
    /Gemini оборвал ответ по лимиту длины/,
  );
});

test("a valid compact Gemini response is accepted without a second classifier", () => {
  const review = parseMarketAiReview(
    JSON.stringify({
      direction: "up",
      explanation: "Цена растёт по последним закрытиям.",
      confidence: 0,
    }),
    ["EURUSD_otc"],
  );
  assert.equal(review?.decision, "signal");
  if (review?.decision !== "signal") return;
  assert.equal(review.symbol, "EURUSD_otc");
  assert.equal(review.direction, "call");
  assert.equal(review.confidence, 0);
});

test("an unparseable Gemini response fails after exactly one model request", async () => {
  let calls = 0;
  await assert.rejects(
    requestMarketAiReviewOnce(
      async () => {
      calls += 1;
        return { choices: [{ message: { content: "not valid JSON" }, finish_reason: "stop" }] };
      },
      [{ role: "user", content: "Свечи для анализа." }],
      ["EURUSD_otc"],
    ),
    /не удалось проверить/,
  );
  assert.equal(calls, 1);
});

test("a Gemini analysis request is stopped at its configured budget", async () => {
  assert.equal(SIGNAL_ANALYSIS_TIMEOUT_MS, 19_000);
  const request = async () => new Promise<{ choices: never[] }>(() => {});
  await assert.rejects(
    requestMarketAiReviewOnce(request, [], ["EURUSD_otc"], 10),
    /Не удалось получить ответ от ИИ/,
  );
});

test("analysis deadlines abort the SDK request instead of leaving it running in the background", async () => {
  let signal: AbortSignal | undefined;
  await assert.rejects(requestMarketAiReviewOnce(async (_messages, options) => {
    signal = options?.signal;
    return new Promise((_resolve, reject) => signal?.addEventListener("abort", () => reject(signal?.reason), { once: true }));
  }, [], ["EURUSD_otc"], 10), /Не удалось получить ответ от ИИ/);
  assert.equal(signal?.aborted, true);
});

test("recovery supplies its longer deadline and an abort signal to the AI request", async () => {
  const review = await requestMarketAiReviewOnce(async (_messages, options) => {
    assert.equal(options?.timeoutMs, 30000);
    assert.equal(options?.signal.aborted, false);
    return { choices: [{ message: { content: JSON.stringify({ direction: "up", explanation: "Цена растёт.", confidence: 60 }) }, finish_reason: "STOP" }] };
  }, [], ["EURUSD_otc"], 30000);
  assert.equal(review.decision, "signal");
  if (review.decision !== "signal") assert.fail("Expected a signal");
  assert.equal(review.direction, "call");
});
