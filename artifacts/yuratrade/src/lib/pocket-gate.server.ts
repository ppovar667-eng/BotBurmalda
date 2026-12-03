import { getSql } from "./db";
import { buildPocketPartnerUserInfoRequest } from "./pocket-partner-auth.ts";
import { assertSameSiteRequest } from "./auth/isolation.server";
import { validateTelegramInitData as validateSignedInitData } from "./telegram-init-data.server";
import { parsePocketPartnerStatus } from "./pocket-partner-status";
import { evaluatePocketGateStatus } from "./pocket-gate-policy";
import { telegramAdminBypassForPocketId } from "./telegram-admin";
import { isValidPocketOptionId } from "./pocket-admin.ts";
import { readTierGrant } from "./tier-grants.server";
import type { PocketGateState, PocketGateVerification } from "./pocket-gate";
import type { TelegramLocale } from "./telegram-bot";
import { externalApisDisabled } from "./external-api-control.server.ts";
import {
  maintenanceActive, maintenanceBlocked, maintenanceForTelegramUser,
  MAINTENANCE_MESSAGE,
} from "./maintenance-policy.ts";
import { isAdminId } from "./pocket-admin.ts";
import { createPartnerApiBackoff, PartnerApiRateLimitError } from "./partner-api-backoff.ts";
import { createPartnerRequestCoordinator } from "./partner-api-requests.ts";

type PartnerRead = {
  status: ReturnType<typeof parsePocketPartnerStatus>;
  payload: unknown;
  sampledAt: number;
};

const partnerRateState = globalThis as typeof globalThis & {
  __primePartnerBackoff?: ReturnType<typeof createPartnerApiBackoff>;
  __primePartnerRequests?: ReturnType<typeof createPartnerRequestCoordinator<PartnerRead>>;
};
const partnerBackoff = partnerRateState.__primePartnerBackoff ??= createPartnerApiBackoff();
const partnerRequests = partnerRateState.__primePartnerRequests ??= createPartnerRequestCoordinator<PartnerRead>();

const PARTNER_ID = "857649";
const MAX_ATTEMPTS_PER_WINDOW = 5;
const PARTNER_REQUEST_TIMEOUT_MS = 8_000;

type GateIdentity = { telegramUserId: string; pocketOptionId: string };

async function verifiedResult(pocketId: string, depositAmount: number): Promise<PocketGateVerification> {
  return {
    status: "verified",
    pocketId,
    depositAmount,
    tierGrantId: await readTierGrant(pocketId),
  };
}

function validateTelegramInitData(raw: string): string | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return token ? validateSignedInitData(raw, token) : null;
}

async function readBindingByTelegram(telegramUserId: string) {
  const sql = await getSql();
  const rows = await sql.query<{ pocket_option_id: string }>(
    `SELECT pocket_option_id FROM (
       SELECT pocket_option_id, 1 AS priority
       FROM telegram_admin_access
       WHERE telegram_user_id = $1
       UNION ALL
       SELECT pocket_option_id, 2 AS priority
       FROM telegram_pocket_bindings
       WHERE telegram_user_id = $1
     ) access_ids
     ORDER BY priority
     LIMIT 1`,
    [telegramUserId],
  );
  return rows[0]?.pocket_option_id ?? null;
}

export async function readBotAvailabilityForTelegram(initData: string) {
  assertSameSiteRequest();
  return maintenanceForTelegramUser(validateTelegramInitData(initData), readBindingByTelegram);
}

/** Only webhook code calls this with Telegram's authenticated sender ID. */
export async function telegramMaintenanceBlocked(telegramUserId: string, claimedId?: string) {
  if (!maintenanceActive() || isAdminId(claimedId ?? null)) return false;
  return !(await maintenanceForTelegramUser(telegramUserId, readBindingByTelegram)).allowed;
}

export async function getPocketGateStateForTelegram(
  initData: string,
): Promise<PocketGateState> {
  assertSameSiteRequest();
  const telegramUserId = validateTelegramInitData(initData);
  if (!telegramUserId) return { status: "telegram_required" };

  try {
    const pocketId = await readBindingByTelegram(telegramUserId);
    if (!pocketId) return { status: "unverified" };
    if (maintenanceBlocked(pocketId)) return { status: "maintenance" };
    const adminBypass = telegramAdminBypassForPocketId(pocketId);
    if (adminBypass) return adminBypass;
    const partnerStatus = await readPartnerStatus(pocketId);
    const gate = evaluatePocketGateStatus(partnerStatus, pocketId, telegramUserId);
    if (gate.status === "not_registered") return { status: "unverified" };
    if (gate.status === "deposit_required") return { status: "deposit_required" };
    if (gate.status === "check_unavailable") return { status: "check_unavailable" };
    return {
      status: "verified",
      pocketId,
      depositAmount: gate.depositAmount,
      tierGrantId: await readTierGrant(pocketId),
    };
  } catch {
    return { status: "check_unavailable" };
  }
}

async function incrementAttemptCount(telegramUserId: string): Promise<number> {
  const sql = await getSql();
  const rows = await sql.query<{ attempt_count: number | string }>(
    `INSERT INTO telegram_pocket_gate_attempts
       (telegram_user_id, window_started_at, attempt_count)
     VALUES ($1, now(), 1)
     ON CONFLICT (telegram_user_id) DO UPDATE
       SET window_started_at = CASE
             WHEN telegram_pocket_gate_attempts.window_started_at <=
               now() - interval '1 hour'
             THEN now()
             ELSE telegram_pocket_gate_attempts.window_started_at
           END,
           attempt_count = CASE
             WHEN telegram_pocket_gate_attempts.window_started_at <=
               now() - interval '1 hour'
             THEN 1
             ELSE telegram_pocket_gate_attempts.attempt_count + 1
           END
     RETURNING attempt_count`,
    [telegramUserId],
  );
  return Number(rows[0]?.attempt_count ?? 0);
}

export async function readPartnerStatus(pocketOptionId: string, requireRewardSync = false, background = false) {
  if (externalApisDisabled()) throw new Error("External APIs are disabled.");
  const result = await partnerRequests.read(
    pocketOptionId,
    () => fetchPartnerStatus(pocketOptionId),
    background ? "background" : "foreground",
  );
  if (result.status.registered) {
    try {
      const { observePartnerRewards } = await import("./rewards-store.server");
      await observePartnerRewards(pocketOptionId, result.payload, result.sampledAt);
    } catch {
      console.warn("[rewards] deposit_observation_unavailable");
      if (requireRewardSync) throw new Error("Reward deposit sync unavailable");
    }
  }
  return result.status;
}

async function fetchPartnerStatus(pocketOptionId: string): Promise<PartnerRead> {
  if (externalApisDisabled()) {
    console.error("[pocket-partner-api] disabled");
    throw new Error("External APIs are disabled.");
  }
  partnerBackoff.assertReady();
  const apiKey = process.env.POCKET_OPTION_PARTNER_API_KEY?.trim();
  if (!apiKey) {
    console.error("[pocket-partner-api] missing_configuration");
    throw new Error("Partner API configuration is missing.");
  }

  const controller = new AbortController();
  const sampledAt = Date.now();
  const timeout = setTimeout(() => controller.abort(), PARTNER_REQUEST_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      const request = buildPocketPartnerUserInfoRequest(
        pocketOptionId, PARTNER_ID, apiKey,
      );
      response = await fetch(
        request.url,
        {
          method: "GET",
          headers: request.headers,
          signal: controller.signal,
        },
      );
    } catch (error) {
      console.error("[pocket-partner-api] request_failed", {
        reason: controller.signal.aborted ? "timeout" : "network",
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      throw error;
    }

    if (response.status === 404) {
      return {
        status: { registered: false, hasDeposit: false, depositAmount: null },
        payload: null,
        sampledAt,
      };
    }
    if (!response.ok) {
      console.error("[pocket-partner-api] http_error", { status: response.status });
      if (response.status === 429) {
        throw partnerBackoff.rateLimited(response.headers.get("retry-after"));
      }
      throw new Error("Partner API request failed.");
    }

    let payload: unknown;
    try {
      payload = await response.json() as unknown;
    } catch {
      console.error("[pocket-partner-api] invalid_json");
      throw new Error("Partner API returned invalid JSON.");
    }
    let partnerStatus: ReturnType<typeof parsePocketPartnerStatus>;
    try {
      partnerStatus = parsePocketPartnerStatus(payload, pocketOptionId);
    } catch {
      console.error("[pocket-partner-api] invalid_account_status");
      throw new Error("Partner API response is missing required account status.");
    }
    if (partnerStatus.hasDeposit && partnerStatus.depositAmount === null) {
      console.error("[pocket-partner-api] balance_missing");
    }
    return { status: partnerStatus, payload, sampledAt };
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyPocketAccountForTelegramIdentity(
  pocketOptionId: string,
  telegramUserId: string,
): Promise<PocketGateVerification> {
  if (!isValidPocketOptionId(pocketOptionId)) return { status: "invalid_id" };
  if (maintenanceBlocked(pocketOptionId)) return { status: "maintenance" };

  let stage = "database";
  try {
    const adminBypass = telegramAdminBypassForPocketId(pocketOptionId);
    const sql = await getSql();
    if (adminBypass) {
      stage = "admin_access_write";
      await sql.query(
        `INSERT INTO telegram_admin_access (telegram_user_id, pocket_option_id)
         VALUES ($1, $2)
         ON CONFLICT (telegram_user_id) DO UPDATE
           SET pocket_option_id = EXCLUDED.pocket_option_id,
               granted_at = now()`,
        [telegramUserId, pocketOptionId],
      );
      return adminBypass;
    }

    stage = "binding_lookup";
    const existing = await sql.query<{
      telegram_user_id: string;
      pocket_option_id: string;
    }>(
      `SELECT telegram_user_id, pocket_option_id
       FROM telegram_pocket_bindings
       WHERE telegram_user_id = $1 OR pocket_option_id = $2
       LIMIT 1`,
      [telegramUserId, pocketOptionId],
    );
    if (existing[0]) {
      if (
        existing[0].telegram_user_id !== telegramUserId ||
        existing[0].pocket_option_id !== pocketOptionId
      ) {
        return { status: "already_linked" };
      }
      stage = "partner_api";
      const partnerStatus = await readPartnerStatus(pocketOptionId);
      const gate = evaluatePocketGateStatus(partnerStatus, pocketOptionId, telegramUserId);
      if (gate.status !== "verified") return gate;
      return verifiedResult(pocketOptionId, gate.depositAmount);
    }

    // A known provider cooldown is not a new ID-guessing attempt.
    stage = "partner_api";
    if (!partnerRequests.hasFresh(pocketOptionId)) partnerBackoff.assertReady();
    stage = "attempt_count";
    if (await incrementAttemptCount(telegramUserId) > MAX_ATTEMPTS_PER_WINDOW) {
      return { status: "rate_limited" };
    }

    stage = "partner_api";
    const partnerStatus = await readPartnerStatus(pocketOptionId);
    const gate = evaluatePocketGateStatus(partnerStatus, pocketOptionId, telegramUserId);
    if (gate.status !== "verified") return gate;

    stage = "binding_write";
    const inserted = await sql.query<{ telegram_user_id: string }>(
      `INSERT INTO telegram_pocket_bindings (telegram_user_id, pocket_option_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING
       RETURNING telegram_user_id`,
      [telegramUserId, pocketOptionId],
    );
    if (inserted.length > 0) {
      return verifiedResult(pocketOptionId, gate.depositAmount);
    }

    const conflict = await sql.query<{
      telegram_user_id: string;
      pocket_option_id: string;
    }>(
      `SELECT telegram_user_id, pocket_option_id
       FROM telegram_pocket_bindings
       WHERE telegram_user_id = $1 OR pocket_option_id = $2
       LIMIT 1`,
      [telegramUserId, pocketOptionId],
    );
    return conflict[0]?.telegram_user_id === telegramUserId &&
      conflict[0]?.pocket_option_id === pocketOptionId
      ? await verifiedResult(pocketOptionId, gate.depositAmount)
      : { status: "already_linked" };
  } catch (error) {
    console.error("[pocket-gate-verification-failed]", {
      stage,
      reason: error instanceof PartnerApiRateLimitError ? "provider_rate_limit" : "unavailable",
    });
    return {
      status: "check_unavailable",
      ...(stage === "partner_api" ? {
        retryAt: error instanceof PartnerApiRateLimitError ? error.retryAt : Date.now() + 15_000,
      } : {}),
    };
  }
}

export async function verifyPocketAccountForTelegram(
  pocketOptionId: string,
  initData: string,
): Promise<PocketGateVerification> {
  if (!isValidPocketOptionId(pocketOptionId)) return { status: "invalid_id" };

  assertSameSiteRequest();
  const telegramUserId = validateTelegramInitData(initData);
  if (!telegramUserId) return { status: "telegram_required" };

  return verifyPocketAccountForTelegramIdentity(pocketOptionId, telegramUserId);
}

export async function verifyPocketAccountForTelegramUser(
  pocketOptionId: string,
  telegramUserId: string,
): Promise<PocketGateVerification> {
  if (!isValidPocketOptionId(pocketOptionId)) return { status: "invalid_id" };
  if (!/^\d{1,20}$/.test(telegramUserId)) return { status: "telegram_required" };

  return verifyPocketAccountForTelegramIdentity(pocketOptionId, telegramUserId);
}

export async function verifyLinkedPocketAccountForTelegramUser(
  telegramUserId: string,
): Promise<PocketGateVerification> {
  if (!/^\d{1,20}$/.test(telegramUserId)) {
    return { status: "telegram_required" };
  }

  try {
    const pocketOptionId = await readBindingByTelegram(telegramUserId);
    if (!pocketOptionId) return { status: "telegram_required" };
    return verifyPocketAccountForTelegramIdentity(pocketOptionId, telegramUserId);
  } catch {
    return { status: "check_unavailable" };
  }
}

export async function readTelegramLocale(
  telegramUserId: string,
): Promise<TelegramLocale | null> {
  const sql = await getSql();
  const rows = await sql.query<{ locale: string }>(
    `SELECT locale FROM (
       SELECT locale, 1 AS priority
       FROM telegram_admin_access
       WHERE telegram_user_id = $1
       UNION ALL
       SELECT locale, 2 AS priority
       FROM telegram_pocket_bindings
       WHERE telegram_user_id = $1
     ) locales
     ORDER BY priority
     LIMIT 1`,
    [telegramUserId],
  );
  const locale = rows[0]?.locale;
  return locale === "ru" || locale === "uk" || locale === "en"
    ? locale
    : null;
}

export async function saveTelegramLocale(
  telegramUserId: string,
  locale: TelegramLocale,
): Promise<void> {
  const sql = await getSql();
  const adminRows = await sql.query<{ telegram_user_id: string }>(
    `UPDATE telegram_admin_access
     SET locale = $1
     WHERE telegram_user_id = $2
     RETURNING telegram_user_id`,
    [locale, telegramUserId],
  );
  if (adminRows[0]) return;

  const rows = await sql.query<{ telegram_user_id: string }>(
    `UPDATE telegram_pocket_bindings
     SET locale = $1
     WHERE telegram_user_id = $2
     RETURNING telegram_user_id`,
    [locale, telegramUserId],
  );
  if (!rows[0]) {
    throw new Error("Cannot save a Telegram locale without a verified binding.");
  }
}

export async function requireVerifiedPocketAccess(
  initData: string | null | undefined,
): Promise<GateIdentity> {
  assertSameSiteRequest();
  if (!initData) throw new Error("Telegram Mini App authentication is required.");
  const telegramUserId = validateTelegramInitData(initData);
  if (!telegramUserId) throw new Error("Telegram Mini App authentication is invalid or expired.");
  const pocketOptionId = await readBindingByTelegram(telegramUserId);
  if (!pocketOptionId) throw new Error("Pocket Option access has not been verified.");
  if (maintenanceBlocked(pocketOptionId)) throw new Error(MAINTENANCE_MESSAGE);
  return { telegramUserId, pocketOptionId };
}
