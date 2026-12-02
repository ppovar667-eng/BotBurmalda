type RewardFxRate = { rate: number; date: string };
let cached: (RewardFxRate & { requestedDay: string; expires: number }) | null = null;
let pending: Promise<RewardFxRate> | null = null;

export function parseCbrUsdRate(xml: string): RewardFxRate {
  const date = /<ValCurs[^>]*Date="(\d{2}\.\d{2}\.\d{4})"/.exec(xml)?.[1];
  const usd = [...xml.matchAll(/<Valute\b[^>]*>([\s\S]*?)<\/Valute>/g)]
    .find((match) => /<CharCode>USD<\/CharCode>/.test(match[1]))?.[1];
  const amount = Number(/<Value>([\d,.\s]+)<\/Value>/.exec(usd ?? "")?.[1]?.replace(/\s/g, "").replace(",", "."));
  const nominal = Number(/<Nominal>(\d+)<\/Nominal>/.exec(usd ?? "")?.[1]);
  const rate = amount / nominal;
  if (!date || !Number.isFinite(rate) || rate <= 0) throw new Error("CBR exchange rate unavailable");
  return { rate, date };
}

export async function readRewardUsdRubRate(now = Date.now()): Promise<RewardFxRate> {
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Moscow" }).format(now);
  if (cached && cached.expires > now && cached.requestedDay === day) return cached;
  if (pending) return pending;
  pending = (async () => {
    const response = await fetch(`https://www.cbr.ru/scripts/XML_daily.asp?date_req=${encodeURIComponent(day)}`, {
      signal: AbortSignal.timeout(6_000),
    });
    if (!response.ok) throw new Error("CBR exchange rate unavailable");
    const result = parseCbrUsdRate(await response.text());
    cached = { ...result, requestedDay: day, expires: now + 3_600_000 };
    return result;
  })();
  try { return await pending; } finally { pending = null; }
}
