import type { PocketGateState } from "./pocket-gate";

/** Deduplicate refreshes and prevent old reads from replacing a newer verification. */
export function createPocketSessionRefresh(
  load: () => Promise<PocketGateState>,
  publish: (state: PocketGateState) => void,
  setBusy: (busy: boolean) => void,
) {
  let active = true;
  let revision = 0;
  let pending: Promise<PocketGateState> | null = null;

  return {
    refresh(): Promise<PocketGateState> {
      if (!active) return Promise.resolve({ status: "check_unavailable" });
      if (pending) return pending;
      const current = revision;
      setBusy(true);
      const request = Promise.resolve()
        .then(load)
        .catch((): PocketGateState => ({ status: "check_unavailable" }))
        .then((state) => {
          if (active && revision === current) publish(state);
          return state;
        })
        .finally(() => {
          pending = null;
          if (active) setBusy(false);
        });
      pending = request;
      return request;
    },
    invalidate() { revision += 1; },
    dispose() { active = false; revision += 1; },
  };
}
