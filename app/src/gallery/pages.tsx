// The small pages: 404, Privacy and Terms.
import { Link } from "./chrome.tsx";
import { Logo } from "./logo.tsx";

/* ───────────── 404, error, demo opened alone ───────────── */

type NoticeProps = { code: string; line: string; children: React.ReactNode };

// A page alone (no nav, no footer) in the hero's card: the giant grey symbol and the glow behind,
// then a big word, one line, the way out. The 404, the error screen and the demo opened alone use it.
export function Notice({ code, line, children }: NoticeProps) {
  return (
    <main className="hero-frame">
      <div className="hero missing">
        <Logo className="hero-mark" />
        <div className="hero-glow" aria-hidden="true" />
        <div className="missing-in">
          <h1 className="missing-code rise" style={{ "--i": 1 } as React.CSSProperties}>
            {code}
          </h1>
          <p className="missing-line rise" style={{ "--i": 2 } as React.CSSProperties}>
            {line}
          </p>
          <div className="missing-actions rise" style={{ "--i": 3 } as React.CSSProperties}>
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}

export function Missing() {
  return (
    <Notice code="404" line="This page could not be found.">
      <Link to="/" className="missing-home">
        Back home
      </Link>
    </Notice>
  );
}

// When the site itself breaks. A plain <a>, not the router's Link: the page reloads from scratch.
export function Broken() {
  return (
    <Notice code="Error" line="Something went wrong on this page.">
      <button type="button" className="missing-home" onClick={() => location.reload()}>
        Reload
      </button>
      <a href={import.meta.env.BASE_URL} className="missing-home">
        Back home
      </a>
    </Notice>
  );
}

/* ───────────── Privacy and Terms ───────────── */

type LegalSection = { heading: string; body: React.ReactNode };

const ISSUES = "https://github.com/biogl/ui/issues";

const PRIVACY: LegalSection[] = [
  {
    heading: "What we collect",
    body: "Nothing. There is no account, no analytics, no advertising and no cookie.",
  },
  {
    heading: "What stays in your browser",
    body: "Two entries in local storage: the theme you picked, and the number of GitHub stars, kept for an hour so the page asks GitHub less often. Clearing your browser data removes them.",
  },
  {
    heading: "Who else sees your visit",
    body: (
      <>
        The site is hosted on GitHub Pages, so GitHub receives your IP address like any web host (
        <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" rel="noreferrer">
          GitHub Privacy Statement
        </a>
        ). Your browser also asks the GitHub API for the star count, and loads each author's picture from the address they set, often GitHub
        or X.
      </>
    ),
  },
  {
    heading: "Contact",
    body: (
      <>
        Open an issue on <a href={ISSUES}>biogl/ui</a>.
      </>
    ),
  },
];

const TERMS: LegalSection[] = [
  {
    heading: "Using the components",
    body: "Copy them, change them and ship them in any project, commercial ones included.",
  },
  {
    heading: "License",
    body: "The code is under the MIT license. Videos and posters are under CC BY 4.0: credit biogl when you use them. Assets inside a component keep the license listed in its credits.",
  },
  {
    heading: "Accuracy",
    body: (
      <>
        Components show biology simplified for the screen. They are not a reference for research or medical decisions. If one is wrong,{" "}
        <a href={ISSUES}>open an issue</a>.
      </>
    ),
  },
  {
    heading: "No warranty",
    body: "The site and the components are provided as is, without warranty of any kind, as the MIT license says.",
  },
  {
    heading: "Changes",
    body: "These terms can change. The date at the top says when they last did.",
  },
];

function Legal({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <main id="content" className="prose-page">
      <header className="prose-head">
        <h1>{title}</h1>
        <p>{intro}</p>
        <p className="prose-date">Last updated December 19, 2026</p>
      </header>
      <div className="legal">
        {sections.map((s) => (
          <section key={s.heading}>
            <h2>{s.heading}</h2>
            <p className="prose-text">{s.body}</p>
          </section>
        ))}
      </div>
    </main>
  );
}

export const Privacy = () => <Legal title="Privacy Policy" intro="How biogl handles your data." sections={PRIVACY} />;
export const Terms = () => <Legal title="Terms of Use" intro="The rules for using the biogl site and its components." sections={TERMS} />;
