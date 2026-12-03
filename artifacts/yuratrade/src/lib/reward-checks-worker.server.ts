import { externalApisDisabled } from "./external-api-control.server.ts";
import { runRewardDepositChecks } from "./reward-checks-runner.ts";
import { REWARD_CHECK_INTERVAL_MS, REWARD_CHECK_RETRY_MS } from "./reward-checks-store.server.ts";

type Worker = { stop: () => void };
const globalState = globalThis as typeof globalThis & { __primeRewardChecks?: Worker };

/** SQL leases coordinate instances; this singleton prevents dev-HMR timers. */
export function startRewardDepositChecks(): () => void {
  if (globalState.__primeRewardChecks) return globalState.__primeRewardChecks.stop;
  let stopped = false;
  let running = false;
  let firstBatch = true;
  const tick = async () => {
    if (stopped || running || externalApisDisabled()) return;
    running = true;
    try {
      const { readPartnerStatus } = await import("./pocket-gate.server");
      const counts = await runRewardDepositChecks((id) => readPartnerStatus(id, true, true));
      if (firstBatch || counts.checked > 0) {
        console.info("[reward-deposit-checks] batch_completed", counts);
      }
      firstBatch = false;
    } catch (error) {
      console.error("[reward-deposit-checks] batch_unavailable", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), 60_000);
  timer.unref?.();
  const worker: Worker = {
    stop: () => {
      stopped = true;
      clearInterval(timer);
      if (globalState.__primeRewardChecks === worker) delete globalState.__primeRewardChecks;
    },
  };
  globalState.__primeRewardChecks = worker;
  console.info("[reward-deposit-checks] started", {
    intervalSeconds: REWARD_CHECK_INTERVAL_MS / 1000,
    retrySeconds: REWARD_CHECK_RETRY_MS / 1000,
  });
  void tick();
  return worker.stop;
}
