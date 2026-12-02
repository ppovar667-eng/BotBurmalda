export class PartnerApiRateLimitError extends Error {
  readonly retryAt: number;
  constructor(retryAt: number) {
    super("Partner API rate limit; automatic retry is waiting.");
    this.name = "PartnerApiRateLimitError";
    this.retryAt = retryAt;
  }
}

/** Respect provider backpressure across foreground/background calls in this process. */
export function createPartnerApiBackoff() {
  let blockedUntil = 0;
  return {
    assertReady(now = Date.now()) {
      if (now < blockedUntil) throw new PartnerApiRateLimitError(blockedUntil);
    },
    rateLimited(retryAfter: string | null, now = Date.now()) {
      const raw = retryAfter?.trim() ?? "";
      const requested = /^\d+(?:\.\d+)?$/.test(raw)
        ? Number(raw) * 1000
        : Date.parse(raw) - now;
      const delay = Number.isFinite(requested) && requested > 0 &&
        Number.isSafeInteger(Math.ceil(requested) + now)
        ? Math.max(60_000, Math.ceil(requested)) : 60_000;
      blockedUntil = Math.max(blockedUntil, now + delay);
      return new PartnerApiRateLimitError(blockedUntil);
    },
  };
}
