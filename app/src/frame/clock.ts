// ?slow=0.25 slows time down, in dev, to film a component: performance.now and requestAnimationFrame both see a slower clock.
// Called before the component loads, so the component code stays standard React.
export function installSlowClock(factor: number): void {
  if (!(factor > 0 && factor < 1)) return;
  const realNow = performance.now.bind(performance);
  const start = realNow();
  const slowNow = () => start + (realNow() - start) * factor;
  performance.now = slowNow;
  const realRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => realRaf(() => cb(slowNow()));
}

// ?rm=1 makes the component believe the user asked for reduced motion.
export function forceReducedMotion(): void {
  const real = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    if (!query.includes("prefers-reduced-motion")) return real(query);
    const base = real(query);
    const matches = !query.includes("no-preference");
    return new Proxy(base, {
      get(target, key) {
        if (key === "matches") return matches;
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  };
}

// The share video renders frames faster than real time: while a clock is held, performance.now and
// requestAnimationFrame see only the time it is set to, and each step runs the frame callbacks once.
// Outside a capture it changes nothing. Installed before the component loads, like the slow clock.
let held: number | null = null;
let nextId = 1;
const queued = new Map<number, FrameRequestCallback>();

export function installSteppableClock(): void {
  const realNow = performance.now.bind(performance);
  const realRaf = window.requestAnimationFrame.bind(window);
  const realCancel = window.cancelAnimationFrame.bind(window);
  performance.now = () => held ?? realNow();
  window.requestAnimationFrame = (cb) => {
    if (held === null) return realRaf((t) => (held === null ? cb(t) : queue(cb)));
    return -queue(cb);
  };
  window.cancelAnimationFrame = (id) => (id < 0 ? queued.delete(-id) : realCancel(id));
}

function queue(cb: FrameRequestCallback): number {
  const id = nextId++;
  queued.set(id, cb);
  return id;
}

/** Holds the clock at the current time. */
export function holdClock(): number {
  held = performance.now();
  return held;
}

/** Moves the held clock to `t` and runs the frame callbacks that were waiting. */
export function stepClock(t: number): void {
  held = t;
  const due = [...queued.values()];
  queued.clear();
  for (const cb of due) cb(t);
}

/** Lets the clock run again; callbacks still waiting go back to the real frames. */
export function releaseClock(): void {
  held = null;
  const due = [...queued.values()];
  queued.clear();
  for (const cb of due) window.requestAnimationFrame(cb);
}
