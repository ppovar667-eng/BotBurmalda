import { createServerFn } from "@tanstack/react-start";
import type { TierId } from "./levels.ts";

export type PocketGateVerification =
  | { status: "verified"; pocketId: string; depositAmount: number; tierGrantId?: TierId | null }
  | {
      status:
        | "invalid_id"
        | "not_registered"
        | "deposit_required"
        | "already_linked"
        | "telegram_required"
        | "rate_limited";
    }
  | { status: "check_unavailable"; retryAt?: number }
  | { status: "maintenance" };

export type PocketGateState =
  | { status: "verified"; pocketId: string; depositAmount: number; tierGrantId?: TierId | null }
  | {
      status:
        | "unverified"
        | "deposit_required"
        | "telegram_required"
        | "check_unavailable";
    }
  | { status: "maintenance" };

const readInitData = (input: { initData?: unknown } | undefined) =>
  typeof input?.initData === "string" && input.initData.length <= 10_000
    ? input.initData
    : "";

export const getPocketGateState = createServerFn({ method: "POST" })
  .validator((input: { initData?: unknown } | undefined) => ({
    initData: readInitData(input),
  }))
  .handler(async ({ data }): Promise<PocketGateState> => {
    const { getPocketGateStateForTelegram } = await import("./pocket-gate.server");
    return getPocketGateStateForTelegram(data.initData);
  });

export const verifyPocketAccount = createServerFn({ method: "POST" })
  .validator((input: { pocketId?: unknown; initData?: unknown } | undefined) => ({
    pocketId: typeof input?.pocketId === "string" ? input.pocketId.trim() : "",
    initData: readInitData(input),
  }))
  .handler(async ({ data }): Promise<PocketGateVerification> => {
    const { verifyPocketAccountForTelegram } = await import("./pocket-gate.server");
    return verifyPocketAccountForTelegram(data.pocketId, data.initData);
  });
