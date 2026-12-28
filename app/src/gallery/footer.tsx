// The footer: the lockup and one sentence, four columns of links, then the field of lobes with the © and the legal links over it.
import { useEffect, useRef } from "react";
import { GITHUB_URL, Link } from "./chrome.tsx";
import { startFootBand } from "./foot-band.ts";
import { Lockup } from "./logo.tsx";

type Col = { title: string; links: { label: string; to?: string; url?: string }[] };

const COLS: Col[] = [
  {
    title: "Components",
    links: [{ label: "All", to: "/components" }],
  },
  {
    title: "Library",
    links: [
      { label: "MCP", to: "/mcp" },
      { label: "Brand", to: "/brand" },
    ],
  },
  {
    title: "Open source",
    links: [
      { label: "Organization", url: GITHUB_URL },
      { label: "Contribute", url: `${GITHUB_URL}/ui/blob/main/CONTRIBUTING.md` },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", to: "/privacy" },
      { label: "Terms", to: "/terms" },
      { label: "License", url: `${GITHUB_URL}/ui/blob/main/LICENSE` },
    ],
  },
];

function FootLink({ label, to, url }: Col["links"][number]) {
  if (to) return <Link to={to}>{label}</Link>;
  const outside = url?.startsWith("http");
  return (
    <a href={url} target={outside ? "_blank" : undefined} rel={outside ? "noreferrer" : undefined}>
      {label}
    </a>
  );
}

function Field() {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => (host.current && canvas.current ? startFootBand(host.current, canvas.current) : undefined), []);
  return (
    <div className="foot-field" ref={host} aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="foot">
      <div className="foot-top">
        <div className="foot-brand">
          <Link to="/" className="foot-word" aria-label="biogl home">
            <Lockup />
          </Link>
          <p className="foot-say">React components about living things, made to look good and to be copied.</p>
        </div>
        <nav className="foot-cols" aria-label="Footer">
          {COLS.map((col) => (
            <div className="foot-col" key={col.title}>
              <h2>{col.title}</h2>
              <ul>
                {col.links.map((l) => (
                  <li key={l.label}>
                    <FootLink {...l} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="foot-end">
        <Field />
        <div className="foot-base">
          <span>© {year} biogl</span>
          <nav className="foot-legal" aria-label="Legal">
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <a href={`${GITHUB_URL}/ui/blob/main/LICENSE`} target="_blank" rel="noreferrer">
              License
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
