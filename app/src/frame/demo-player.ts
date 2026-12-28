// Plays a component's demo (see contract/demo.ts) as pointer, key and wheel events, on a clock the
// caller moves forward. Coordinates go from 0 to 1 inside the scene. The demo loops.

import { isText, pressKey, setRange } from "./keys.ts";

type Event =
  | { at: number; kind: "pointer"; type: "pointerdown" | "pointerup"; x: number; y: number }
  | { at: number; kind: "key"; key: string }
  | { at: number; kind: "wheel"; dy: number };
type Move = { from: number; to: number; x0: number; y0: number; x1: number; y1: number };

/** `advance` says whether the hand did something on the way. */
export type DemoPlayer = { advance(ms: number): boolean; length: number };

export function demoPlayer(steps: unknown[][] | undefined): DemoPlayer | null {
  if (!steps?.length) return null;
  const events: Event[] = [];
  const moves: Move[] = [];
  let t = 0;
  let x = 0.5;
  let y = 0.5;
  const moveTo = (nx: number, ny: number, ms: number) => {
    moves.push({ from: t, to: t + ms, x0: x, y0: y, x1: nx, y1: ny });
    x = nx;
    y = ny;
    t += ms;
  };
  for (const [name, a, b, c] of steps) {
    const num = (v: unknown, d = 0) => (typeof v === "number" ? v : d);
    if (name === "move") moveTo(num(a), num(b), num(c));
    else if (name === "down") events.push({ at: t, kind: "pointer", type: "pointerdown", x, y });
    else if (name === "up") events.push({ at: t, kind: "pointer", type: "pointerup", x, y });
    else if (name === "click") {
      moveTo(num(a), num(b), 0);
      events.push({ at: t, kind: "pointer", type: "pointerdown", x, y }, { at: t + 1, kind: "pointer", type: "pointerup", x, y });
      t += 1;
    } else if (name === "key") events.push({ at: t, kind: "key", key: String(a) });
    else if (name === "type") {
      const text = String(a);
      const ms = num(b, text.length * 80);
      [...text].forEach((ch, i) => events.push({ at: t + (i * ms) / text.length, kind: "key", key: ch }));
      t += ms;
    } else if (name === "scroll") {
      const ms = Math.max(1, num(b, 400));
      for (let s = 0; s < 10; s++) events.push({ at: t + (s * ms) / 10, kind: "wheel", dy: num(a) / 10 });
      t += ms;
    } else if (name === "wait") t += num(a);
  }
  const length = Math.max(t, 1);

  let done = 0;
  let pos = { x: 0.5, y: 0.5 };
  let down = false;
  let pressed: Element | null = null;
  let acts = 0;

  const point = () => {
    acts++;
    const box = document.querySelector(".scene")!.getBoundingClientRect();
    const cx = box.left + pos.x * box.width;
    const cy = box.top + pos.y * box.height;
    return { cx, cy, target: document.elementFromPoint(cx, cy) ?? document.body };
  };
  const pointer = (type: string) => {
    const { cx, cy, target } = point();
    const init = {
      clientX: cx,
      clientY: cy,
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
    };
    const buttons = down ? 1 : 0;
    target.dispatchEvent(new PointerEvent(type, { ...init, buttons, button: type === "pointermove" ? -1 : 0 }));
    // The browser gives its own answer to a real hand only: do the same for a click, its own slider and its text fields.
    if (type === "pointerdown") {
      pressed = target;
      if (isText(target)) target.focus({ preventScroll: true });
    }
    if (type !== "pointerup" && pressed instanceof HTMLInputElement && pressed.type === "range") slide(pressed, cx);
    if (type === "pointerup") {
      if (pressed === target) target.dispatchEvent(new MouseEvent("click", { ...init, detail: 1 }));
      pressed = null;
    }
  };

  return {
    length,
    advance(ms: number) {
      const before = acts;
      const lap = Math.floor(ms / length);
      const local = ms - lap * length;
      // events of every lap passed since the last call, then of this lap up to now
      const due = (from: number, to: number) => {
        for (const e of events) {
          const at = e.at;
          if (at < from || at > to) continue;
          if (e.kind === "pointer") {
            // the hand is where the step says, even when no picture was made of its way there
            if (pos.x !== e.x || pos.y !== e.y) {
              pos = { x: e.x, y: e.y };
              pointer("pointermove");
            }
            down = e.type === "pointerdown";
            pointer(e.type);
          } else if (e.kind === "key") {
            acts++;
            pressKey(e.key, false);
          } else {
            const { cx, cy, target } = point();
            target.dispatchEvent(new WheelEvent("wheel", { deltaY: e.dy, clientX: cx, clientY: cy, bubbles: true, cancelable: true }));
          }
        }
      };
      const doneLap = Math.floor(done / length);
      const doneLocal = done - doneLap * length;
      if (lap === doneLap) due(done === 0 ? -1 : doneLocal + 1e-6, local);
      else {
        due(doneLocal + 1e-6, length);
        for (let l = doneLap + 1; l < lap; l++) due(-1, length);
        due(-1, local);
      }
      done = ms;

      const m = moves.find((v) => local >= v.from && local <= v.to);
      if (m) {
        const k = m.to === m.from ? 1 : (local - m.from) / (m.to - m.from);
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        pos = { x: m.x0 + (m.x1 - m.x0) * e, y: m.y0 + (m.y1 - m.y0) * e };
        pointer("pointermove");
      }
      return acts > before;
    },
  };
}

/** Moves a slider of the browser to where the hand is. */
function slide(input: HTMLInputElement, x: number) {
  const { left, width } = input.getBoundingClientRect();
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  setRange(input, min + Math.min(1, Math.max(0, (x - left) / width)) * (max - min));
}
