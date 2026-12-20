// The frame runtime: runs one component alone, inside the gallery's sandboxed iframe.
// Opened directly (not in an iframe), it runs nothing and shows a page that links to the gallery.
import { createRoot } from "react-dom/client";
import { loaders, components } from "virtual:biogl/components";
import { forceReducedMotion, installSlowClock, installSteppableClock } from "./clock.ts";
import { Stage } from "./stage.tsx";
import { keepWebglPicture } from "./webgl.ts";
import { componentUrl } from "../../../contract/site.ts";
import "./frame.css";

const query = new URLSearchParams(location.search);
const name = query.get("s") ?? location.pathname.split("/").filter(Boolean).pop() ?? "";
const spec = components.find((s) => s.name === name);
const root = createRoot(document.getElementById("stage")!);

// Opened alone (not in the gallery's iframe), the frame shows the site's notice page instead of the
// component. In dev it runs anyway, so lab can open a component directly; there ?alone=1 shows the page.
const dev = import.meta.env.DEV;
if ((window.self === window.top && !dev) || (dev && query.get("alone") === "1")) {
  await import("../gallery/tokens.css");
  await import("../gallery/site.css");
  const { Notice } = await import("../gallery/pages.tsx");
  if (matchMedia("(prefers-color-scheme: light)").matches) document.documentElement.dataset.theme = "light";
  document.documentElement.classList.add("alone-page");
  document.title = "biogl";
  root.render(
    <Notice code="biogl" line="This demo runs inside the biogl gallery.">
      <a href={componentUrl(name)} className="missing-home">
        Open it on biogl
      </a>
    </Notice>,
  );
} else if (!spec || !loaders[name]) {
  root.render(<p className="alone">No component called {name}.</p>);
} else {
  if (query.get("rm") === "1") forceReducedMotion();
  if (dev) installSlowClock(Number(query.get("slow")));
  installSteppableClock();
  keepWebglPicture();
  const mod = await loaders[name]();
  root.render(<Stage spec={spec} View={mod.default} query={query} />);
}
