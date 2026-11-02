import assert from "node:assert/strict";
import test from "node:test";
import { createPocketSessionRefresh } from "./pocket-session-refresh.ts";
import type { PocketGateState } from "./pocket-gate";

function deferred() {
  let resolve!: (state: PocketGateState) => void;
  const promise = new Promise<PocketGateState>((done) => { resolve = done; });
  return { promise, resolve };
}

test("simultaneous focus and manual refresh share one request", async () => {
  const load = deferred();
  let calls = 0;
  const states: PocketGateState[] = [];
  const busy: boolean[] = [];
  const sync = createPocketSessionRefresh(
    () => { calls += 1; return load.promise; },
    (state) => states.push(state),
    (value) => busy.push(value),
  );
  const first = sync.refresh();
  assert.equal(sync.refresh(), first);
  await Promise.resolve();
  assert.equal(calls, 1);
  load.resolve({ status: "unverified" });
  await first;
  assert.deepEqual(states, [{ status: "unverified" }]);
  assert.deepEqual(busy, [true, false]);
});

test("a stale initial read cannot overwrite a later successful ID verification", async () => {
  const load = deferred();
  let published = false;
  const sync = createPocketSessionRefresh(
    () => load.promise, () => { published = true; }, () => {},
  );
  const request = sync.refresh();
  sync.invalidate();
  load.resolve({ status: "deposit_required" });
  await request;
  assert.equal(published, false);
});

test("leaving the page prevents pending reads and busy updates from publishing", async () => {
  const load = deferred();
  const states: PocketGateState[] = [];
  const busy: boolean[] = [];
  const sync = createPocketSessionRefresh(
    () => load.promise, (state) => states.push(state), (value) => busy.push(value),
  );
  const request = sync.refresh();
  sync.dispose();
  load.resolve({ status: "unverified" });
  await request;
  assert.deepEqual(states, []);
  assert.deepEqual(busy, [true]);
});

test("a failed refresh reports unavailability and can be retried", async () => {
  const states: PocketGateState[] = [];
  let calls = 0;
  const sync = createPocketSessionRefresh(
    async () => {
      if (calls++ === 0) throw new Error("Unavailable");
      return { status: "verified", pocketId: "123456789", depositAmount: 70 };
    },
    (state) => states.push(state),
    () => {},
  );
  assert.deepEqual(await sync.refresh(), { status: "check_unavailable" });
  assert.deepEqual(await sync.refresh(), {
    status: "verified", pocketId: "123456789", depositAmount: 70,
  });
  assert.equal(states.length, 2);
});

test("each completed refresh publishes the latest balance without a sticky cached denial", async () => {
  let balance = 20;
  const states: PocketGateState[] = [];
  const sync = createPocketSessionRefresh(
    async () => ({ status: "verified", pocketId: "123456789", depositAmount: balance }),
    (state) => states.push(state),
    () => {},
  );
  await sync.refresh();
  balance = 75;
  await sync.refresh();
  assert.deepEqual(states, [
    { status: "verified", pocketId: "123456789", depositAmount: 20 },
    { status: "verified", pocketId: "123456789", depositAmount: 75 },
  ]);
});
