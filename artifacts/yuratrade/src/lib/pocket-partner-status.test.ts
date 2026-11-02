import assert from "node:assert/strict";
import test from "node:test";
import { evaluatePocketGateStatus } from "./pocket-gate-policy.ts";
import { levelForBalance } from "./levels.ts";
import { parsePocketPartnerStatus } from "./pocket-partner-status.ts";

test("recognizes a matching account with one or more confirmed deposits", () => {
  assert.deepEqual(
    parsePocketPartnerStatus(
      { uid: 123456789, count_deposits: "1", sum_ftd: "25.00", balance: "75.00" },
      "123456789",
    ),
    { registered: true, hasDeposit: true, depositAmount: 75 },
  );
});

test("does not grant access when the partner reports zero deposits", () => {
  assert.deepEqual(
    parsePocketPartnerStatus(
      { uid: "123456789", count_deposits: 0, sum_ftd: "0", balance: "0" },
      "123456789",
    ),
    { registered: true, hasDeposit: false, depositAmount: 0 },
  );
});

test("does not treat another account's data as the requested ID", () => {
  assert.deepEqual(
    parsePocketPartnerStatus(
      { uid: "987654321", count_deposits: 4 },
      "123456789",
    ),
    { registered: false, hasDeposit: true, depositAmount: null },
  );
});

test("the deposit amount does not prove a deposit without a positive deposit count", () => {
  assert.deepEqual(
    parsePocketPartnerStatus(
      { uid: "123456789", count_deposits: 0, sum_ftd: "500.00", balance: "500.00" },
      "123456789",
    ),
    { registered: true, hasDeposit: false, depositAmount: 500 },
  );
});

test("fails closed if the explicit deposit count is missing", () => {
  assert.throws(
    () => parsePocketPartnerStatus({ uid: "123456789", sum_ftd: 100 }, "123456789"),
    /required account status/,
  );
});

test("later top-ups unlock Basic even when the first deposit was below $50", () => {
  const status = parsePocketPartnerStatus(
    { uid: "123456789", count_deposits: 2, sum_ftd: 20, sum_deposits: 70, balance: 50 },
    "123456789",
  );
  const gate = evaluatePocketGateStatus(status, "123456789", "222222222");
  assert.deepEqual(gate, { status: "verified", depositAmount: 50 });
  assert.equal(levelForBalance(status.depositAmount)?.id, "iskra");
});

test("a large first deposit or historical deposits do not substitute for missing balance", () => {
  const status = parsePocketPartnerStatus(
    { uid: "123456789", count_deposits: 3, sum_ftd: 200, sum_deposits: 500 },
    "123456789",
  );
  assert.equal(status.hasDeposit, true);
  assert.equal(status.depositAmount, null);
  assert.deepEqual(
    evaluatePocketGateStatus(status, "123456789", "222222222"),
    { status: "check_unavailable" },
  );
});

test("confirmed deposits with a balance below $50 do not unlock signals", () => {
  const status = parsePocketPartnerStatus(
    { uid: "123456789", count_deposits: 2, sum_ftd: 200, balance: 49.99 },
    "123456789",
  );
  assert.equal(status.hasDeposit, true);
  assert.equal(levelForBalance(status.depositAmount), null);
});

test("invalid current balances stay unknown instead of falling back to first deposit", () => {
  for (const balance of [undefined, null, "", "invalid", -1, Infinity]) {
    const status = parsePocketPartnerStatus(
      { uid: "123456789", count_deposits: 1, sum_ftd: 500, balance },
      "123456789",
    );
    assert.equal(status.depositAmount, null);
  }
});
