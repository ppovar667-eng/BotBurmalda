import assert from "node:assert/strict";
import test from "node:test";
import { createPartnerApiBackoff, PartnerApiRateLimitError } from "./partner-api-backoff.ts";

const now = Date.UTC(2026, 11, 2);
test("a provider rate limit pauses all later callers, then resumes without manual activation", () => {
  const guard = createPartnerApiBackoff();
  assert.doesNotThrow(() => guard.assertReady(now));
  const error = guard.rateLimited(null, now);
  assert.equal(error.retryAt, now + 60_000);
  for (let i = 0; i < 12; i++) {
    assert.throws(() => guard.assertReady(now + 59_999), PartnerApiRateLimitError);
  }
  assert.doesNotThrow(() => guard.assertReady(now + 60_000));
});
test("Retry-After seconds and dates are respected without shortening a concurrent pause", () => {
  for (const header of ["120", new Date(now + 120_000).toUTCString()]) {
    const guard = createPartnerApiBackoff();
    assert.equal(guard.rateLimited(header, now).retryAt, now + 120_000);
    assert.equal(guard.rateLimited("1", now + 1000).retryAt, now + 120_000);
    assert.throws(() => guard.assertReady(now + 119_999), PartnerApiRateLimitError);
    assert.doesNotThrow(() => guard.assertReady(now + 120_000));
  }
});
test("invalid or expired Retry-After never creates a busy retry loop", () => {
  for (const header of [null, "", "invalid", "-1", "0", "Infinity", "9".repeat(40),
    new Date(now - 1000).toUTCString()]) {
    assert.equal(createPartnerApiBackoff().rateLimited(header, now).retryAt, now + 60_000);
  }
});
