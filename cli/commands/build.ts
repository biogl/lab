// lab build: the gallery (out/site) and the frames (out/embed), as static files for Pages.
// Pages does not rewrite URLs, so every route gets its own index.html.
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { build as viteBuild } from "vite";
import { CONTRACT_VERSION, GALLERY_URL, GESTURES, SITE_PAGES, TYPES, fillCaption, linkAssets, type Param } from "../../contract/index.ts";
import { fail, finish, formatProblem, say, type Args } from "../lib/output.ts";
import { validate } from "../lib/validate.ts";
import { readComponent } from "../lib/read.ts";
import { findComponents } from "../lib/components.ts";
import { deliver, importedAssets } from "../lib/deliver.ts";
import { registryIndex, registryItem } from "../lib/registry.ts";
import { viteConfig } from "../../vite/config.ts";
import { BRAND_ZIP, brandZip } from "../../vite/brand.ts";
import { takePosters, type PosterTarget } from "../lib/posters.ts";

// The defaults until the collection has its domain. A frame only runs in a sandboxed iframe, so the frames
// can live on the gallery's site: copy out/embed into out/site/embed, or give another host with --embed-url.
const DEFAULT_SITE_BASE = "/ui/";
const DEFAULT_EMBED_URL = "https://biogl.github.io/ui/embed/";
const TAGLINE = "biogl is a free, open-source collection of React components.";

export async function build(args: Args): Promise<void> {
  const root = process.cwd();
  const out = join(root, "out");
  const siteBase = String(args.flags["site-base"] ?? DEFAULT_SITE_BASE);
  const embedUrl = String(args.flags["embed-url"] ?? DEFAULT_EMBED_URL);
  if (!URL.canParse(embedUrl) || !embedUrl.endsWith("/")) {
    fail(args, { code: "E_USAGE", detail: "--embed-url must be a full URL that ends with /." });
  }
  const embedBase = new URL(embedUrl).pathname;
  const siteUrl = String(args.flags["site-url"] ?? GALLERY_URL);
  if (!URL.canParse(siteUrl) || !siteUrl.endsWith("/")) {
    fail(args, { code: "E_USAGE", detail: "--site-url must be a full URL that ends with /." });
  }
  const site = join(out, "site");
  const embed = join(out, "embed");

  // Nothing is built from a component that fails the static checks.
  const found = findComponents(root).map((s) => ({ s, read: readComponent(s.file, s.rel) }));
  const failed = found.flatMap(({ s, read }) => validate(s, read).errors);
  if (failed.length > 0) {
    for (const p of failed) say(args, formatProblem(p));
    fail(args, { code: failed[0].code, file: failed[0].file, detail: "(run lab check --all)" }, 1);
  }

  const frames = await viteBuild(viteConfig("embed", root, { base: embedBase, embedUrl, outDir: embed }));
  const scripts = scriptsOf(frames);
  // The frame page names its hashed files, so its own hash changes with any of them.
  const framePage = readFileSync(join(embed, "frame.html"), "utf8");
  const embedVersion = createHash("sha256").update(framePage).digest("hex").slice(0, 8);
  await viteBuild(viteConfig("site", root, { base: siteBase, embedUrl, embedVersion, outDir: site }));

  const components: (Built & { file: string; imports: string[] })[] = found.map(({ s, read }) => ({
    ...s,
    ...read.exports,
    imports: read.imports.map((i) => i.source),
  }));
  const items = [];
  mkdirSync(join(site, "r"), { recursive: true });
  // Every page carries its own link preview (Open Graph, X card): the sites that unfurl a link
  // (Discord, X, Slack, iMessage) read the HTML and run no script.
  const shell = readFileSync(join(site, "index.html"), "utf8");
  // Each component's preview is its own poster (lab record); without a browser, the common image.
  const ground = (s: { meta?: any }) => (s.meta?.ground === "dark" ? ("dark" as const) : ("light" as const));
  const posters = await takePosters(
    root,
    components.map((s) => ({ name: s.name, ground: ground(s), scene: s.scene })),
    join(site, "og"),
    { built: { dir: embed, base: embedBase } },
  );
  if (posters === null && components.length)
    say(args, "warn posters: no Chromium or Chrome, the pages keep the common preview (pnpm exec playwright install chromium).");
  const page = (parts: string[], preview: Preview) => {
    const dir = join(site, ...parts);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), withPreview(shell, { ...preview, url: `${siteUrl}${parts.join("/")}/` }, siteUrl));
  };
  writeFileSync(join(site, "index.html"), withPreview(shell, { title: "biogl", description: TAGLINE, url: siteUrl }, siteUrl));

  for (const s of components) {
    const source = deliver(s);
    for (const asset of importedAssets(readFileSync(s.file, "utf8"), s.file)) {
      mkdirSync(join(site, "r", s.name), { recursive: true });
      copyFileSync(join(dirname(s.file), asset), join(site, "r", s.name, asset));
    }
    const poster = posters?.includes(s.name) ? { image: `og/${s.name}.png`, alt: caption(s) || (s.meta?.title ?? s.name) } : {};
    page(["components", s.name], { title: `${s.meta?.title ?? s.name} - biogl`, description: caption(s) || TAGLINE, ...poster });
    mkdirSync(join(embed, s.name), { recursive: true });
    // The page asks for the component's code at once, instead of after the frame's own script has run.
    const code = scripts.get(s.file);
    const preload = code ? `  <link rel="modulepreload" crossorigin href="${embedBase}${code}" />\n  </head>` : "</head>";
    writeFileSync(join(embed, s.name, "index.html"), framePage.replace("</head>", preload));
    writeFileSync(join(site, "components", `${s.name}.md`), markdown(s, linkAssets(source)));
    const item = registryItem({
      name: s.name,
      rel: s.rel,
      title: s.meta?.title ?? s.name,
      caption: caption(s),
      gesture: s.meta?.gesture ?? "idle",
      type: s.type,
      tags: s.meta?.tags ?? [],
      source,
      imports: s.imports,
      params: s.params,
      keys: s.meta?.keys,
    });
    writeFileSync(join(site, "r", `${s.name}.json`), `${JSON.stringify(item, null, 2)}\n`);
    items.push(item);
  }
  writeFileSync(join(site, "r", "registry.json"), `${JSON.stringify(registryIndex(items), null, 2)}\n`);
  // The pages that are not a component.
  for (const [name, title] of Object.entries(SITE_PAGES)) page([name], { title: `${title} - biogl`, description: TAGLINE });
  writeFileSync(join(site, "404.html"), shell);
  writeFileSync(join(site, BRAND_ZIP), brandZip());
  writeFileSync(join(site, "llms.txt"), llms(components, siteBase));
  // For search engines: every page may be indexed, and the sitemap lists them all, each with the
  // trailing slash Pages serves it under (it redirects /terms to /terms/). Crawlers read
  // robots.txt only at the root of a domain: it takes effect once the site has its own.
  const urls = [
    siteUrl,
    ...Object.keys(SITE_PAGES).map((n) => `${siteUrl}${n}/`),
    ...components.map((s) => `${siteUrl}components/${s.name}/`),
  ];
  writeFileSync(join(site, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n`);
  writeFileSync(join(site, "sitemap.xml"), sitemap(urls));
  writeFileSync(join(embed, "README.md"), "Built by biogl/ui. Not edited by hand.\n");
  writeFileSync(join(site, ".nojekyll"), "");
  writeFileSync(join(embed, ".nojekyll"), "");

  say(
    args,
    `Built ${components.length} component${components.length === 1 ? "" : "s"} into out/site and out/embed, with ${posters?.length ?? 0} poster${posters?.length === 1 ? "" : "s"}.`,
  );
  finish(args, { ok: true, site, embed, components: components.map((s) => s.name), posters: posters ?? [] });
}

/** Each component's file, and the script it was built into. */
function scriptsOf(built: Awaited<ReturnType<typeof viteBuild>>): Map<string, string> {
  const outputs = Array.isArray(built) ? built : "output" in built ? [built] : [];
  const chunks = outputs.flatMap((o) => o.output).filter((c) => c.type === "chunk");
  return new Map(chunks.flatMap((c) => (c.facadeModuleId ? [[c.facadeModuleId, c.fileName] as const] : [])));
}

/** image: a path under the site, og.png when left out. alt: what the image shows. */
type Preview = { title: string; description: string; url?: string; image?: string; alt?: string };

const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The page's title and its link preview, written into the built index.html. */
export function withPreview(html: string, p: Preview, siteUrl: string): string {
  const image = `${siteUrl}${p.image ?? "og.png"}`;
  const tags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="biogl" />`,
    `<meta property="og:title" content="${escape(p.title)}" />`,
    `<meta property="og:description" content="${escape(p.description)}" />`,
    ...(p.url ? [`<meta property="og:url" content="${escape(p.url)}" />`] : []),
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escape(p.alt ?? "biogl, components about living things")}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...(p.url ? [`<link rel="canonical" href="${escape(p.url)}" />`] : []),
    `<meta name="theme-color" content="#000000" />`,
  ];
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(p.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${escape(p.description)}" />`)
    .replace("</head>", `  ${tags.join("\n    ")}\n  </head>`);
}

function sitemap(urls: string[]): string {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...urls.map((u) => `  <url><loc>${escape(u)}</loc></url>`),
    `</urlset>`,
    "",
  ].join("\n");
}

type Built = {
  name: string;
  type: string;
  rel: string;
  file?: string;
  meta?: any;
  facts?: any;
  params?: Record<string, Param>;
  scene?: PosterTarget["scene"];
};

const caption = (s: Built): string => fillCaption(s.meta?.caption, s.facts);

// One page per component for agents: meta, then the full source.
function markdown(s: Built, source: string): string {
  return [
    `# ${s.meta?.title ?? s.name}`,
    "",
    caption(s),
    "",
    `- Gesture: ${s.meta?.gesture ?? "?"}`,
    `- Type: ${s.type}`,
    ...(s.meta?.tags?.length ? [`- Tags: ${s.meta.tags.join(", ")}`] : []),
    ...(s.meta?.ref ? [`- Inspired by: ${s.meta.ref}`] : []),
    `- File: ${s.rel}`,
    "",
    "```tsx",
    source.trimEnd(),
    "```",
    "",
  ].join("\n");
}

/** llms.txt: the index of the collection for agents. lab dev serves it too. */
export function llms(components: Built[], base: string): string {
  return [
    "# biogl",
    "",
    `> ${TAGLINE}`,
    "",
    `Contract version ${CONTRACT_VERSION}. One component is one React file: a meta export and a default component, plus optional facts, params, scene and demo.`,
    `Gestures: ${GESTURES.join(", ")}. Types: ${Object.keys(TYPES).join(", ")}.`,
    "",
    "## Components",
    "",
    ...components.map((s) => `- [${s.meta?.title ?? s.name}](${base}components/${s.name}.md): ${caption(s)}`),
    "",
  ].join("\n");
}
