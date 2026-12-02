import { isAdminId } from "./pocket-admin.ts";

// One-off window: 2 December 21:00 — 3 December 01:00, Europe/Kyiv (UTC+2).
// Absolute instants deliberately prevent the restriction from recurring.
export const MAINTENANCE_START = Date.parse("2026-12-02T21:00:00+02:00");
export const MAINTENANCE_END = Date.parse("2026-12-03T01:00:00+02:00");
export const MAINTENANCE_MESSAGE =
  "Технические работы до 01:00 3 декабря по Киеву. Доступ временно сохранён только для администраторов.";

export function maintenanceActive(now = Date.now()): boolean {
  return now >= MAINTENANCE_START && now < MAINTENANCE_END;
}

export function maintenanceBlocked(pocketId: string | null, now = Date.now()): boolean {
  return maintenanceActive(now) && !isAdminId(pocketId);
}

export function maintenanceSnapshot(pocketId: string | null, now = Date.now()) {
  return {
    active: maintenanceActive(now),
    adminAccess: isAdminId(pocketId),
    allowed: !maintenanceBlocked(pocketId, now),
    serverNow: now,
    startsAt: MAINTENANCE_START,
    endsAt: MAINTENANCE_END,
  };
}
export type MaintenanceSnapshot = ReturnType<typeof maintenanceSnapshot>;

export function maintenanceNotice(language?: string): string {
  if (language?.toLowerCase().startsWith("uk")) {
    return "Технічні роботи до 01:00 3 грудня за Києвом. Доступ тимчасово збережено лише для адміністраторів.";
  }
  if (language?.toLowerCase().startsWith("en")) {
    return "Maintenance until 01:00 on December 3, Kyiv time. Access is temporarily available to administrators only.";
  }
  return MAINTENANCE_MESSAGE;
}

export function readMaintenanceInput(input: { initData?: unknown } | undefined) {
  return {
    initData: typeof input?.initData === "string" && input.initData.length <= 10_000
      ? input.initData : "",
  };
}

/** User identity must come from a validated Telegram signature, never a client Pocket ID. */
export async function maintenanceForTelegramUser(
  telegramUserId: string | null,
  lookup: (telegramId: string) => Promise<string | null>,
  now = Date.now(),
): Promise<MaintenanceSnapshot> {
  if (!maintenanceActive(now) || !telegramUserId) return maintenanceSnapshot(null, now);
  try {
    return maintenanceSnapshot(await lookup(telegramUserId), now);
  } catch {
    return maintenanceSnapshot(null, now); // A lookup outage cannot grant admin access.
  }
}
