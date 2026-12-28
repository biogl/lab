// The poster of a component: its frame at 1200 x 630, the size of a link preview (Open Graph, X card).
// Taken in Chromium, 2 s after the component is ready, so an animated one is caught mid-motion.
// The moment is not exact: two builds may give slightly different pictures.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer, preview } from "vite";
import { viteConfig } from "../../vite/config.ts";
import { loadPlaywright } from "./browser.ts";
import { GROUNDS, type Ground } from "../../contract/meta.ts";

export const POSTER = { width: 1200, height: 630 } as const;
const SETTLE_MS = 2000;
// Most of a poster is waiting: a few at a time, so a large collection still builds in minutes.
const PAGES = 4;

type Size = { width: number; height: number };
export type PosterTarget = { name: string; ground: Ground; scene?: Size };

/** A link preview is seen small, so it is enlarged. By the same amount for every component, so that they keep
 * their proportions side by side: 1.55 is what a full scene (404 px high) leaves room for. Only a larger one gets less. */
export const posterScale = (scene: Size): number => Math.min(1.55, POSTER.width / scene.width, POSTER.height / scene.height);

/** Where the frames come from: the dev server on the sources (lab record), or the built frames
 * (lab build, which runs in production mode, where the dev server does not render). */
export type PosterSource = { built?: { dir: string; base: string } };

/** Writes <dir>/<name>.png for each target. Returns the names it took, or null without a browser. */
export async function takePosters(root: string, targets: PosterTarget[], dir: string, from: PosterSource = {}): Promise<string[] | null> {
  if (targets.length === 0) return [];
  const pw = await loadPlaywright();
  if (!pw) return null;
  // Chromium from Playwright, else the Chrome installed on the machine.
  const browser = await pw.chromium.launch().catch(() => pw.chromium.launch({ channel: "chrome" }).catch(() => null));
  if (!browser) return null;
  let server: { close(): Promise<void>; resolvedUrls: { local: string[] } | null };
  let frame: string;
  if (from.built) {
    server = await preview({
      root,
      base: from.built.base,
      logLevel: "silent",
      build: { outDir: from.built.dir },
      // The sandboxed frame has an opaque origin: its scripts load only if the server allows any origin, as Pages does.
      preview: { port: 5291, strictPort: false, open: false, cors: true },
    });
    frame = `${from.built.base}frame.html`;
  } else {
    const base = viteConfig("dev", root, { port: 5291 });
    const dev = await createServer({ ...base, logLevel: "silent", server: { ...base.server, strictPort: false, hmr: false } });
    await dev.listen();
    server = dev;
    frame = "/frame.html";
  }
  const origin = new URL(server.resolvedUrls?.local[0] ?? "http://localhost:5291/").origin;
  mkdirSync(dir, { recursive: true });
  const taken: string[] = [];
  try {
    const left = [...targets];
    const work = async () => {
      for (let t = left.shift(); t; t = left.shift()) {
        const page = await browser.newPage({ viewport: POSTER, deviceScaleFactor: 1, reducedMotion: "no-preference" });
        try {
          // The built frame runs only in a sandboxed iframe (else it shows the notice page), so the
          // poster is taken the way the gallery shows it: in such an iframe, filling the page.
          // With share=1 it keeps the size it is drawn for, with finer canvases, and the picture is enlarged.
          const size = t.scene ?? POSTER;
          const scale = t.scene ? posterScale(t.scene) : 1;
          const src = `${origin}${frame}?s=${t.name}&bg=${t.ground}${t.scene ? "&share=1" : ""}`;
          await page.setContent(
            `<style>html,body{margin:0;overflow:hidden}body{display:grid;place-content:center;height:100vh;background:${GROUNDS[t.ground].bg}}iframe{display:block;border:0;width:${size.width}px;height:${size.height}px;transform:scale(${scale})}</style>` +
              `<script>window.__biogl=[];addEventListener("message",(e)=>window.__biogl.push(e.data));</script>` +
              `<iframe src="${src}" sandbox="allow-scripts"></iframe>`,
          );
          await page.waitForFunction(() => (window as any).__biogl.some((m: any) => m?.type === "biogl:ready"), null, { timeout: 15000 });
          await page.waitForTimeout(SETTLE_MS);
          writeFileSync(join(dir, `${t.name}.png`), await page.screenshot({ type: "png" }));
          taken.push(t.name);
        } catch {
          // no poster for this one: its page keeps the common image
        }
        await page.close();
      }
    };
    await Promise.all(Array.from({ length: PAGES }, work));
  } finally {
    await browser.close();
    await server.close();
  }
  return taken;
}
