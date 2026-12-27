// The stage holds the component. Params start from the URL, then change live by postMessage
// from the parent only, so the iframe never reloads on each step.
import { Component as ReactComponent, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { caption, cleanParam, paramValue, type Component } from "../shared/types.ts";
import { GROUNDS, LIMITS, type Ground } from "../../../contract/meta.ts";

/** What the frame reads of a component: the exports of its file. */
export type Spec = Pick<Component, "name" | "meta" | "facts" | "params" | "demo">;

type Props = { spec: Spec; View: ComponentType<any>; query: URLSearchParams };

export function Stage({ spec, View, query }: Props) {
  const [params, setParams] = useState(() => initialParams(spec, query));
  const still = query.get("still") === "1";
  const [ground, setGround] = useState<Ground>(() => groundOf(query.get("bg"), spec));

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.ground = ground;
    root.style.background = GROUNDS[ground].bg;
    root.style.colorScheme = ground;
  }, [ground]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      // Safari gives a message the parent posts from a timer this window as its source, not the
      // parent; no other window can post one that looks like that.
      if (event.source !== window.parent && event.source !== window) return;
      const data = event.data;
      if (data?.type === "biogl:capture" && (data.kind === "image" || data.kind === "video")) {
        const reply = (msg: object) => window.parent.postMessage({ ...msg, id: data.id }, "*");
        const options = {
          title: spec.meta?.title ?? spec.name,
          ground: groundOf(data.ground, spec),
          demo: spec.demo,
          ms: spec.meta?.duration ?? LIMITS.durationDefault,
        };
        // Only the share popup needs it: the cards do not load it.
        const picture = import("./capture.ts").then(({ capture }) => capture(data.kind, options));
        picture.then(
          (blob) => reply({ type: "biogl:captured", blob }),
          (error: Error) => reply({ type: "biogl:capture-failed", message: error.message }),
        );
        return;
      }
      if (data?.type === "biogl:ground") {
        setGround(groundOf(data.ground, spec));
        return;
      }
      if (data?.type === "biogl:key" && typeof data.key === "string") {
        pressKey(data.key, data.shiftKey === true);
        return;
      }
      if (data?.type !== "biogl:params" || typeof data.params !== "object" || data.params === null) return;
      const next: Record<string, number | string> = {};
      for (const [key, p] of Object.entries(spec.params ?? {})) {
        const value = cleanParam(p, data.params[key]);
        if (value !== undefined) next[key] = value;
      }
      setParams((p) => ({ ...p, ...next }));
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "biogl:ready", name: spec.name }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, [spec]);

  // After a click on a button, the arrows are still for the main control. Chrome leaves them on the button,
  // Safari gives the focus to nothing.
  useEffect(() => {
    const keys = Object.keys(spec.meta?.keys ?? {});
    const onKey = (e: KeyboardEvent) => {
      if (!e.isTrusted || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!keys.includes(e.key === " " ? "Space" : e.key)) return;
      const on = document.activeElement;
      const button = on instanceof HTMLButtonElement && e.key !== " " && e.key !== "Enter";
      if (on !== document.body && !button) return;
      e.preventDefault();
      pressKey(e.key, e.shiftKey);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spec]);

  return (
    <div className="scene" role="img" aria-label={caption(spec)} data-still={still || undefined}>
      <Crash>{import.meta.env.DEV && query.get("crash") === "1" ? <Throw /> : <View {...params} />}</Crash>
    </div>
  );
}

// Where the keys go, the main control first: a slider, then what the component made focusable, then any control.
const KEY_TARGETS = ["[role='slider'][tabindex='0'], input[type='range']", "[tabindex='0']", "input, select, textarea, button, a[href]"];

/** A key the page passes on: the component takes the focus, so the next keys reach it by themselves. */
function pressKey(key: string, shiftKey: boolean) {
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
  // React follows an input by its value setter: go through the native one, so it sees the change.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, String(next));
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

/** The ground asked for, else the one the component declares, else light. */
function groundOf(raw: unknown, spec: Spec): Ground {
  return raw === "light" || raw === "dark" ? raw : (spec.meta?.ground ?? "light");
}

function initialParams(spec: Spec, query: URLSearchParams) {
  const out: Record<string, number | string> = {};
  for (const [key, p] of Object.entries(spec.params ?? {})) {
    out[key] = cleanParam(p, query.get(`p.${key}`)) ?? paramValue(p);
  }
  return out;
}

// A demo that throws shows one quiet line and a restart, instead of an empty stage. Restart mounts
// the component again from scratch.
class Crash extends ReactComponent<{ children: ReactNode }, { broken: boolean; run: number }> {
  state = { broken: false, run: 0 };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    if (!this.state.broken) {
      return (
        <div key={this.state.run} style={{ display: "contents" }}>
          {this.props.children}
        </div>
      );
    }
    return (
      <div className="crashed">
        <p>This demo stopped working.</p>
        <button type="button" onClick={() => this.setState((s) => ({ broken: false, run: s.run + 1 }))}>
          Restart
        </button>
      </div>
    );
  }
}

// dev only (?crash=1): a component that throws, to see the crash screen
function Throw(): never {
  throw new Error("biogl: test crash (?crash=1)");
}
