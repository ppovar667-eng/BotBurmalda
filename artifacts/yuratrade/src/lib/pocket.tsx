import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  getPocketGateState,
  verifyPocketAccount,
  type PocketGateState,
  type PocketGateVerification,
} from "./pocket-gate";
import { isValidPocketOptionId } from "./pocket-admin.ts";
import type { TierId } from "./levels.ts";
import { getTelegramInitData, initializeTelegramWebApp } from "./telegram-webapp";
import { startVisiblePolling } from "./visible-polling";
import { createPocketSessionRefresh } from "./pocket-session-refresh";

export { ADMIN_IDS, isAdminId } from "./pocket-admin";
const GATE_REQUEST_TIMEOUT_MS = 12_000;

export function isPocketId(value: string) {
  return isValidPocketOptionId(value);
}

function settleWithin<T>(promise: Promise<T>, fallback: T, timeoutMs: number): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: T) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(fallback), timeoutMs);
    promise.then(finish, () => finish(fallback));
  });
}

type PocketState = {
  ready: boolean;
  id: string | null;
  depositAmount: number | null;
  tierGrantId: TierId | null;
  accept: (id: string, depositAmount: number, tierGrantId?: TierId | null) => void;
  verifyAccount: (id: string) => Promise<PocketGateVerification>;
  refreshAccount: () => Promise<PocketGateState>;
  refreshing: boolean;
  refreshFailed: boolean;
};

const PocketContext = createContext<PocketState | null>(null);

export function PocketProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [depositAmount, setDepositAmount] = useState<number | null>(null);
  const [tierGrantId, setTierGrantId] = useState<TierId | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const syncRef = useRef<ReturnType<typeof createPocketSessionRefresh> | null>(null);
  const verificationPending = useRef(false);

  const refreshAccount = useCallback((): Promise<PocketGateState> => {
    if (verificationPending.current || !syncRef.current) {
      return Promise.resolve({ status: "check_unavailable" });
    }
    return syncRef.current.refresh();
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem("pocket_option_id");
    } catch {
      // The old local-only ID is never used for access.
    }
    const inTelegram = initializeTelegramWebApp();
    const initData = getTelegramInitData();

    if (!inTelegram || !initData) {
      setReady(true);
      return;
    }

    const loadingTimeout = window.setTimeout(() => {
      setReady(true);
    }, 1_500);
    const sync = createPocketSessionRefresh(
      () => settleWithin<PocketGateState>(
        getPocketGateState({ data: { initData: getTelegramInitData() || initData } }),
        { status: "check_unavailable" },
        GATE_REQUEST_TIMEOUT_MS,
      ),
      (state) => {
        window.clearTimeout(loadingTimeout);
        setReady(true);
        setRefreshFailed(state.status === "check_unavailable");
        if (state.status === "check_unavailable") return;
        if (state.status === "verified" && isPocketId(state.pocketId)) {
          setId(state.pocketId);
          setDepositAmount(state.depositAmount);
          setTierGrantId(state.tierGrantId ?? null);
        } else {
          setId(null);
          setDepositAmount(null);
          setTierGrantId(null);
        }
      },
      (busy) => {
        setRefreshing(busy);
        if (busy) setRefreshFailed(false);
      },
    );
    syncRef.current = sync;
    const refresh = () => {
      if (!verificationPending.current) void sync.refresh();
    };
    const onFocus = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const stopPolling = startVisiblePolling(refresh, 60_000);
    window.addEventListener("focus", onFocus);

    return () => {
      sync.dispose();
      if (syncRef.current === sync) syncRef.current = null;
      stopPolling();
      window.removeEventListener("focus", onFocus);
      window.clearTimeout(loadingTimeout);
    };
  }, []);

  const accept = (next: string, nextDepositAmount: number, nextTierGrantId?: TierId | null) => {
    const trimmed = next.trim();
    if (!isPocketId(trimmed)) return;
    syncRef.current?.invalidate();
    setId(trimmed);
    setDepositAmount(nextDepositAmount);
    setTierGrantId(nextTierGrantId ?? null);
    setRefreshFailed(false);
  };

  const verifyAccount = async (next: string): Promise<PocketGateVerification> => {
    const trimmed = next.trim();
    if (!isPocketId(trimmed)) return { status: "invalid_id" };
    const initData = getTelegramInitData();
    if (!initData) {
      return { status: "telegram_required" };
    }
    if (verificationPending.current) return { status: "check_unavailable" };
    verificationPending.current = true;
    syncRef.current?.invalidate();
    try {
      const result = await settleWithin(
        verifyPocketAccount({ data: { pocketId: trimmed, initData } }),
        { status: "check_unavailable" },
        GATE_REQUEST_TIMEOUT_MS,
      );
      if (result.status === "verified") {
        accept(result.pocketId, result.depositAmount, result.tierGrantId);
      }
      return result;
    } catch {
      return { status: "check_unavailable" };
    } finally {
      verificationPending.current = false;
    }
  };

  return (
    <PocketContext.Provider value={{ ready, id, depositAmount, tierGrantId, accept, verifyAccount, refreshAccount, refreshing, refreshFailed }}>
      {children}
    </PocketContext.Provider>
  );
}

export function usePocket() {
  const value = useContext(PocketContext);
  if (!value) throw new Error("Pocket session missing");
  return value;
}
