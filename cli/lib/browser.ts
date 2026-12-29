// The browser checks of lab check --browser: each component runs alone in its frame, in Chromium on
// a desktop and in WebKit on a phone. Playwright and its browsers are needed only here.
import type { Browser, BrowserContextOptions, Page } from "playwright";
import { createServer } from "vite";
import { viteConfig } from "../../vite/config.ts";
import type { ComponentFile } from "./components.ts";
import type { Problem } from "./output.ts";
import type { ReadComponent } from "./read.ts";
import { changedShare, inkShare, readPng } from "./png.ts";
import { GROUNDS, type Ground } from "../../contract/index.ts";

export type BrowserTarget = { name: string; rel: string; ground: Ground; gesture: string; keys: string[]; demo?: unknown[][] };

/** What the browser checks need to know of a component that passed the static ones. */
export function browserTarget(file: ComponentFile, read: ReadComponent): BrowserTarget {
  const meta = read.exports.meta as { ground?: string; gesture: string; keys?: Record<string, string> };
  const demo = read.exports.demo as unknown[][] | undefined;
  const ground = meta.ground === "dark" ? "dark" : "light";
  return { name: file.name, rel: file.rel, ground, gesture: meta.gesture, keys: Object.keys(meta.keys ?? {}), demo };
}

export type BrowserResult = { errors: Problem[]; warnings: Problem[]; measures: Record<string, number> };

const ENGINES: { label: string; engine: "chromium" | "webkit"; context: BrowserContextOptions }[] = [
  { label: "desktop", engine: "chromium", context: { viewport: { width: 1280, height: 800 } } },
  {
    label: "phone",
    engine: "webkit",
    context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  },
];

/** The thresholds, in share of the frame's pixels. */
const MIN_INK = 0.002; // below this the frame looks empty
const MAX_STILL_CHANGE = 0.005; // with reduced motion, what may still change in a second
const MIN_OTHER_GROUND = 0.8; // the component on its other ground keeps most of its ink
const MIN_FPS = 50;
const MIN_GESTURE = 0.00002; // the gesture changes at least this much of the frame: 20 pixels, one digit
const SPILL = 8; // px the content may exceed the frame by (an inline svg leaves a few under it)

/** The frames a component must fit, after being resized live: a card of the gallery, a square, a column, a banner. */
const SIZES = [
  { width: 336, height: 252 },
  { width: 360, height: 360 },
  { width: 320, height: 700 },
  { width: 1200, height: 360 },
];

/** Where a finger lands to scroll the page, in share of the frame: nine places. */
const FINGERS = [0.15, 0.5, 0.85].flatMap((y) => [0.15, 0.5, 0.85].map((x) => [x, y]));
/** Of these, how many the component may keep: the one part that is pulled up or down. */
const MAX_HELD = 1;

/** What the hand does when the component has no demo of its own. Same steps as contract/demo.ts. */
const HAND: Record<string, unknown[][]> = {
  drag: [["move", 0.2, 0.5], ["down"], ["move", 0.8, 0.5, 400], ["move", 0.5, 0.3, 300], ["up"]],
  press: [["move", 0.5, 0.5], ["down"], ["wait", 60], ["up"]],
  hover: [
    ["move", 0.2, 0.3],
    ["move", 0.8, 0.7, 400],
    ["move", 0.5, 0.5, 300],
  ],
  type: [
    ["click", 0.5, 0.5],
    ["type", "biogl"],
  ],
  scroll: [
    ["move", 0.5, 0.5],
    ["scroll", 400],
  ],
  idle: [
    ["move", 0.2, 0.3],
    ["move", 0.8, 0.7, 400],
  ],
};

export async function loadPlaywright(): Promise<typeof import("playwright") | null> {
  try {
    return await import("playwright");
  } catch {
    return null;
  }
}

export async function browserChecks(root: string, targets: BrowserTarget[]): Promise<Map<string, BrowserResult>> {
  const pw = (await loadPlaywright())!;
  const base = viteConfig("dev", root, { port: 5290 });
  const server = await createServer({ ...base, logLevel: "silent", server: { ...base.server, strictPort: false, hmr: false } });
  await server.listen();
  const origin = (server.resolvedUrls?.local[0] ?? "http://localhost:5290/").replace(/\/$/, "");
  const results = new Map<string, BrowserResult>(targets.map((t) => [t.name, { errors: [], warnings: [], measures: {} }]));
  const browsers: Browser[] = [];
  try {
    for (const { label, engine, context } of ENGINES) {
      // Chromium from Playwright, else the Chrome installed on the machine.
      const browser = await pw[engine]
        .launch()
        .catch((e) => (engine === "chromium" ? pw.chromium.launch({ channel: "chrome" }) : Promise.reject(e)));
      browsers.push(browser);
      for (const t of targets) {
        const r = results.get(t.name)!;
        const ctx = await browser.newContext({ ...context, reducedMotion: "no-preference" });
        try {
          await checkOne(ctx.newPage.bind(ctx), origin, t, label, r);
          if (engine === "chromium") await checkFinger(browser, origin, t, r);
        } catch (e) {
          r.errors.push({ code: "E_BROWSER_CRASH", file: t.rel, detail: `(${label}: ${(e as Error).message.split("\n")[0]})` });
        }
        await ctx.close();
      }
    }
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
    await server.close();
  }
  return results;
}

/**
 * A finger goes up from nine places of the component, inside a page taller than the screen: the page must follow.
 * In Chromium, the only engine Playwright gives a real finger to.
 */
async function checkFinger(browser: Browser, origin: string, t: BrowserTarget, r: BrowserResult) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const page = await ctx.newPage();
    const frame = `<iframe src="${origin}/frame.html?s=${t.name}&bg=${t.ground}" style="display:block;width:390px;height:392px;border:0">`;
    await page.route(`${origin}/finger`, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;height:3000px;padding-top:300px">${frame}`,
      }),
    );
    await page.goto(`${origin}/finger`, { waitUntil: "load" });
    await page.frameLocator("iframe").locator(".scene").waitFor({ timeout: 15000 });
    await page.waitForTimeout(1200);
    const hand = await ctx.newCDPSession(page);
    const held: string[] = [];
    for (const [fx, fy] of FINGERS) {
      await page.evaluate(() => scrollTo(0, 100));
      await page.waitForTimeout(100);
      const x = 390 * fx;
      const y = 200 + 392 * fy;
      await hand.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let i = 1; i <= 10; i++) {
        await hand.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 15 * i }] });
        await page.waitForTimeout(16);
      }
      await hand.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(150);
      if ((await page.evaluate(() => scrollY)) < 150) held.push(`${fx},${fy}`);
    }
    r.measures["phone.held"] = held.length;
    if (held.length > MAX_HELD)
      r.errors.push({ code: "E_BROWSER_MOBILE", file: t.rel, detail: `(it keeps the finger at ${held.join(" ")})` });
  } finally {
    await ctx.close();
  }
}

/** The start of the demo, up to its first press, then let go. */
function press(hand: unknown[][]): unknown[][] {
  const at = hand.findIndex((s) => s[0] === "down" || s[0] === "click");
  if (at < 0) return [["click", 0.5, 0.5]];
  return hand[at][0] === "click" ? hand.slice(0, at + 1) : [...hand.slice(0, at + 1), ["wait", 60], ["up"]];
}

/** In the page: null when at least one key is answered, else what went wrong. */
async function unheard({ keys, passed }: { keys: string[]; passed: boolean }): Promise<string | null> {
  const scene = document.querySelector(".scene")!;
  const wait = () => new Promise((done) => setTimeout(done, 120));
  await wait();
  if (!passed && !scene.contains(document.activeElement)) {
    // Only a press on something that takes the keys counts. Not a button: Safari never gives it the focus.
    return (window as any).__pressed ? "nothing in it has the focus" : null;
  }
  let heard = false;
  addEventListener("keydown", (e) => (heard ||= e.defaultPrevented));
  addEventListener("input", () => (heard = true), true);
  for (const name of keys) {
    const key = name === "Space" ? " " : name;
    if (passed) {
      postMessage({ type: "biogl:key", key }, "*");
      await wait();
    } else {
      const target = document.activeElement!;
      // the browser itself answers for its own controls
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return null;
      if (target.tagName === "BUTTON" && (key === " " || key === "Enter")) return null;
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    }
    if (heard) return null;
  }
  return `${keys.join(", ")} change nothing`;
}

async function checkOne(newPage: () => Promise<Page>, origin: string, t: BrowserTarget, label: string, r: BrowserResult) {
  const problem = (code: Problem["code"], detail: string) => ({ code, file: t.rel, detail: `(${label}: ${detail})` });
  const open = async (query: string, reduced = false) => {
    const page = await newPage();
    const logs: string[] = [];
    const outside: string[] = [];
    page.on("pageerror", (e) => logs.push(e.message.split("\n")[0]));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const text = m.text().split("\n")[0];
      // the frame's Content Security Policy blocks outside requests before they leave
      const blocked = /Content Security Policy/.exec(text) && /https?:\/\/[^\s'"]+/.exec(text);
      (blocked ? outside : logs).push(blocked ? blocked[0] : text);
    });
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
      outside.push(url);
      return route.abort();
    });
    await page.addInitScript(() => {
      (window as any).__biogl = [];
      addEventListener("message", (e) => (window as any).__biogl.push(e.data));
    });
    if (reduced) await page.emulateMedia({ reducedMotion: "reduce" });
    const broken = new Promise<never>((_, reject) => page.once("pageerror", (e) => setTimeout(() => reject(e), 2000)));
    broken.catch(() => {}); // an error once ready is the console check's
    await page.goto(`${origin}/frame.html?s=${t.name}${query}`, { waitUntil: "load" });
    // Ready, or an error that keeps it from ever being: 2 s after one, there is no point in waiting more.
    const ready = page.waitForFunction(() => (window as any).__biogl.some((m: any) => m?.type === "biogl:ready"), null, {
      timeout: 15000,
    });
    await Promise.race([ready, broken]);
    await page.waitForTimeout(1200);
    return { page, logs, outside };
  };
  const hand = t.demo?.length ? t.demo : (HAND[t.gesture] ?? HAND.idle);
  const shot = async (page: Page) => readPng(await page.locator(".scene").screenshot());

  // 1. Its own ground: no error, nothing fetched from outside, something drawn.
  const own = await open(`&bg=${t.ground}`);
  const ink = inkShare(await shot(own.page), GROUNDS[t.ground].bg);
  r.measures[`${label}.ink`] = round(ink);
  if (ink < MIN_INK) r.errors.push(problem("E_BROWSER_EMPTY", `${pct(ink)} of the frame is drawn`));

  // Where the hand plays, the component has the size it is drawn for, as in the share popup.
  const share = await open(`&bg=${t.ground}&share=1`);
  if (label === "desktop") {
    // Counted while the hand works on it: a component is slow when it is used, not when it waits.
    let counting = true;
    const counted = share.page
      .evaluate(
        () =>
          new Promise<number>((done) => {
            let n = 0;
            const start = performance.now();
            const tick = () => (performance.now() - start < 2000 ? (n++, requestAnimationFrame(tick)) : done(n / 2));
            requestAnimationFrame(tick);
          }),
      )
      .finally(() => (counting = false));
    while (counting) await play(share.page, hand);
    const fps = await counted;
    r.measures.fps = Math.round(fps);
    if (fps < MIN_FPS) r.warnings.push(problem("W_BROWSER_FPS", `${Math.round(fps)} fps`));
  } else {
    const misfit = await fits(own.page);
    if (misfit) r.errors.push(problem("E_BROWSER_SIZE", misfit));
  }

  // The keys: after a press on the component, and with no press at all, when the page passes the first one on.
  if (t.keys.length) {
    for (const way of ["after a press", "from the page"] as const) {
      const p = await open(`&bg=${t.ground}&share=1`);
      if (way === "after a press") {
        await p.page.evaluate(() =>
          addEventListener(
            "pointerdown",
            (e) => ((window as any).__pressed = (e.target as Element).closest("[tabindex], input, select, textarea")),
            true,
          ),
        );
        await play(p.page, press(hand));
      }
      const deaf = await p.page.evaluate(unheard, { keys: t.keys, passed: way === "from the page" });
      if (deaf) r.errors.push(problem("E_BROWSER_KEYS", `${way}, ${deaf}`));
      await p.page.close();
    }
  }

  // 2. The share card: the image everywhere, the video (the demo played) on the desktop.
  for (const kind of label === "desktop" ? ["image", "video"] : ["image"]) {
    const made = await share.page.evaluate(
      ([kind, drawn]) =>
        new Promise<string>((done) => {
          const log = (window as any).__biogl as any[];
          const from = log.length;
          // at the pace the demo is written, with a third of the pictures: the share popup's own video shows nothing more
          postMessage({ type: "biogl:capture", id: kind, kind, pace: 1, fps: 10 }, "*");
          const wait = setInterval(() => {
            const m = log.slice(from).find((m) => m?.type === "biogl:captured" || m?.type === "biogl:capture-failed");
            if (m) {
              clearInterval(wait);
              if (m.type !== "biogl:captured") return done(`failed: ${m.message}`);
              if (kind === "video") return done(m.blob.size ? "ok" : "is empty");
              createImageBitmap(m.blob).then((card) => {
                // the stage of the card, above the line with the name: one flat color means nothing is on it
                const c = new OffscreenCanvas(card.width / 4, (card.height * 0.8) / 4);
                const g = c.getContext("2d")!;
                g.drawImage(card, 0, 0, card.width, card.height * 0.8, 0, 0, c.width, c.height);
                const { data } = g.getImageData(0, 0, c.width, c.height);
                let ink = 0;
                for (let o = 0; o < data.length; o += 4) if ([0, 1, 2].some((k) => Math.abs(data[o + k] - data[k]) > 8)) ink++;
                done(ink || !drawn ? "ok" : "shows nothing of the component");
              });
            }
          }, 50);
          // a video takes ten seconds on a laptop, and up to twenty times that on a small machine in CI
          setTimeout(() => {
            clearInterval(wait);
            const { percent = 0 } = log.slice(from).findLast((m) => m?.type === "biogl:capture-progress") ?? {};
            done(`timed out at ${percent} %`);
          }, 240000);
        }),
      [kind, ink >= MIN_INK] as const,
    );
    if (!made.startsWith("ok")) r.errors.push(problem("E_BROWSER_CAPTURE", `${kind} ${made}`));
  }
  own.logs.push(...share.logs);
  own.outside.push(...share.outside);
  await share.page.close();

  // 3. Resized live, it fits its new frame and still draws. The last size is put back by closing the page.
  if (label === "desktop") {
    for (const size of SIZES) {
      const at = `${size.width} × ${size.height}`;
      await own.page.setViewportSize(size);
      const misfit = await fits(own.page);
      if (misfit) r.errors.push(problem("E_BROWSER_SIZE", `at ${at}, ${misfit}`));
      else if (ink >= MIN_INK && inkShare(await shot(own.page), GROUNDS[t.ground].bg) < MIN_INK)
        r.errors.push(problem("E_BROWSER_SIZE", `at ${at}, nothing is drawn`));
    }
  }
  if (own.logs.length) r.errors.push(problem("E_BROWSER_CONSOLE", [...new Set(own.logs)].slice(0, 3).join(" | ")));
  if (own.outside.length) r.errors.push(problem("E_BROWSER_NETWORK", [...new Set(own.outside)].slice(0, 3).join(", ")));
  await own.page.close();

  // 4. The other ground: the component stays visible.
  const otherGround: Ground = t.ground === "light" ? "dark" : "light";
  const other = await open(`&bg=${otherGround}`);
  const otherInk = inkShare(await shot(other.page), GROUNDS[otherGround].bg);
  r.measures[`${label}.ink.${otherGround}`] = round(otherInk);
  if (ink >= MIN_INK && otherInk < ink * MIN_OTHER_GROUND)
    r.warnings.push(problem("W_BROWSER_GROUND", `on ${otherGround}, ${pct(otherInk)} drawn against ${pct(ink)}`));
  await other.page.close();

  // 5. Reduced motion: nothing moves on its own, and the gesture still answers.
  const still = await open(`&bg=${t.ground}&rm=1&share=1`, true);
  const a = await shot(still.page);
  await still.page.waitForTimeout(1000);
  const b = await shot(still.page);
  const moved = changedShare(a, b);
  r.measures[`${label}.moved`] = round(moved);
  if (moved > MAX_STILL_CHANGE) r.errors.push(problem("E_BROWSER_MOTION", `${pct(moved)} of the frame changed in 1 s`));
  if (inkShare(a, GROUNDS[t.ground].bg) < MIN_INK) r.errors.push(problem("E_BROWSER_EMPTY", "empty with reduced motion"));
  if (label === "desktop" && t.gesture !== "idle" && moved <= MAX_STILL_CHANGE) {
    // Looked at twice, before the hand lets go and after: some answers last only while it holds.
    const release = hand.findLastIndex((s) => s[0] === "up");
    const held = release < 0 ? hand : hand.slice(0, release);
    await play(still.page, held);
    const during = changedShare(b, await shot(still.page));
    await play(still.page, hand.slice(held.length));
    const answer = Math.max(during, changedShare(b, await shot(still.page)));
    r.measures.gesture = round(answer);
    if (answer < MIN_GESTURE) r.warnings.push(problem("W_BROWSER_GESTURE", `${t.gesture} changed ${pct(answer)} of the frame`));
  }
  await still.page.close();
}

/** Plays demo steps with the real mouse and keyboard. Long moves and waits are cut short. */
async function play(page: Page, steps: unknown[][]) {
  const box = (await page.locator(".scene").boundingBox())!;
  const num = (v: unknown) => (typeof v === "number" ? v : 0);
  const x = (v: unknown) => box.x + num(v) * box.width;
  const y = (v: unknown) => box.y + num(v) * box.height;
  for (const [name, a, b, c] of steps) {
    if (name === "move") await page.mouse.move(x(a), y(b), { steps: Math.max(1, Math.min(30, Math.round(num(c) / 16))) });
    else if (name === "down") await page.mouse.down();
    else if (name === "up") await page.mouse.up();
    else if (name === "click") await page.mouse.click(x(a), y(b));
    else if (name === "key") await page.keyboard.press(String(a));
    else if (name === "type") await page.keyboard.type(String(a));
    else if (name === "scroll") await page.mouse.wheel(0, num(a));
    else if (name === "wait") await page.waitForTimeout(Math.min(100, num(a)));
  }
}

/** What does not fit the frame, or null. A component may take a moment to follow a resize. */
async function fits(page: Page): Promise<string | null> {
  const misfit = (spill: number) => {
    const scene = document.querySelector(".scene")!;
    const w = scene.scrollWidth - scene.clientWidth;
    const h = scene.scrollHeight - scene.clientHeight;
    if (w > spill || h > spill) return `it is ${Math.max(w, h)} px too ${w > h ? "wide" : "tall"}`;
    for (const c of scene.querySelectorAll("canvas")) {
      const box = c.getBoundingClientRect();
      if (getComputedStyle(c).objectFit !== "fill" || !box.width || !box.height) continue;
      const stretch = c.width / c.height / (box.width / box.height);
      if (stretch > 1.05 || stretch < 0.95) return `its canvas is stretched (${c.width} × ${c.height} drawn)`;
    }
    return null;
  };
  const deadline = Date.now() + 1500;
  for (;;) {
    const found = await page.evaluate(misfit, SPILL);
    if (!found || Date.now() > deadline) return found;
    await page.waitForTimeout(50);
  }
}

const round = (n: number) => Math.round(n * 100000) / 100000;
const pct = (n: number) => `${(n * 100).toFixed(1)} %`;
