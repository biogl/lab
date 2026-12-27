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
});
