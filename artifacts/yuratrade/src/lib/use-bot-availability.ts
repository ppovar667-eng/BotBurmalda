import { useEffect, useState } from "react";
import { readBotAvailability } from "./maintenance";
import { getTelegramInitData } from "./telegram-webapp";
import type { MaintenanceSnapshot } from "./maintenance-policy";

type Sample = MaintenanceSnapshot & { receivedAt: number };

export function useBotAvailability(pocketId: string | null) {
  const [sample, setSample] = useState<Sample | null>(null);
  const [failed, setFailed] = useState(false);
  const [, tick] = useState(0);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let disposed = false;
    let pending = false;
    setSample(null);
    setFailed(false);
    const refresh = async () => {
      if (pending) return;
      pending = true;
      let timeout: number | undefined;
      try {
        const status = await Promise.race([
          readBotAvailability({ data: { initData: getTelegramInitData() } }),
          new Promise<never>((_, reject) => {
            timeout = window.setTimeout(() => reject(new Error("Availability check timed out")), 10_000);
          }),
        ]);
        if (!disposed) {
          setSample({ ...status, receivedAt: performance.now() });
          setFailed(false);
        }
      } catch {
        if (!disposed) setFailed(true);
      } finally {
        window.clearTimeout(timeout);
        pending = false;
      }
    };
    void refresh();
    const poll = window.setInterval(() => void refresh(), 30_000);
    // Use elapsed monotonic time from the server sample, not the device's wall clock.
    const clock = window.setInterval(() => tick(value => value + 1), 1000);
    const onFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      disposed = true;
      window.clearInterval(poll);
      window.clearInterval(clock);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [pocketId, retry]);

  const serverNow = sample ? sample.serverNow + Math.max(0, performance.now() - sample.receivedAt) : null;
  const blocked = !!sample && serverNow !== null && serverNow >= sample.startsAt &&
    serverNow < sample.endsAt && !sample.adminAccess;
  return { checking: !sample, blocked, failed, retry: () => setRetry(value => value + 1) };
}
