// The Vite plugin that serves a collection of components.
// - It lists the components in a virtual module, read without running them.
// - A component can only import packages from the allow list, and they resolve from lab's
//   own folder, so the collection needs no dependency of its own.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { ASSET_EXTENSIONS, COMPONENT_EXT, COMPONENT_INDEX, isAllowedImport } from "../contract/index.ts";
import { readComponent } from "../cli/lib/read.ts";
import { findComponents } from "../cli/lib/components.ts";
import { deliver, importedAssets } from "../cli/lib/deliver.ts";

// Works from the source (lab/vite) and from the build (lab/dist/vite).
const here = dirname(fileURLToPath(import.meta.url));
export const LAB_ROOT = resolve(here, here.endsWith(`${sep}dist${sep}vite`) ? "../.." : "..");
export const APP_ROOT = join(LAB_ROOT, "app");

const VIRTUAL = "virtual:biogl/components";
const RESOLVED = "\0" + VIRTUAL;
// The code of one component, as people get it.
const CODE = "\0virtual:biogl/code/";
// Added by the JSX transform, not written by the author.
const IMPLICIT = ["react/jsx-runtime", "react/jsx-dev-runtime"];

export type PluginOptions = {
  collection: string; // absolute path of the collection (the ui repo)
  embedUrl: string; // where the frames live, "" in dev (same origin)
  embedVersion?: string; // the build of the frames, in their address
};

const BRAND_ZIP = "biogl-brand.zip";

export function biogl({ collection, embedUrl, embedVersion = "" }: PluginOptions): Plugin {
  const inCollection = (file?: string) => !!file && file.startsWith(collection + sep);
  const invalidate = (server: { moduleGraph: any }) => {
    const mod = server.moduleGraph.getModuleById(RESOLVED);
    if (mod) server.moduleGraph.invalidateModule(mod);
  };
  return {
    name: "biogl",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (source === VIRTUAL) return RESOLVED;
      if (source.startsWith(CODE.slice(1))) return `\0${source}`;
      if (!importer || !inCollection(importer) || source.startsWith("\0")) return null;
      // Added by Vite and the React plugin in dev (/@react-refresh, /@vite/client), not by the author.
      if (source.startsWith("/@")) return null;
      if (source.startsWith(".") || source.startsWith("/")) {
        // Only an asset of the component's own folder: dna/helix/index.tsx may import ./texture.webp.
        const [path, query] = source.split("?");
        const target = resolve(dirname(importer), path);
        // Hot reload makes a module import itself.
        if (target === importer.split("?")[0]) return null;
        const folder = dirname(importer) + sep;
        const ok =
          basename(importer) === COMPONENT_INDEX &&
          target.startsWith(folder) &&
          !query &&
          (ASSET_EXTENSIONS as readonly string[]).includes(extname(target));
        if (!ok) this.error(`${importer}: E_IMPORT Only assets of the component's own folder can be imported. (${source})`);
        return target;
      }
      if (!isAllowedImport(source) && !IMPLICIT.includes(source)) {
        this.error(`${importer}: E_IMPORT This import is not on the allow list. (${source})`);
      }
      return this.resolve(source, join(APP_ROOT, "index.html"), { ...options, skipSelf: true });
    },
    load(id) {
      if (id.startsWith(CODE)) {
        const component = findComponents(collection).find((s) => s.name === id.slice(CODE.length));
        if (!component) return null;
        this.addWatchFile(component.file);
        for (const f of importedAssets(readFileSync(component.file, "utf8"), component.file)) {
          this.addWatchFile(join(dirname(component.file), f));
        }
        return `export default ${JSON.stringify(deliver(component))};`;
      }
      if (inCollection(id) && extname(id) === ".glsl") return `export default ${JSON.stringify(readFileSync(id, "utf8"))};`;
      if (id !== RESOLVED) return null;
      const components = findComponents(collection).map((s) => {
        const read = readComponent(s.file, s.rel);
        this.addWatchFile(s.file);
        return { name: s.name, category: s.category, rel: s.rel, file: s.file, ...read.exports };
      });
      const loaders = components.map((s) => `  ${JSON.stringify(s.name)}: () => import(${JSON.stringify(s.file)}),`).join("\n");
      const sources = components
        .map((s) => `  ${JSON.stringify(s.name)}: () => import(${JSON.stringify(CODE.slice(1) + s.name)}),`)
        .join("\n");
      const data = components.map(({ file, ...rest }) => rest);
      return [
        `export const embedUrl = ${JSON.stringify(embedUrl)};`,
        `export const embedVersion = ${JSON.stringify(embedVersion)};`,
        `export const components = ${JSON.stringify(data)};`,
        `export const loaders = {\n${loaders}\n};`,
        `export const sources = {\n${sources}\n};`,
      ].join("\n");
    },
    // Each page gets its Content Security Policy. The frame may not reach the network in
    // production; dev needs the local websocket for hot reload.
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        const dev = !!ctx.server;
        if (!html.includes("__CSP__")) return dev ? html : withGalleryCsp(html, embedUrl);
        return html.replace("__CSP__", frameCsp(dev));
      },
    },
    configureServer(server) {
      // The brand pack, zipped on each request (lab build writes the file).
      server.middlewares.use(`/${BRAND_ZIP}`, async (_req, res) => {
        const { brandZip } = await import("./brand.ts");
        res.setHeader("Content-Type", "application/zip");
        res.end(brandZip());
      });
      // llms.txt, written fresh on each request (lab build writes the file).
      server.middlewares.use("/llms.txt", async (_req, res) => {
        const { llms } = await import("../cli/commands/build.ts");
        const components = findComponents(collection).map((c) => ({ ...c, ...readComponent(c.file, c.rel).exports }));
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(llms(components, server.config.base));
      });
      // A new or removed component changes the list.
      const listChanged = (file: string) => {
        if (!inCollection(file) || !file.endsWith(COMPONENT_EXT)) return;
        invalidate(server);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.add(collection);
      server.watcher.on("add", listChanged);
      server.watcher.on("unlink", listChanged);
      server.watcher.on("change", (file) => {
        if (inCollection(file)) invalidate(server);
      });
    },
  };
}

// The gallery's policy, built pages only (Vite's dev server injects inline scripts). It may load
// contributors' avatars (any https image), read GitHub's API for the star count, and frame the
// embed origin. The inline theme script is allowed by its hash.
export function withGalleryCsp(html: string, embedUrl: string): string {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`,
  );
  const frames = embedUrl ? new URL(embedUrl).origin : "'self'";
  const csp = [
    "default-src 'self'",
    ["script-src 'self'", ...inline].join(" "),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self' https://api.github.com",
    `frame-src ${frames}`,
    "worker-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  const anchor = '<meta charset="utf-8" />';
  // A page without the anchor would ship with no policy at all: stop the build instead.
  if (!html.includes(anchor)) throw new Error(`lab: no ${anchor} to put the gallery's CSP after`);
  return html.replace(anchor, `${anchor}\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
}

// The frame's policy. A component runs here: in a built frame it reaches no network and starts no worker.
export function frameCsp(dev: boolean): string {
  return [
    "default-src 'self'",
    "script-src 'self'" + (dev ? " 'unsafe-inline'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src " + (dev ? "'self' ws://localhost:* ws://127.0.0.1:*" : "'none'"),
    "worker-src " + (dev ? "'self' blob:" : "'none'"),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}
