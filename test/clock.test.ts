// The held clock of the share video: its steps alone run the frame callbacks.
import assert from "node:assert/strict";
import { test } from "node:test";
import { holdClock, installSteppableClock, releaseClock, stepClock } from "../app/src/frame/clock.ts";

test("a callback that waits for a real frame runs at the first step of a held clock", () => {
  const real = new Map<number, FrameRequestCallback>();
  let last = 0;
  const window = {
    requestAnimationFrame: (cb: FrameRequestCallback) => (real.set(++last, cb), last),
    cancelAnimationFrame: (id: number) => void real.delete(id),
    setTimeout,
    clearTimeout,
  };
  Object.assign(globalThis, { window });
  installSteppableClock();

  const seen: string[] = [];
  window.requestAnimationFrame((t) => seen.push(`a ${t}`));
  const b = window.requestAnimationFrame(() => seen.push("b"));
  const t0 = holdClock();
  assert.equal(real.size, 0, "nothing is left to a real frame");
  window.cancelAnimationFrame(b);
  stepClock(t0 + 40);
  assert.deepEqual(seen, [`a ${t0 + 40}`]);
  assert.equal(performance.now(), t0 + 40);

  window.requestAnimationFrame(() => seen.push("c"));
  releaseClock();
  assert.equal(real.size, 1, "what still waits goes back to the real frames");
  for (const cb of real.values()) cb(0);
  assert.equal(seen.at(-1), "c");

  const held = holdClock();
  window.setTimeout(() => seen.push("timer"), 100);
  assert.equal(stepClock(held + 99), 0, "a timer waits for the held clock");
  assert.equal(stepClock(held + 101), 1);
  assert.equal(seen.at(-1), "timer");

  stepClock(held + 9000);
  releaseClock();
  const after = performance.now();
  assert.ok(after >= held + 9000, "time does not go back once the clock is released");
  window.requestAnimationFrame((t) => seen.push(`d ${t >= after - 1000}`));
  [...real.values()].at(-1)!(after - 9000);
  assert.equal(seen.at(-1), "d true", "a real frame tells the same time");
});
