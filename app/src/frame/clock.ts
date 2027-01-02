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

// The share video does not render frames in real time: while a clock is held, performance.now, timers
// and requestAnimationFrame see only the time it is set to, and each step runs the frame callbacks once.
// Outside a capture it changes nothing. Installed before the component loads, like the slow clock.
let held: number | null = null;
/** How far the clock was moved past real time: once released it goes on from there, and never goes back. */
let ahead = 0;
let realNow: () => number;
let nextId = 1_000_000; // far from the browser's own, which code loaded earlier may still hold
let realRaf: typeof requestAnimationFrame;
let realCancel: typeof cancelAnimationFrame;
/** The callbacks waiting for a frame: a real one, or the next step while the clock is held. */
const waiting = new Map<number, { cb: FrameRequestCallback; real?: number }>();
let realSet: typeof setTimeout;
let realClear: typeof clearTimeout;
/** The timers on their way, with the time each one is due. An interval has an `every`. */
const timers = new Map<number, { cb: () => void; at: number; every?: number; real?: ReturnType<typeof setTimeout> }>();

export function installSteppableClock(): void {
  realNow = performance.now.bind(performance);
  realRaf = window.requestAnimationFrame.bind(window);
  realCancel = window.cancelAnimationFrame.bind(window);
  performance.now = () => held ?? realNow() + ahead;
  window.requestAnimationFrame = (cb) => {
    const id = nextId++;
    waiting.set(id, { cb, real: held === null ? onRealFrame(id) : undefined });
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    const real = waiting.get(id)?.real;
    if (real !== undefined) realCancel(real);
    waiting.delete(id);
  };

  realSet = window.setTimeout.bind(window) as typeof setTimeout;
  realClear = window.clearTimeout.bind(window) as typeof clearTimeout;
  const start = (cb: unknown, ms: number, args: unknown[], every?: number) => {
    const id = nextId++;
    const call = typeof cb === "function" ? () => cb(...args) : () => {};
    timers.set(id, { cb: call, at: performance.now() + ms, every });
    if (held === null) onRealTime(id);
    return id;
  };
  const stop = (id?: number) => {
    if (id === undefined) return;
    const timer = timers.get(id);
    realClear(timer ? timer.real : id);
    timers.delete(id);
  };
  const delay = (ms: unknown, least: number) => Math.max(least, Number(ms) || 0);
  Object.assign(window, {
    setTimeout: (cb: unknown, ms?: number, ...args: unknown[]) => start(cb, delay(ms, 0), args),
    setInterval: (cb: unknown, ms?: number, ...args: unknown[]) => start(cb, delay(ms, 4), args, delay(ms, 4)),
    clearTimeout: stop,
    clearInterval: stop,
  });
}

function onRealTime(id: number): void {
  const timer = timers.get(id)!;
  timer.real = realSet(() => ring(id), timer.at - performance.now());
}

function ring(id: number): void {
  const timer = timers.get(id);
  if (!timer) return;
  if (timer.every) {
    timer.at += timer.every;
    if (held === null) onRealTime(id);
  } else timers.delete(id);
  timer.cb();
}

function onRealFrame(id: number): number {
  return realRaf((t) => run(id, t + ahead));
}

function run(id: number, t: number): void {
  const call = waiting.get(id);
  waiting.delete(id);
  call?.cb(t);
}

/** Holds the clock at the current time. What waits for a real frame, which may come late, takes the first step instead. */
export function holdClock(): number {
  held = performance.now();
  for (const call of waiting.values()) {
    if (call.real !== undefined) realCancel(call.real);
    call.real = undefined;
  }
  for (const timer of timers.values()) realClear(timer.real);
  return held;
}

/** Moves the held clock to `t`, runs the timers that are due and the frame callbacks that were waiting, and says how many. */
export function stepClock(t: number): number {
  held = t;
  const due = [...timers].filter(([, timer]) => timer.at <= t).sort(([, a], [, b]) => a.at - b.at);
  for (const [id] of due) ring(id);
  const frames = [...waiting.keys()];
  for (const id of frames) run(id, t);
  return due.length + frames.length;
}

/** Lets the clock run again; what still waits goes back to the real frames and to real time. */
export function releaseClock(): void {
  if (held !== null) ahead = Math.max(ahead, held - realNow());
  held = null;
  for (const [id, call] of waiting) call.real = onRealFrame(id);
  for (const id of timers.keys()) onRealTime(id);
}
