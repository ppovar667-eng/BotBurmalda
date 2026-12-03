type RequestPriority = "foreground" | "background";
type Pending = { priority: RequestPriority; run: () => Promise<void> };

/** Share fresh reads and pace requests so polling cannot burst ahead of sign-in. */
export function createPartnerRequestCoordinator<T>({
  now = Date.now,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  intervalMs = 1_500,
  ttlMs = 30_000,
  maxEntries = 256,
}: {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  intervalMs?: number;
  ttlMs?: number;
  maxEntries?: number;
} = {}) {
  const cache = new Map<string, { value: T; expiresAt: number }>();
  const active = new Map<string, { promise: Promise<T>; pending: Pending }>();
  const queue: Pending[] = [];
  let running = false;
  let nextRequestAt = 0;

  async function drain() {
    if (running) return;
    running = true;
    try {
      while (queue.length) {
        await sleep(Math.max(0, nextRequestAt - now()));
        // Pick after the pause so a new sign-in takes priority over queued polls.
        const foreground = queue.findIndex((entry) => entry.priority === "foreground");
        const [entry] = queue.splice(foreground < 0 ? 0 : foreground, 1);
        await entry.run();
        nextRequestAt = now() + intervalMs;
      }
    } finally {
      running = false;
    }
  }

  return {
    hasFresh(key: string) {
      const cached = cache.get(key);
      return cached !== undefined && cached.expiresAt > now();
    },
    read(key: string, load: () => Promise<T>, priority: RequestPriority = "foreground"): Promise<T> {
      const cached = cache.get(key);
      if (cached && cached.expiresAt > now()) return Promise.resolve(cached.value);
      cache.delete(key);
      const existing = active.get(key);
      if (existing) {
        if (priority === "foreground") existing.pending.priority = priority;
        return existing.promise;
      }
      if (active.size >= maxEntries) return Promise.reject(new Error("Partner request queue is full."));
      let resolve!: (value: T) => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
      const pending: Pending = {
        priority,
        run: async () => {
          try {
            const value = await load();
            for (const [id, entry] of cache) {
              if (entry.expiresAt <= now()) cache.delete(id);
            }
            if (cache.size >= maxEntries) cache.delete(cache.keys().next().value!);
            cache.set(key, { value, expiresAt: now() + ttlMs });
            resolve(value);
          } catch (error) {
            // Never cache failures or turn an outage into a successful ID check.
            reject(error);
          } finally {
            active.delete(key);
          }
        },
      };
      active.set(key, { promise, pending });
      queue.push(pending);
      void drain();
      return promise;
    },
  };
}
