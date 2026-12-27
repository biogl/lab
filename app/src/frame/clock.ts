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
let realRaf: typeof requestAnimationFrame;
let realCancel: typeof cancelAnimationFrame;
/** The callbacks waiting for a frame: a real one, or the next step while the clock is held. */
const waiting = new Map<number, { cb: FrameRequestCallback; real?: number }>();

export function installSteppableClock(): void {
  const realNow = performance.now.bind(performance);
  realRaf = window.requestAnimationFrame.bind(window);
  realCancel = window.cancelAnimationFrame.bind(window);
  performance.now = () => held ?? realNow();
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
}

function onRealFrame(id: number): number {
  return realRaf((t) => run(id, t));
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
  return held;
}

/** Moves the held clock to `t` and runs the frame callbacks that were waiting. */
export function stepClock(t: number): void {
  held = t;
  for (const id of [...waiting.keys()]) run(id, t);
}

/** Lets the clock run again; callbacks still waiting go back to the real frames. */
export function releaseClock(): void {
  held = null;
  for (const [id, call] of waiting) call.real = onRealFrame(id);
}
