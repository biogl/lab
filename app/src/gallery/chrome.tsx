// The parts every page shares: the internal link, the theme, the floating nav and its mobile menu.
import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { GitHub, MOON_D, StarBiogl, SUN_D } from "./icons.tsx";
import { Lockup } from "./logo.tsx";
import { startNavShape } from "./nav-shape.ts";
import { href, onLinkClick } from "./router.ts";

export const GITHUB_URL = "https://github.com/biogl";
// The repository whose stars the nav shows.
export const GITHUB_REPO = "biogl/ui";

const STARS_KEY = "biogl:stars";
const STARS_TTL = 60 * 60 * 1000; // read GitHub at most once an hour per visitor
const COUNT_MS = 900;

/** The repository's star count, live from GitHub, cached an hour; null until known or when it fails. */
function useStars(repo: string): number | null {
  const [stars, setStars] = useState<number | null>(null);
  useEffect(() => {
    try {
      const hit = JSON.parse(localStorage.getItem(STARS_KEY) ?? "null") as { repo: string; n: number; at: number } | null;
      if (hit && hit.repo === repo && Date.now() - hit.at < STARS_TTL) {
        setStars(hit.n);
        return;
      }
    } catch {
      /* no storage: just ask GitHub */
    }
    const ctl = new AbortController();
    fetch(`https://api.github.com/repos/${repo}`, { signal: ctl.signal, headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { stargazers_count?: number } | null) => {
        if (typeof d?.stargazers_count !== "number") return;
        setStars(d.stargazers_count);
        try {
          localStorage.setItem(STARS_KEY, JSON.stringify({ repo, n: d.stargazers_count, at: Date.now() }));
        } catch {
          /* private mode */
        }
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [repo]);
  return stars;
}

/** 1105 → "1 105", grouped with a narrow no-break space. */
const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");

/** The count rolls up from zero when it first shows, then follows the real number. */
function StarCount({ n }: { n: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(n);
      from.current = n;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min((t - start) / COUNT_MS, 1);
      const e = 1 - Math.pow(1 - k, 4); // fast, then settling on the last digits
      const v = Math.round(a + (n - a) * e);
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [n]);
  // the room of the final number is kept from the start, so the pill does not grow digit by digit
  return (
    <span className="nav-star-count" style={{ minWidth: `${group(n).length}ch` }}>
      {group(shown)}
    </span>
  );
}

/** GitHub in the nav: the logo, the repository, and its stars as they come in. */
function GitHubStars() {
  const stars = useStars(GITHUB_REPO);
  return (
    <a
      className="pill nav-star"
      href={`https://github.com/${GITHUB_REPO}`}
      target="_blank"
      rel="noreferrer"
      aria-label={stars === null ? `${GITHUB_REPO} on GitHub` : `${GITHUB_REPO} on GitHub, ${stars} stars`}
    >
      <GitHub className="star-gh" />
      <span className="nav-star-repo">{GITHUB_REPO}</span>
      <span className="nav-star-stars" data-on={stars !== null}>
        <StarBiogl className="nav-star-icon" />
        {stars !== null && <StarCount n={stars} />}
      </span>
    </a>
  );
}

/** An internal link that goes through the router. */
export function Link({ to, onClick, ...rest }: ComponentProps<"a"> & { to: string }) {
  return (
    <a
      {...rest}
      href={href(to)}
      onClick={(e) => {
        onClick?.(e);
        onLinkClick(e);
      }}
    />
  );
}

/* ───────────── Theme ───────────── */

type Theme = "dark" | "light";
const THEME_KEY = "biogl-theme";

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/** The theme lives on <html data-theme>; index.html sets it before the first paint. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    const sync = () => setTheme(readTheme());
    window.addEventListener("biogl:theme", sync);
    return () => window.removeEventListener("biogl:theme", sync);
  }, []);
  const toggle = () => {
    const next: Theme = readTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* private mode: the theme just does not persist */
    }
    window.dispatchEvent(new Event("biogl:theme"));
  };
  return [theme, toggle];
}

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, toggle] = useTheme();
  const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
      <ThemeIcon theme={theme} />
    </button>
  );
}

// The sun and the moon melt into each other: both sit under a goo filter (a blur, then the alpha
// pulled back to a hard edge), so while one shrinks and turns away and the other grows in, they flow
// together like one drop. A spring drives it, so a second click mid-way just turns it round; the
// filter is on only while it moves, so the icon at rest stays crisp.
const MORPH_STIFF = 240;
const MORPH_DAMP = 20; // under critical (31): it lands with a small pop
const GOO = 36; // the blur at mid-way, in the icon's 1024 units

function ThemeIcon({ theme }: { theme: Theme }) {
  const id = useId().replace(/:/g, "");
  const sun = useRef<SVGGElement>(null);
  const moon = useRef<SVGGElement>(null);
  const goo = useRef<SVGGElement>(null);
  const blur = useRef<SVGFEGaussianBlurElement>(null);
  const state = useRef({ k: theme === "dark" ? 0 : 1, v: 0, raf: 0, last: 0 });

  useEffect(() => {
    const st = state.current;
    const goal = theme === "dark" ? 0 : 1; // 0: the sun shows, 1: the moon
    const place = () => {
      const k = st.k;
      const c = Math.min(Math.max(k, 0), 1);
      const at = (g: SVGGElement | null, scale: number, turn: number, alpha: number) => {
        if (!g) return;
        g.setAttribute("transform", `translate(512 512) rotate(${turn.toFixed(2)}) scale(${scale.toFixed(4)}) translate(-512 -512)`);
        g.setAttribute("opacity", Math.min(Math.max(alpha, 0), 1).toFixed(3));
      };
      at(sun.current, Math.max(1 - 0.8 * k, 0.05), 120 * k, 1 - 1.4 * c);
      at(moon.current, Math.max(0.2 + 0.8 * k, 0.05), -90 * (1 - k), 1.4 * c - 0.4);
      const b = GOO * Math.sin(Math.PI * c);
      blur.current?.setAttribute("stdDeviation", b.toFixed(2));
      if (b > 0.5) goo.current?.setAttribute("filter", `url(#${id})`);
      else goo.current?.removeAttribute("filter");
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      st.k = goal;
      st.v = 0;
      place();
      return;
    }
    const frame = (t: number) => {
      const dt = st.last ? Math.min(t - st.last, 40) / 1000 : 1 / 60;
      st.last = t;
      for (let left = dt; left > 0; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240);
        st.v += (MORPH_STIFF * (goal - st.k) - MORPH_DAMP * st.v) * h;
        st.k += st.v * h;
      }
      if (Math.abs(goal - st.k) < 0.001 && Math.abs(st.v) < 0.01) {
        st.k = goal;
        st.v = 0;
        st.raf = 0;
        st.last = 0;
        place();
        return;
      }
      place();
      st.raf = requestAnimationFrame(frame);
    };
    place();
    if (st.k !== goal && !st.raf) st.raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(st.raf);
      st.raf = 0;
      st.last = 0;
    };
  }, [theme, id]);

  return (
    <svg viewBox="0 0 1024 1024" fill="currentColor" aria-hidden="true" focusable="false">
      <defs>
        <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur ref={blur} stdDeviation="0" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
        </filter>
      </defs>
      <g ref={goo}>
        <g ref={sun}>
          <path fillRule="evenodd" d={SUN_D} />
        </g>
        <g ref={moon}>
          <path fillRule="evenodd" d={MOON_D} />
        </g>
      </g>
    </svg>
  );
}

/* ───────────── Nav ───────────── */

export type NavPage = "home" | "components" | null;

const LINKS: { label: string; to: string; page: NavPage }[] = [
  { label: "Home", to: "/", page: "home" },
  { label: "Components", to: "/components", page: "components" },
];

function useScrolled(limit = 24): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > limit);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [limit]);
  return scrolled;
}

/** The floating nav: one row of bubbles in the middle,
 *  drawn in the logo's grammar: one bubble per section, staggered up and down like the 14's discs and welded
 *  where they touch (nav-shape.ts). */
export function Nav({ active }: { active: NavPage }) {
  const scrolled = useScrolled();
  const [menu, setMenu] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const shapeRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => (navRef.current && shapeRef.current ? startNavShape(navRef.current, shapeRef.current) : undefined), []);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  return (
    <div className="nav-wrap">
      <nav className="nav" ref={navRef} data-scrolled={scrolled} aria-label="Main">
        <canvas className="nav-shape" ref={shapeRef} aria-hidden="true" />
        <Link to="/" className="pill nav-brand" aria-label="biogl home">
          <Lockup />
        </Link>
        <div className="nav-links">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="pill nav-link" aria-current={active === l.page ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </div>
        <div className="nav-end">
          <GitHubStars />
          <ThemeToggle className="pill nav-icon" />
        </div>
        <button
          type="button"
          className="pill nav-burger"
          aria-label={menu ? "Close menu" : "Open menu"}
          aria-expanded={menu}
          data-open={menu}
          onClick={() => setMenu((m) => !m)}
        >
          <span />
          <span />
        </button>
      </nav>

      <div className="menu" data-open={menu} aria-hidden={!menu} inert={!menu}>
        <div className="menu-in">
          {LINKS.map((l, i) => (
            <Link
              key={l.to}
              to={l.to}
              className="menu-link"
              style={{ transitionDelay: menu ? `${60 + i * 60}ms` : "0ms" }}
              aria-current={active === l.page ? "page" : undefined}
              onClick={() => setMenu(false)}
            >
              {l.label}
            </Link>
          ))}
          <div className="menu-icons" style={{ transitionDelay: menu ? `${60 + LINKS.length * 60}ms` : "0ms" }}>
            <a className="pill nav-icon" href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="biogl on GitHub">
              <GitHub />
            </a>
            <ThemeToggle className="pill nav-icon" />
          </div>
        </div>
      </div>
    </div>
  );
}
