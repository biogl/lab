// Blocks of code to copy, and the tabs that switch between them: the component pages and /mcp use them.
import { useRef, useState, type ReactNode } from "react";
import { Check, Copy } from "./icons.tsx";

/** Copies text, then says so for 1.5 s. */
export function useCopy(): [boolean, (text: string) => void] {
  const [done, setDone] = useState(false);
  const timer = useRef<number>(undefined);
  const copy = (text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setDone(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setDone(false), 1500);
    });
  };
  return [done, copy];
}

export function Tabs({ tabs }: { tabs: { id: string; label: string; body: ReactNode }[] }) {
  const [on, setOn] = useState(tabs[0].id);
  return (
    <div className="tabs">
      <div className="seg seg-small" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={on === t.id} onClick={() => setOn(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tabs.find((t) => t.id === on)?.body}
    </div>
  );
}

/** A block of code with a copy button; "soon" greys it and says it is not there yet. */
export function Command({ text, soon = false }: { text: string; soon?: boolean }) {
  const [done, copy] = useCopy();
  return (
    <div className="cmd" data-soon={soon}>
      <pre>
        <code>{text}</code>
      </pre>
      {soon ? (
        <span className="cmd-soon">Soon</span>
      ) : (
        <button
          type="button"
          className="round round-small"
          onClick={() => copy(text)}
          aria-label={done ? "Copied" : "Copy"}
          title={done ? "Copied" : "Copy"}
        >
          {done ? <Check /> : <Copy />}
        </button>
      )}
    </div>
  );
}
