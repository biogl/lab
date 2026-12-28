// Keys and values a component gets from the page or from its demo, not from a real hand.

// Where the keys go, the main control first: a slider, then what the component made focusable, then any control.
const KEY_TARGETS = ["[role='slider'][tabindex='0'], input[type='range']", "[tabindex='0']", "input, select, textarea, button, a[href]"];

/** A key the page passes on: the component takes the focus, so the next keys reach it by themselves. */
export function pressKey(key: string, shiftKey: boolean) {
  const target =
    typedIn() ?? KEY_TARGETS.map((s) => document.querySelector<HTMLElement | SVGElement>(`.scene :is(${s}):not(:disabled)`)).find(Boolean);
  if (!target) return;
  target.focus({ preventScroll: true });
  const taken = !target.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
  target.dispatchEvent(new KeyboardEvent("keyup", { key, shiftKey, bubbles: true }));
  if (taken) return;
  // The browser gives its own answer to real keys only: do the same for the native controls that have one.
  if (target instanceof HTMLInputElement && target.type === "range") moveRange(target, key);
  else if (target instanceof HTMLButtonElement && (key === "Enter" || key === " ")) target.click();
  else if (isText(target) && !target.readOnly) {
    if (key.length === 1) setValue(target, target.value + key);
    else if (key === "Backspace") setValue(target, target.value.slice(0, -1));
    else if (key === "Enter" && target instanceof HTMLInputElement) target.form?.requestSubmit();
  }
}

const TEXT = /^(text|email|search|tel|url|password)$/;

/** A field one writes in. */
export function isText(e: Element | null): e is HTMLInputElement | HTMLTextAreaElement {
  return e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && TEXT.test(e.type));
}

/** The text field of the component that has the focus: what is typed goes there, before any other control. */
function typedIn() {
  const e = document.activeElement;
  return isText(e) && e.closest(".scene") ? e : null;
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
  setValue(input, String(value));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function setValue(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  // React follows a field by its value setter: go through the native one, so it sees the change.
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
