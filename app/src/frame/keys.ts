// Keys and values a component gets from the page or from its demo, not from a real hand.

// Where the keys go, the main control first: a slider, then what the component made focusable, then any control.
const KEY_TARGETS = ["[role='slider'][tabindex='0'], input[type='range']", "[tabindex='0']", "input, select, textarea, button, a[href]"];

/** A key the page passes on: the component takes the focus, so the next keys reach it by themselves. */
export function pressKey(key: string, shiftKey: boolean) {
  const target = KEY_TARGETS.map((s) => document.querySelector<HTMLElement | SVGElement>(`.scene :is(${s}):not(:disabled)`)).find(Boolean);
  if (!target) return;
  target.focus({ preventScroll: true });
  const taken = !target.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
  target.dispatchEvent(new KeyboardEvent("keyup", { key, shiftKey, bubbles: true }));
  if (taken) return;
  // The browser gives its own answer to real keys only: do the same for the two native controls that have one.
  if (target instanceof HTMLInputElement && target.type === "range") moveRange(target, key);
  else if (target instanceof HTMLButtonElement && (key === "Enter" || key === " ")) target.click();
}

function moveRange(input: HTMLInputElement, key: string) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const step = Number(input.step) || (max - min) / 100;
  const now = Number(input.value);
  const next = { ArrowRight: now + step, ArrowUp: now + step, ArrowLeft: now - step, ArrowDown: now - step, Home: min, End: max }[key];
  if (next === undefined) return;
  setRange(input, next);
}

/** Gives a slider of the browser a value, as a hand on it would. */
export function setRange(input: HTMLInputElement, value: number) {
  // React follows an input by its value setter: go through the native one, so it sees the change.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, String(value));
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
