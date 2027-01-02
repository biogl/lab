// The built gallery with a large collection: it stays light, it fits a phone, and it keeps what the visitor set.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { build, preview, type PreviewServer } from "vite";
import { loadPlaywright } from "../cli/lib/browser.ts";
import { viteConfig } from "../vite/config.ts";

const COUNT = 200; // nine pages of cards
const PORT = 5297;
const pw = await loadPlaywright();
const browser = await pw?.chromium.launch().catch(() => pw.chromium.launch({ channel: "chrome" }).catch(() => null));
const options = { skip: browser ? false : "no Chromium or Chrome", timeout: 120_000 };

// A red square drawn at the right of an svg, turned around its corner: it shows at the bottom left.
const TURNED = `export const meta = { title: "Turned", gesture: "hover", tags: ["test"], author: "biogl", caption: "A turned square." };
export const params = { sideOfTheSquareInPixels: { value: "aVeryLongChoiceWithoutAnySpace", options: ["aVeryLongChoiceWithoutAnySpace", "b"] } };
export default function Turned() {
  return (
    <div style={{ width: "100%", height: "100%" }}>
      <style>{".turned{display:block}"}</style>
      <svg className="turned" width="200" height="200">
        <g transform="rotate(90)"><rect x="150" y="-50" width="50" height="50" fill="#f00" /></g>
      </svg>
    </div>
  );
}
`;

// A small button at the left of its scene: the hand of the demo must find it, and a click must reach it.
const PRESSED = `import { useState } from "react";
export const meta = { title: "Pressed", gesture: "press", tags: ["test"], author: "biogl", caption: "A button.", duration: 3000 };
export const scene = { width: 400, height: 300 };
export const demo = [["wait", 300], ["click", 0.2, 0.5], ["wait", 9000]];
export default function Pressed() {
  const [on, set] = useState(false);
  return (
    <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center" }}>
      <div style={{ width: 300, height: 200, background: "#00f" }}>
        <button type="button" aria-pressed={on} onClick={() => navigator.clipboard.writeText("demo").then(() => set(true))} style={{ width: 60, height: 200 }}>
          Press
        </button>
      </div>
    </div>
  );
}
`;

// A bar that takes three seconds to grow: the share picture shows it grown.
const GROWN = `import { useEffect, useRef } from "react";
export const meta = { title: "Grown", gesture: "hover", tags: ["test"], author: "biogl", caption: "A bar that grows." };
export const scene = { width: 400, height: 300 };
export default function Grown() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const start = performance.now();
    let frame = requestAnimationFrame(function grow() {
      const part = Math.min(1, (performance.now() - start) / 3000);
      bar.current!.style.width = 300 * part + "px";
      if (part < 1) frame = requestAnimationFrame(grow);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div style={{ width: "100%", height: "100%", display: "grid", alignItems: "center" }}>
      <div style={{ width: 300, height: 200, border: "1px solid #0f0" }}>
        <div ref={bar} style={{ width: 0, height: 200, background: "#00f" }} />
      </div>
    </div>
  );
}
`;

let out = "";
let server: PreviewServer;
const site = `http://localhost:${PORT}/ui/`;

before(async () => {
  if (!browser) return;
  const root = realpathSync(mkdtempSync(join(tmpdir(), "lab-gallery-")));
  out = join(root, "out");
  mkdirSync(join(root, "slider"));
  const source = readFileSync(join(import.meta.dirname, "witness/slider/helix-unzip.tsx"), "utf8");
  for (let i = 1; i <= COUNT; i++) {
    writeFileSync(join(root, "slider", `helix-${i}.tsx`), source.replace(/title: "[^"]*"/, `title: "Helix ${i}"`));
  }
  mkdirSync(join(root, "icon"));
  writeFileSync(join(root, "icon", "turned.tsx"), TURNED);
  mkdirSync(join(root, "button"));
  writeFileSync(join(root, "button", "pressed.tsx"), PRESSED);
  writeFileSync(join(root, "button", "grown.tsx"), GROWN);
  const embedUrl = `${site}embed/`;
  await build(viteConfig("site", root, { base: "/ui/", embedUrl, embedVersion: "test", outDir: out }));
  await build(viteConfig("embed", root, { base: "/ui/embed/", embedUrl, outDir: join(out, "embed") }));
  const page = readFileSync(join(out, "embed/frame.html"));
  for (let i = 1; i <= COUNT; i++) {
    mkdirSync(join(out, "embed", `helix-${i}`));
    writeFileSync(join(out, "embed", `helix-${i}`, "index.html"), page);
  }
  for (const name of ["turned", "pressed", "grown"]) {
    mkdirSync(join(out, "embed", name));
    writeFileSync(join(out, "embed", name, "index.html"), page);
  }
  // The frame has an opaque origin: its scripts load only if the server allows any origin, as Pages does.
  server = await preview({
    root,
    base: "/ui/",
    logLevel: "silent",
    build: { outDir: out },
    preview: { port: PORT, strictPort: true, cors: true },
  });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function open(path: string, width: number) {
  const page = await browser!.newPage({ viewport: { width, height: 800 } });
  await page.route("https://**", (route) => route.abort());
  await page.goto(site + path, { waitUntil: "load" });
  // the page listens to the keyboard once its effects have run, a frame after it shows
  await page.locator("main").waitFor();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 50))));
  return page;
}

test("a frame's script says nothing of the other components", options, () => {
  const assets = join(out, "embed/assets");
  const frame = readdirSync(assets).find((f) => /^frame-.*\.js$/.test(f))!;
  assert.doesNotMatch(readFileSync(join(assets, frame), "utf8"), /Helix \d/);
});

test("a page of cards starts only the frames near the window", options, async () => {
  const page = await open("components", 1280);
  await page.waitForSelector(".card iframe");
  await page.waitForTimeout(300);
  const [cards, frames] = [await page.locator(".card").count(), await page.locator(".card iframe").count()];
  assert.ok(frames < cards, `${frames} frames for ${cards} cards`);
  await page.locator(".card").last().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector(".card:last-child iframe"));
  await page.close();
});

for (const width of [393, 320]) {
  test(`at ${width} px nothing sticks out of the window`, options, async () => {
    const page = await open("components?page=5", width);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.goto(`${site}components/turned`);
    await page.locator(".table").first().waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.goto(`${site}components/helix-1`);
    await page.getByRole("button", { name: "Share" }).click();
    const [box, post] = [await page.locator("dialog").boundingBox(), await page.getByRole("button", { name: "Post on X" }).boundingBox()];
    assert.ok(post!.x + post!.width <= box!.x + box!.width - 8, "the share popup holds its buttons");
    await page.close();
  });
}

test("the search keeps the chosen line in view", options, async () => {
  const page = await open("components", 1280);
  await page.keyboard.press("Control+k");
  await page.locator(".palette input:focus").waitFor();
  for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowDown");
  await page.locator('.palette-list li:nth-child(41)[aria-selected="true"]').waitFor();
  const seen = await page.evaluate(() => {
    const [line, list] = ['.palette-list [aria-selected="true"]', ".palette-list"].map((s) =>
      document.querySelector(s)!.getBoundingClientRect(),
    );
    return line.top >= list.top - 1 && line.bottom <= list.bottom + 1;
  });
  assert.ok(seen);
  await page.close();
});

test("the settings survive a look at the code", options, async () => {
  const page = await open("components/helix-1", 1280);
  await page.locator(".row-range input").first().focus();
  await page.keyboard.press("End");
  const set = await page.locator(".row-range output").first().textContent();
  await page.getByRole("tab", { name: "Code" }).click();
  await page.getByRole("tab", { name: "Preview" }).click();
  const src = new URL((await page.locator(".sheet-view iframe").getAttribute("src"))!);
  const name = await page.locator(".row-range input").first().getAttribute("aria-label");
  assert.equal(src.searchParams.get(`p.${name}`), set);
  await page.close();
});

test("a turned part of an svg keeps its place in the share picture", options, async () => {
  const page = await open("components/turned", 1280);
  await page.frameLocator(".sheet-view iframe").locator(".turned").waitFor();
  const red = await page.evaluate(async () => {
    const frame = document.querySelector<HTMLIFrameElement>(".sheet-view iframe")!;
    const blob = await new Promise<Blob>((done, fail) => {
      addEventListener("message", ({ data }) => {
        if (data?.type === "biogl:captured") done(data.blob);
        if (data?.type === "biogl:capture-failed") fail(new Error(data.message));
      });
      frame.contentWindow!.postMessage({ type: "biogl:capture", kind: "image", id: 1 }, "*");
    });
    const image = await createImageBitmap(blob);
    const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, image.width, image.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] < 20) count++;
    return count;
  });
  assert.ok(red > 1000, `${red} red pixels`);
  await page.close();
});

test("the share picture waits for the end of an entrance", options, async () => {
  const page = await open("components/grown", 1280);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const picture = page.locator(".share-media img");
  await picture.waitFor();
  const blue = await picture.evaluate(blueAcross);
  assert.ok(Math.abs(blue - 900) < 12, `${blue} blue pixels`);
  await page.close();
});

/** How many pixels are blue on a line across the component of a share picture. */
async function blueAcross(img: HTMLImageElement): Promise<number> {
  await img.decode();
  const ctx = new OffscreenCanvas(img.naturalWidth, img.naturalHeight).getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, Math.round(img.naturalHeight * 0.41), img.naturalWidth, 1);
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] < 20 && data[i + 2] > 240) count++;
  return count;
}

test("the share picture fills its card, and the demo plays in the video", options, async () => {
  const page = await open("components/pressed", 1280);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const picture = page.locator(".share-media img");
  await picture.waitFor();
  const blue = await picture.evaluate(blueAcross);
  // 240 px of blue beside the button, enlarged three times
  assert.ok(Math.abs(blue - 720) < 12, `${blue} blue pixels`);
  await page.getByRole("tab", { name: "Video" }).click();
  await page.locator(".share-media video").waitFor({ timeout: 60_000 });
  await page.frameLocator(".share-media iframe").locator('[aria-pressed="true"]').waitFor({ timeout: 1000 });
  await page.close();
});
