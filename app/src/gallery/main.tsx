// The biogl site. Routes: / (home), /components (all), /components/:name (one),
// /mcp, /brand, /privacy, /terms, and the 404 for anything else; a crash shows the error screen (error.tsx).
import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Nav, type NavPage } from "./chrome.tsx";
import { findItem } from "./catalog.ts";
import { ComponentPage } from "./component-page.tsx";
import { Catch } from "./error.tsx";
import { Brand } from "./brand.tsx";
import { Footer } from "./footer.tsx";
import { Home } from "./home.tsx";
import { List } from "./list.tsx";
import { Mcp } from "./mcp.tsx";
import { Missing, Privacy, Terms } from "./pages.tsx";
import { Palette } from "./palette.tsx";
import { useLocation, type Route } from "./router.ts";
import { SITE_PAGES } from "../../../contract/site.ts";
import "./tokens.css";
import "./site.css";

const TITLES: Record<Route["page"], string> = {
  home: "biogl",
  component: "biogl",
  missing: "Page not found - biogl",
  ...(Object.fromEntries(Object.entries(SITE_PAGES).map(([page, title]) => [page, `${title} - biogl`])) as Record<
    keyof typeof SITE_PAGES,
    string
  >),
};

function App() {
  const { route } = useLocation();
  // dev only (?crash=1): throw, to see the error screen
  if (import.meta.env.DEV && new URLSearchParams(location.search).get("crash") === "1") throw new Error("biogl: test crash (?crash=1)");
  const item = route.page === "component" ? findItem(route.name) : undefined;
  const page = route.page === "component" && !item ? "missing" : route.page;

  useEffect(() => {
    document.title = item ? `${item.title} - biogl` : TITLES[page];
  }, [page, item]);

  if (item) {
    return (
      <>
        <SkipLink />
        <Nav active="components" />
        <ComponentPage key={item.name} item={item} />
        <Footer />
        <Palette />
      </>
    );
  }

  // the 404 stands alone, without the nav and the footer
  if (page === "missing") return <Missing />;

  const active: NavPage = page === "home" || page === "components" ? page : null;
  return (
    <>
      <SkipLink />
      <Nav active={active} />
      {page === "home" && <Home />}
      {page === "components" && <List />}
      {page === "brand" && <Brand />}
      {page === "mcp" && <Mcp />}
      {page === "privacy" && <Privacy />}
      {page === "terms" && <Terms />}
      <Footer />
      <Palette />
    </>
  );
}

// For the keyboard: the first stop of every page jumps over the nav to the page's <main id="content">.
function SkipLink() {
  return (
    <a className="skip" href="#content">
      Skip to content
    </a>
  );
}

// Chrome counts a clicked select as keyboard focus: remember how the page was last used, so a setting's ring shows only from the keyboard.
const input = (kind: string) => () => (document.documentElement.dataset.input = kind);
addEventListener("pointerdown", input("pointer"), true);
addEventListener("keydown", input("keyboard"), true);

createRoot(document.getElementById("root")!).render(
  <Catch>
    <App />
  </Catch>,
);
