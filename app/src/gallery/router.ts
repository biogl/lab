// A tiny router: the whole view lives in the URL, so every link reopens the same view.
import { useEffect, useState } from "react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export type Route =
  | { page: "home" }
  | { page: "components" }
  | { page: "component"; name: string }
  | { page: "brand" }
  | { page: "mcp" }
  | { page: "privacy" }
  | { page: "terms" }
  | { page: "missing" };

export function parse(pathname: string): Route {
  const path = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return { page: "home" };
  if (parts[0] === "components" && parts.length === 1) return { page: "components" };
  if (parts[0] === "components" && parts.length === 2) return { page: "component", name: parts[1] };
  if (parts.length === 1 && (parts[0] === "brand" || parts[0] === "mcp" || parts[0] === "privacy" || parts[0] === "terms"))
    return { page: parts[0] };
  return { page: "missing" };
}

export function href(path: string, query?: URLSearchParams): string {
  const q = query?.toString();
  return `${BASE}${path}${q ? `?${q}` : ""}`;
}

export function go(path: string, query?: URLSearchParams, replace = false): void {
  const url = href(path, query);
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function useLocation() {
  const [loc, setLoc] = useState(() => ({ path: location.pathname, search: location.search }));
  useEffect(() => {
    const update = () => setLoc({ path: location.pathname, search: location.search });
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  return { route: parse(loc.path), query: new URLSearchParams(loc.search) };
}

// Plain left clicks on internal links go through the router.
export function onLinkClick(event: React.MouseEvent<HTMLAnchorElement>): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const url = new URL(event.currentTarget.href);
  if (url.origin !== location.origin) return;
  event.preventDefault();
  const samePage = url.pathname === location.pathname;
  history.pushState(null, "", url.pathname + url.search + url.hash);
  window.dispatchEvent(new PopStateEvent("popstate"));
  if (!samePage) window.scrollTo(0, 0);
}
