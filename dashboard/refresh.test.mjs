import test from "node:test";
import assert from "node:assert/strict";
import {
  refreshDelay,
  isPresent,
  awakeFor,
  pollDashboard,
  setPresence,
} from "./refresh.mjs";
test("Presence matches sleep, disconnection and idle timeout", () => {
  const status = { connected: true, presence: { mode: "presenting", at: 30 } };
  assert(isPresent(status, 30 + awakeFor - 1));
  assert(!isPresent(status, 30 + awakeFor));
  assert(!isPresent({ ...status, connected: false }, 31));
  assert(!isPresent({ ...status, presence: { mode: "sleeping", at: 30 } }, 31));
});
test("Independent defaults, existing active preference and bounds", () => {
  assert.equal(refreshDelay(null, true), 2000);
  assert.equal(refreshDelay(null, false), 600000);
  assert.equal(refreshDelay({ refreshSeconds: 8 }, true), 8000);
  assert.equal(
    refreshDelay({ refresh: { away: { amount: 25, unit: "hours" } } }, false),
    600000,
  );
  assert.equal(
    refreshDelay(
      { refresh: { present: { amount: 2, unit: "minutes" } } },
      true,
    ),
    120000,
  );
});
test("Live presence and preference events replace timers without accumulating checks", (t) => {
  const timers = new Map();
  globalThis.window = new EventTarget();
  let settings = {};
  globalThis.localStorage = { getItem: () => JSON.stringify(settings) };
  t.mock.method(globalThis, "setInterval", (fn, ms) => {
    timers.set(fn, ms);
    return fn;
  });
  t.mock.method(globalThis, "clearInterval", (id) => timers.delete(id));
  const stop = pollDashboard(() => {});
  assert.deepEqual([...timers.values()], [600000]);
  setPresence(true);
  assert.deepEqual([...timers.values()], [2000]);
  settings = {
    refresh: {
      away: { amount: 1, unit: "hours" },
      present: { amount: 4, unit: "seconds" },
    },
  };
  window.dispatchEvent(new Event("refresh-settings"));
  assert.deepEqual([...timers.values()], [4000]);
  setPresence(false);
  assert.deepEqual([...timers.values()], [3600000]);
  stop();
  assert.equal(timers.size, 0);
  delete globalThis.window;
  delete globalThis.localStorage;
});
