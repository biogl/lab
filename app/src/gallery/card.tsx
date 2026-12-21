// A card of the grid: the preview fills it, labelled inside.
// A real component shows its frame, still. A placeholder shows an empty preview.
import { Link, useTheme } from "./chrome.tsx";
import { typeLabel, type Item } from "./catalog.ts";
import { frameSandbox, frameUrl } from "./frame-url.ts";
import { Logo } from "./logo.tsx";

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

// The card is only the demo: nothing written on it at rest. On hover its name rises in a small pill at
// the bottom left (on a touch screen the pill stays).
export function Card({ item, className }: { item: Item; className?: string }) {
  const [theme] = useTheme();
  return (
    <Link to={`/components/${item.name}`} className={`card ${className ?? ""}`}>
      <div className="card-media">
        {item.spec ? (
          <iframe
            src={frameUrl(item.name, { still: 1, rm: 1, bg: theme })}
            title={item.title}
            loading="lazy"
            sandbox={frameSandbox}
            tabIndex={-1}
          />
        ) : (
          <Blank />
        )}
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
