// The page of one component: the sheet (stage and settings), then the docs.
// Under the site nav, a large panel: the stage (back, Preview / Code) and on its right an inset card
// with the name, the props as rows, and two buttons: copy a prompt for an AI agent, or copy the code.
// Under it, the docs: installation (copy the file by hand, or the shadcn CLI), usage, props table,
// keyboard, credits, license, then the previous and next components.
// Under 1024 px everything stacks: the stage, the card, the docs.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { sources } from "virtual:biogl/components";
import { packagesToInstall } from "../../../contract/allowlist.ts";
import { linkAssets } from "../../../contract/assets.ts";
import { COMPONENT_INDEX } from "../../../contract/files.ts";
import { componentUrl, registryUrl } from "../../../contract/site.ts";
import { integrationPrompt, paramType, pascal } from "../../../contract/prompt.ts";
import { caption, paramValue, refLink, type Author, type Component, type Param } from "../shared/types.ts";
import { Link, useTheme } from "./chrome.tsx";
import { items, type Item } from "./catalog.ts";
import { Blank } from "./card.tsx";
import { frameSandbox, frameUrl } from "./frame-url.ts";
import { ShareDialog } from "./share-dialog.tsx";
import { GROUNDS, type Ground } from "../frame/capture.ts";
import { ArrowRight, Check, Copy, CopyPrompt, LinkIcon, ShareIcon } from "./icons.tsx";

// Links to a component's file point at main.
const REPO = "https://github.com/biogl/ui";

type Values = Record<string, number | string>;
type View = "preview" | "code";

/** Copies text, then says so for 1.5 s. */
function useCopy(): [boolean, (text: string) => void] {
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

/** The source of a component, with the values set in Props. */
function useSource(spec: Component | undefined, values: Values): string {
  const [code, setCode] = useState("");
  useEffect(() => {
    if (!spec) return;
    let live = true;
    sources[spec.name]?.().then((m) => live && setCode(withValues(m.default, values)));
    return () => {
      live = false;
    };
  }, [spec, values]);
  return code;
}

export function ComponentPage({ item }: { item: Item }) {
  const spec = item.spec;
  const frame = useRef<HTMLIFrameElement>(null);
  const [view, setView] = useState<View>("preview");
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(Object.entries(spec?.params ?? {}).map(([k, p]) => [k, paramValue(p)])),
  );
  // The stage follows the site theme; the background row still switches it by hand.
  const [theme] = useTheme();
  const [ground, setGround] = useState<Ground>(theme);
  const code = useSource(spec, values);
  const [codeCopied, copyCode] = useCopy();
  const [promptCopied, copyPrompt] = useCopy();

  const setParam = (key: string, value: number | string) => {
    setValues((v) => ({ ...v, [key]: value }));
    // A sandboxed frame has the origin "null", so the target must be "*". The values are not secret.
    frame.current?.contentWindow?.postMessage({ type: "biogl:params", params: { [key]: value } }, "*");
  };

  const setBackground = (next: Ground) => {
    setGround(next);
    frame.current?.contentWindow?.postMessage({ type: "biogl:ground", ground: next }, "*");
  };
  useEffect(() => setBackground(theme), [theme]);

  // The component's keys work before any click: while the stage is in view and nothing else has the
  // focus, they go to the component instead of scrolling the page.
  useEffect(() => {
    const keys = Object.keys(spec?.meta?.keys ?? {});
    const onKey = (e: KeyboardEvent) => {
      const stage = frame.current;
      if (!stage || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.activeElement !== document.body || !keys.includes(e.key === " " ? "Space" : e.key)) return;
      const box = stage.getBoundingClientRect();
      const seen = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
      if (seen < box.height / 2) return;
      e.preventDefault();
      stage.focus({ preventScroll: true });
      stage.contentWindow?.postMessage({ type: "biogl:key", key: e.key, shiftKey: e.shiftKey }, "*");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spec]);

  // The frame starts with the values and the ground set so far. The stage keeps the address it
  // opened with: a new address would reload the frame (a blank flash on every change), so later
  // changes go by message. Back from the code, a new frame opens with the values of now. The share popup opens its own frame, with the values of now.
  const params = { ...Object.fromEntries(Object.entries(values).map(([k, v]) => [`p.${k}`, v])), bg: ground };
  const src = spec ? frameUrl(item.name, params) : "";
  const [stageSrc, setStageSrc] = useState(src);
  const show = (next: View) => {
    if (next !== view) setStageSrc(src);
    setView(next);
  };
  const props = Object.entries(spec?.params ?? {});

  return (
    <main id="content" className="fiche">
      <div className="sheet">
        <div className="sheet-stage">
          <div className="sheet-top">
            <Link to="/components" className="round" aria-label="All components" title="All components">
              <ArrowRight className="flip" />
            </Link>
            <div className="seg" role="tablist" aria-label="View">
              {(["preview", "code"] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => show(v)}>
                  {v === "preview" ? "Preview" : "Code"}
                </button>
              ))}
            </div>
            <span className="round-spacer" />
          </div>

          <div className="sheet-view">
            {view === "preview" ? (
              spec ? (
                <iframe ref={frame} src={stageSrc} title={item.title} sandbox={frameSandbox} style={{ background: GROUNDS[ground].bg }} />
              ) : (
                <Blank />
              )
            ) : (
              <Source code={linkAssets(code)} spec={spec} />
            )}
          </div>
        </div>

        <aside className="sheet-card" aria-label="Settings">
          <div className="sheet-head">
            <h1>{item.title}</h1>
            <Share name={item.name} title={item.title} src={src} ground={ground} />
          </div>
          <p className="sheet-caption">{item.caption}</p>
          <form className="rows" onSubmit={(e) => e.preventDefault()}>
            {spec && (
              <button type="button" className="row row-switch" onClick={() => setBackground(ground === "light" ? "dark" : "light")}>
                <span>background</span>
                <span className="row-color">
                  <span className="row-swatch" style={{ background: GROUNDS[ground].bg }} />
                  {ground}
                </span>
              </button>
            )}
            {props.length > 0
              ? props.map(([key, p]) => <Row key={key} name={key} param={p} value={values[key]} onChange={(v) => setParam(key, v)} />)
              : // a placeholder's settings, as grey rows
                [64, 48, 56].map((w) => (
                  <span key={w} className="row row-blank" aria-hidden="true">
                    <span className="bu-line" style={{ width: `${w}px` }} />
                    <span className="bu-line" style={{ width: "32px" }} />
                  </span>
                ))}
          </form>
          <div className="sheet-actions">
            <button
              type="button"
              className="sheet-copy sheet-copy-prompt"
              disabled={!spec}
              onClick={() =>
                spec &&
                copyPrompt(
                  integrationPrompt({
                    name: spec.name,
                    title: spec.meta.title,
                    caption: caption(spec),
                    code,
                    params: spec.params,
                    keys: spec.meta.keys,
                    values,
                  }),
                )
              }
            >
              {promptCopied ? <Check /> : <CopyPrompt />}
              {promptCopied ? "Copied" : "Copy prompt"}
            </button>
            <button type="button" className="sheet-copy sheet-copy-alt" disabled={!spec} onClick={() => copyCode(code)}>
              {codeCopied ? "Copied" : "Copy code"}
            </button>
          </div>
        </aside>
      </div>

      <Docs item={item} spec={spec} values={values} code={code} />
    </main>
  );
}

/** The link to the page, to copy or to post on X. Always the public address, even in dev. */
function Share({ name, title, src, ground }: { name: string; title: string; src: string; ground: Ground }) {
  const [copied, copy] = useCopy();
  const [sharing, setSharing] = useState(false);
  const url = componentUrl(name);
  return (
    <div className="sheet-share">
      <button
        type="button"
        className="round round-small"
        onClick={() => copy(url)}
        aria-label={copied ? "Link copied" : "Copy link"}
        title={copied ? "Link copied" : "Copy link"}
      >
        {copied ? <Check /> : <LinkIcon />}
      </button>
      <button type="button" className="round round-small" disabled={!src} onClick={() => setSharing(true)} aria-label="Share" title="Share">
        <ShareIcon />
      </button>
      {sharing && <ShareDialog name={name} title={title} src={src} ground={ground} onClose={() => setSharing(false)} />}
    </div>
  );
}

/* ───────────── A setting, one row: its name on the left, its control on the right ───────────── */

function Row({
  name,
  param,
  value,
  onChange,
}: {
  name: string;
  param: Param;
  value: number | string | undefined;
  onChange: (v: number | string) => void;
}) {
  if ("options" in param) {
    return (
      <label className="row">
        <span>{name}</span>
        <span className="row-select">
          {String(value)}
          <select value={String(value)} onChange={(e) => onChange(e.currentTarget.value)}>
            {param.options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </span>
      </label>
    );
  }
  if ("color" in param) {
    return (
      <label className="row">
        <span>{name}</span>
        <span className="row-color">
          <span className="row-swatch" style={{ background: String(value) }} />
          {String(value)}
          <input type="color" value={String(value)} onChange={(e) => onChange(e.currentTarget.value)} />
        </span>
      </label>
    );
  }
  // a number: the whole row is the slider, filled up to the value
  const fill = ((Number(value) - param.min) / (param.max - param.min)) * 100;
  return (
    <label className="row row-range" style={{ "--fill": `${fill}%` } as React.CSSProperties}>
      <span>{name}</span>
      <output>{String(value)}</output>
      <input
        type="range"
        aria-label={name}
        min={param.min}
        max={param.max}
        step={param.step ?? 0.01}
        value={Number(value)}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      />
    </label>
  );
}

/* ───────────── The docs under the sheet ───────────── */

function Docs({ item, spec, values, code }: { item: Item; spec?: Component; values: Values; code: string }) {
  // what the file imports besides React, read from the code itself, so the line never says more than is true
  const needs = packagesToInstall([...code.matchAll(/^import[^"']*["']([^"'.][^"']*)["']/gm)].map((m) => m[1]));
  const file = spec?.rel ?? `components/${item.name}.tsx`;
  const fn = pascal(item.name);
  const props = Object.entries(spec?.params ?? {});
  const index = items.findIndex((i) => i.name === item.name);
  const prev = index > 0 ? items[index - 1] : undefined;
  const next = index >= 0 && index < items.length - 1 ? items[index + 1] : undefined;

  return (
    <div className="docs">
      <article className="docs-body">
        <Part id="installation" title="Installation">
          <Tabs
            tabs={[
              {
                id: "manual",
                label: "Manual",
                body: (
                  <ol className="steps">
                    <li>
                      {file.endsWith(`/${COMPONENT_INDEX}`) ? (
                        // a folder component: only the copied code carries its files
                        <>
                          Copy the code with <b>Copy code</b>. The files it uses are in it.
                        </>
                      ) : (
                        <>
                          Copy the code with <b>Copy code</b>, or take <a href={`${REPO}/blob/main/${file}`}>{file}</a> on GitHub.
                        </>
                      )}
                    </li>
                    <li>
                      Paste it into your project, for example in <code>components/{item.name}.tsx</code>.
                    </li>
                    <li>
                      {needs.length ? (
                        <>
                          Install what it uses: <code>npm i {needs.join(" ")}</code>. Then import it and change it the way you like.
                        </>
                      ) : (
                        "Import it and change it the way you like. It needs nothing but React."
                      )}
                    </li>
                  </ol>
                ),
              },
              {
                id: "cli",
                label: "CLI",
                // The shadcn registry item that lab build writes; greyed while the component is not there.
                body: <Command text={`npx shadcn@latest add ${registryUrl(item.name)}`} soon={!spec} />,
              },
            ]}
          />
        </Part>

        <Part id="usage" title="Usage">
          <Command text={`import ${fn} from "@/components/${item.name}";\n\n<${fn} />`} />
        </Part>

        {props.length > 0 && (
          <Part id="props" title="Props">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Default</th>
                </tr>
              </thead>
              <tbody>
                {props.map(([key, p]) => (
                  <tr key={key}>
                    <td>
                      <code>{key}</code>
                    </td>
                    <td className="table-type">{paramType(p)}</td>
                    <td>
                      <code>{String(paramValue(p))}</code>
                      {values[key] !== paramValue(p) && <span className="table-now"> now {String(values[key])}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Part>
        )}

        {spec?.meta?.keys && (
          <Part id="keyboard" title="Keyboard">
            <table className="table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(spec.meta.keys).map(([key, action]) => (
                  <tr key={key}>
                    <td>
                      <kbd>{key}</kbd>
                    </td>
                    <td>{action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Part>
        )}

        {(spec?.meta?.credits || refLink(spec?.meta?.ref)) && (
          <Part id="credits" title="Credits">
            <ul className="docs-list">
              {refLink(spec?.meta?.ref) && (
                <li>
                  Inspired by{" "}
                  <a href={spec?.meta?.ref} rel="noreferrer">
                    {spec?.meta?.ref}
                  </a>
                </li>
              )}
              {spec?.meta?.credits?.map((c) => (
                <li key={c.file}>
                  {c.file}: {c.source} ({c.license})
                </li>
              ))}
            </ul>
          </Part>
        )}

        {/* who made it and under what licence, in one sentence */}
        <p className="about">
          Made by{" "}
          {spec?.meta?.author ? (
            <Maker author={spec.meta.author} />
          ) : (
            // a placeholder's author, as a grey line
            <span className="maker maker-blank" aria-hidden="true">
              <span className="maker-dot" />
              <span className="bu-line" style={{ width: "64px" }} />
            </span>
          )}
          , free under <a href={`${REPO}/blob/main/LICENSE`}>MIT</a>.
        </p>
      </article>
      <nav className="pn" aria-label="Previous and next">
        {prev ? (
          <Link to={`/components/${prev.name}`} className="pn-link">
            <span className="pn-dir">
              <ArrowRight className="flip" /> Previous
            </span>
            <span className="pn-name">{prev.title}</span>
          </Link>
        ) : null}
        {next && (
          <Link to={`/components/${next.name}`} className="pn-link pn-next">
            <span className="pn-dir">
              Next <ArrowRight />
            </span>
            <span className="pn-name">{next.title}</span>
          </Link>
        )}
      </nav>
    </div>
  );
}

/** "By Name ↗": the picture, the name and the link the author set in the component file. */
function Maker({ author }: { author: string | Author }) {
  const a: Author =
    typeof author === "string"
      ? { name: author, url: `https://github.com/${author}`, avatar: `https://github.com/${author}.png?size=48` }
      : author;
  return (
    <a className="maker" href={a.url} rel="noreferrer">
      <img src={a.avatar} alt="" width={20} height={20} />
      {a.name}
    </a>
  );
}

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="part">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Tabs({ tabs }: { tabs: { id: string; label: string; body: ReactNode }[] }) {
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
function Command({ text, soon = false }: { text: string; soon?: boolean }) {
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

/* ───────────── The code view of the stage ───────────── */

function Source({ code, spec }: { code: string; spec?: Component }) {
  if (!spec) return <p className="source-empty">The code of this component comes with its first release.</p>;
  const lines = code.split("\n");
  return (
    <div className="source">
      <pre style={{ "--gutter": `${String(lines.length).length}ch` } as React.CSSProperties}>
        <code>
          {lines.map((line, i) => (
            <span key={i} className="line">
              {line || " "}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

// The copied code keeps the values set in Props.
// The copied code carries the values set in the gallery: each param's default (value, or color
// for a colour) is rewritten inside the params export only.
function withValues(source: string, values: Values): string {
  const head = /export\s+const\s+params\b[^=]*=\s*\{/.exec(source);
  if (!head) return source;
  const from = head.index + head[0].length;
  let region = source.slice(from);
  for (const [key, value] of Object.entries(values)) {
    const name = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`((?:^|[{,\\s])${name}\\s*:\\s*\\{[^}]*?\\b(?:value|color)\\s*:\\s*)("[^"]*"|'[^']*'|[^,}\\s]+)`);
    region = region.replace(re, (_, lead: string) => `${lead}${typeof value === "string" ? JSON.stringify(value) : value}`);
  }
  return source.slice(0, from) + region;
}
