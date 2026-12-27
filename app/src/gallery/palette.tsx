// ⌘K: a search palette over every component, opened from anywhere on the site.
// Arrows move, Enter opens, Escape closes.
import { useEffect, useMemo, useRef, useState } from "react";
import { typeLabel, items, released, matches } from "./catalog.ts";
import { Search } from "./icons.tsx";
import { go } from "./router.ts";

const OPEN = "biogl:palette";

export function openPalette(): void {
  window.dispatchEvent(new Event(OPEN));
}

export function Palette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<Element | null>(null);

  useEffect(() => {
    const show = () => {
      back.current = document.activeElement;
      setQ("");
      setAt(0);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) setOpen(false);
        else show();
      }
    };
    window.addEventListener(OPEN, show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN, show);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) input.current?.focus();
    else if (back.current instanceof HTMLElement) back.current.focus();
  }, [open]);

  // The chosen line stays in view as the arrows move it.
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (open) list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [open, at, q]);

  const shown = useMemo(() => {
    return items.filter((i) => matches(i, q));
  }, [q]);

  const pick = (i: number) => {
    const item = shown[i];
    if (!item) return;
    setOpen(false);
    go(`/components/${item.name}`);
    window.scrollTo(0, 0);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setAt((a) => Math.min(shown.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAt((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") pick(at);
  };

  return (
    <div className="palette-veil" data-open={open} onClick={() => setOpen(false)} inert={!open}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search components"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKey}
      >
        <label className="palette-search">
          <Search />
          <input
            ref={input}
            value={q}
            placeholder="Search components"
            onChange={(e) => {
              setQ(e.currentTarget.value);
              setAt(0);
            }}
            aria-controls="palette-list"
            aria-activedescendant={shown[at] ? `palette-${shown[at].name}` : undefined}
          />
          <kbd>esc</kbd>
        </label>
        <ul ref={list} className="palette-list" id="palette-list" role="listbox">
          {shown.map((item, i) => (
            <li
              key={item.name}
              id={`palette-${item.name}`}
              role="option"
              aria-selected={i === at}
              // A list that scrolls under a still mouse also sends a move: only a real one chooses.
              onMouseMove={(e) => (e.movementX || e.movementY) && setAt(i)}
              onClick={() => pick(i)}
            >
              <span>{item.title}</span>
              <span className="palette-cat">{typeLabel(item.type)}</span>
            </li>
          ))}
          {shown.length === 0 && <li className="palette-none">Nothing found.</li>}
        </ul>
        <div className="palette-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> to move, <kbd>↵</kbd> to open
          </span>
          {released > 0 && (
            <span>
              {shown.length} of {items.length}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
