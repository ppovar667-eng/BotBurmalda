import assert from "node:assert/strict";
import test from "node:test";
import {
  MAINTENANCE_START, MAINTENANCE_END, maintenanceActive, maintenanceBlocked,
  maintenanceForTelegramUser, maintenanceNotice, maintenanceSnapshot, readMaintenanceInput,
} from "./maintenance-policy.ts";
import { ADMIN_IDS } from "./pocket-admin.ts";

test("one-off maintenance starts at 21:00 Kyiv and ends exactly at 01:00 the next day", () => {
  const parts = (time: number) => new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Kyiv", dateStyle: "short", timeStyle: "short", hourCycle: "h23",
  }).format(time);
  assert.equal(parts(MAINTENANCE_START), "02/12/2026, 21:00");
  assert.equal(parts(MAINTENANCE_END), "03/12/2026, 01:00");
  assert.equal(maintenanceActive(MAINTENANCE_START - 1), false);
  assert.equal(maintenanceActive(MAINTENANCE_START), true);
  assert.equal(maintenanceActive(MAINTENANCE_END - 1), true);
  assert.equal(maintenanceActive(MAINTENANCE_END), false);
});

test("ordinary and anonymous users are blocked only within the one-off window", () => {
  for (const id of [null, "", "143217274", "123456789"]) {
    assert.equal(maintenanceBlocked(id, MAINTENANCE_START), true);
    assert.equal(maintenanceBlocked(id, MAINTENANCE_END - 1), true);
    assert.equal(maintenanceBlocked(id, MAINTENANCE_END), false);
    assert.equal(maintenanceBlocked(id, MAINTENANCE_START - 1), false);
    assert.equal(maintenanceBlocked(id, MAINTENANCE_START + 86_400_000), false);
    assert.equal(maintenanceBlocked(id, MAINTENANCE_START + 7 * 86_400_000), false);
  }
});

test("every existing administrator code retains access throughout maintenance", () => {
  for (const id of ADMIN_IDS) {
    const state = maintenanceSnapshot(id, MAINTENANCE_START + 1000);
    assert.equal(state.active, true);
    assert.equal(state.allowed, true);
    assert.equal(state.adminAccess, true);
  }
});

test("the server derives admin status only from the authenticated Telegram account binding", async () => {
  for (const admin of ADMIN_IDS) {
    const state = await maintenanceForTelegramUser("10001", async telegramId => {
      assert.equal(telegramId, "10001");
      return admin;
    }, MAINTENANCE_START);
    assert.equal(state.allowed, true);
  }
  const user = await maintenanceForTelegramUser("10001", async () => "143217274", MAINTENANCE_START);
  assert.equal(user.allowed, false);
  const unknown = await maintenanceForTelegramUser("10001", async () => null, MAINTENANCE_START);
  assert.equal(unknown.allowed, false);
});

test("an absent or failed identity lookup fails closed during maintenance, not after it ends", async () => {
  let calls = 0;
  const failure = async () => { calls++; throw new Error("DB unavailable"); };
  assert.equal((await maintenanceForTelegramUser(null, failure, MAINTENANCE_START)).allowed, false);
  assert.equal(calls, 0);
  assert.equal((await maintenanceForTelegramUser("10001", failure, MAINTENANCE_START)).allowed, false);
  assert.equal(calls, 1);
  assert.equal((await maintenanceForTelegramUser("10001", failure, MAINTENANCE_END)).allowed, true);
  assert.equal(calls, 1);
});

test("availability input ignores forged admin flags and unbounded Telegram data", () => {
  assert.deepEqual(readMaintenanceInput({ initData: "signed-data", pocketId: ADMIN_IDS[0], adminAccess: true } as never), {
    initData: "signed-data",
  });
  assert.deepEqual(readMaintenanceInput({ initData: "x".repeat(10_001) }), { initData: "" });
  assert.deepEqual(readMaintenanceInput(undefined), { initData: "" });
});

test("maintenance messages are localized and fit Telegram callback alert limits", () => {
  for (const language of ["ru", "uk", "en"]) {
    const message = maintenanceNotice(language);
    assert.ok(message.length > 30 && message.length <= 200);
    assert.match(message, /01:00/);
  }
});
