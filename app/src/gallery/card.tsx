// A card of the grid: the preview fills it, labelled inside.
// A real component shows its frame, still. A placeholder shows an empty preview.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useTheme } from "./chrome.tsx";
import { typeLabel, type Item } from "./catalog.ts";
import { frameSandbox, frameUrl } from "./frame-url.ts";
import { Logo } from "./logo.tsx";
import { GROUNDS } from "../frame/capture.ts";

// The preview of a placeholder: one small component panel, the same everywhere, so the wall can be
// pictured full; a row with a dot and a title, two lines, a green button.
export function Blank() {
  return (
    <span className="blank" aria-hidden="true">
      <span className="blank-ui">
        <span className="bu-head">
          <span className="bu-dot" />
          <span className="bu-line bu-title" />
        </span>
        <span className="bu-line" />
        <span className="bu-line bu-short" />
        <span className="bu-btn" />
      </span>
    </span>
  );
}

/** The narrowest width a component is previewed at, in px. */
const PREVIEW = 336;

// The card is only the demo: nothing written on it at rest. On hover its name rises in a small pill at
// the bottom left (on a touch screen the pill stays).
export function Card({ item, className }: { item: Item; className?: string }) {
  const [theme] = useTheme();
  // The frame keeps the address it started with: a new theme is sent by message, so it never reloads.
  const [src] = useState(() => frameUrl(item.name, { still: 1, rm: 1, bg: theme }));
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const sendGround = () => frame.current?.contentWindow?.postMessage({ type: "biogl:ground", ground: theme }, "*");
    // Also once the frame says it is ready, in case the theme changed while it was loading.
    const onReady = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && event.data?.type === "biogl:ready") sendGround();
    };
    sendGround();
    window.addEventListener("message", onReady);
    return () => window.removeEventListener("message", onReady);
  }, [theme]);
  // A component is drawn for a card of PREVIEW px: in a narrower one the whole preview shrinks, like a picture.
  const media = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / PREVIEW)));
    observer.observe(media.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <Link to={`/components/${item.name}`} className={`card ${className ?? ""}`} style={{ "--ground": GROUNDS[theme].bg } as CSSProperties}>
      <div className="card-media" ref={media} style={{ "--scale": scale } as CSSProperties}>
        {item.spec ? <iframe ref={frame} src={src} title={item.title} loading="lazy" sandbox={frameSandbox} tabIndex={-1} /> : <Blank />}
      </div>
      <span className="card-tag">
        <span className="card-title">{item.title}</span>
        <span className="card-cat">{typeLabel(item.type)}</span>
      </span>
    </Link>
  );
}

export function ViewAll({ count, className }: { count: number; className?: string }) {
  return (
    <Link to="/components" className={`view-all ${className ?? ""}`}>
      <Logo className="view-all-mark" />
      <span className="view-all-label">
        View all
        <br />
        {count > 1 ? `${count} components` : "components"}
      </span>
    </Link>
  );
}
