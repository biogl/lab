// lab check --browser: each bad component is broken in one way and must fail with that code alone,
// in real browsers; the ok ones and the witness must pass. lab pack runs the same checks before it copies anything.
// Skipped on a machine without Playwright's browsers; in CI it runs, or fails.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { webkit } from "playwright";
import { createServer } from "vite";
import { viteConfig } from "../vite/config.ts";

const here = import.meta.dirname;
const lab = join(here, "..", "cli", "index.ts");

const ready =
  spawnSync(process.execPath, ["-e", "import('playwright').then(p=>p.webkit.launch()).then(b=>b.close())"], { cwd: here }).status === 0;
const options = { skip: !ready && !process.env.CI && "Playwright browsers missing", timeout: 600_000 };

const EXPECTED: Record<string, string[]> = {
  "bad-canvas": ["E_BROWSER_SIZE"],
  "bad-deaf": ["W_BROWSER_GESTURE", "W_BROWSER_GROUND"], // ink on a dark ground: it disappears too
  "bad-empty": ["E_BROWSER_EMPTY"],
  "bad-keys": ["E_BROWSER_KEYS"],
  "bad-load": ["E_BROWSER_CRASH"],
  "bad-shadow": ["E_BROWSER_CAPTURE"],
  "bad-share": ["E_BROWSER_CAPTURE"],
  "bad-slow": ["W_BROWSER_FPS"],
  "bad-spin": ["E_BROWSER_CONSOLE", "E_BROWSER_MOTION", "E_BROWSER_NETWORK"],
  "bad-tall": ["E_BROWSER_SIZE"],
  "bad-touch": ["E_BROWSER_MOBILE"],
  "ok-card": [],
  "ok-form": [],
  "ok-webgl": [],
};

type Found = { code: string }[];

test("the browser checks catch what the static checks cannot", options, () => {
  const root = mkdtempSync(join(tmpdir(), "biogl-browser-"));
  mkdirSync(join(root, "slider"));
  copyFileSync(join(here, "witness", "slider", "helix-unzip.tsx"), join(root, "slider", "helix-unzip.tsx"));
  for (const dir of [join(here, "browser-fixtures"), join(here, "browser-fixtures", "ok")])
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".tsx"))) copyFileSync(join(dir, f), join(root, "slider", f));
  const r = spawnSync(process.execPath, [lab, "check", "--all", "--browser", "--json"], { cwd: root, encoding: "utf8" });
  const { components } = JSON.parse(r.stdout) as { components: { name: string; errors: Found; warnings: Found }[] };
  const found = Object.fromEntries(
    components
      .filter((c) => c.name !== "helix-unzip")
      // A busy machine can slow any component down: the frame rate only counts for the one built slow.
      .map((c) => {
        const codes = [...c.errors, ...c.warnings].map((p) => p.code);
        return [c.name, [...new Set(codes)].filter((k) => k !== "W_BROWSER_FPS" || c.name === "bad-slow").sort()];
      }),
  );
  assert.equal(r.status, 1);
  assert.deepEqual(found, EXPECTED);
  const witness = components.find((c) => c.name === "helix-unzip")!;
  assert.deepEqual(witness.errors, []);
  assert.ok(!witness.warnings.some((w) => w.code === "W_BROWSER_GESTURE"), "the witness answers its gesture");
});

test("lab pack refuses a component the browsers refuse", options, () => {
  const base = mkdtempSync(join(tmpdir(), "biogl-pack-browser-"));
  mkdirSync(join(base, "workshop", "slider"), { recursive: true });
  mkdirSync(join(base, "ui"));
  copyFileSync(join(here, "browser-fixtures", "bad-empty.tsx"), join(base, "workshop", "slider", "bad-empty.tsx"));
  const r = spawnSync(process.execPath, [lab, "pack", "slider/bad-empty", "--to", join(base, "ui"), "--json"], {
    cwd: join(base, "workshop"),
    encoding: "utf8",
  });
  assert.equal(r.status, 1);
  const [error] = JSON.parse(r.stdout).errors;
  assert.equal(error.code, "E_PACK");
  assert.match(error.detail, /E_BROWSER_EMPTY/);
  assert.ok(!existsSync(join(base, "ui", "slider")));
});

test("a still preview shows an entrance at its end, and a loop at its start", options, async () => {
  const server = await createServer(viteConfig("dev", join(here, "witness"), { port: 0 }));
  await server.listen();
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${server.resolvedUrls!.local[0]}frame.html?s=helix-unzip&still=1`);
    await page.waitForSelector(".scene *");
    const shown = await page.evaluate(async () => {
      const scene = document.querySelector(".scene")!;
      scene.insertAdjacentHTML(
        "beforeend",
        `<style>@keyframes t-in { from { opacity: 0.2 } } @keyframes t-loop { from { opacity: 0.5 } }</style>
        <i id="once" style="animation: t-in 1s"></i><i id="loop" style="animation: t-loop 1s infinite"></i>`,
      );
      await new Promise((r) => setTimeout(r, 300));
      return ["once", "loop"].map((id) => getComputedStyle(document.getElementById(id)!).opacity);
    });
    assert.deepEqual(shown, ["1", "0.5"]);
  } finally {
    await browser.close();
    await server.close();
  }
});

test("a share card takes a lone canvas as it is, with or without a style sheet", options, async () => {
  const server = await createServer(viteConfig("dev", join(here, "witness"), { port: 0 }));
  await server.listen();
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${server.resolvedUrls!.local[0]}frame.html?s=helix-unzip&share=1`);
    await page.waitForSelector(".scene *");
    const written = await page.evaluate(async () => {
      let count = 0;
      const write = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (...args) {
        count++;
        return write.apply(this, args);
      };
      const scene = document.querySelector(".scene")!;
      const capture = async (html: string) => {
        count = 0;
        scene.innerHTML = html;
        scene.querySelector("canvas")!.getContext("2d")!.fillRect(0, 0, 99, 99);
        await new Promise<void>((done) => {
          const hear = ({ data }: MessageEvent) => {
            if (!/^biogl:captur(ed|e-failed)$/.test(data?.type)) return;
            removeEventListener("message", hear);
            done();
          };
          addEventListener("message", hear);
          postMessage({ type: "biogl:capture", id: "image", kind: "image" }, "*");
        });
        return count > 0;
      };
      const canvas = `<canvas width="200" height="100"></canvas>`;
      return [
        await capture(`<div><style>.t{color:red}</style>${canvas}</div>`),
        // a box added by the style sheet is part of the picture: the canvas alone would lose it
        await capture(`<div class="t"><style>.t::before{content:"";display:block;height:9px;background:red}</style>${canvas}</div>`),
      ];
    });
    assert.deepEqual(written, [false, true]);
  } finally {
    await browser.close();
    await server.close();
  }
});

test("the first share image of a text shows it in WebKit", options, async () => {
  const server = await createServer(viteConfig("dev", join(here, "witness"), { port: 0 }));
  await server.listen();
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${server.resolvedUrls!.local[0]}frame.html?s=helix-unzip&share=1`);
    await page.waitForSelector(".scene *");
    const red = await page.evaluate(async () => {
      // without the letter spacing, WebKit has the font in time
      const text = `<p style="margin:0;font:40px Inter;letter-spacing:-0.01em;color:#f00">Text</p>`;
      document.querySelector(".scene")!.innerHTML = `<div style="width:200px;height:100px;background:#00f">${text}</div>`;
      const blob = await new Promise<Blob>((done) => {
        addEventListener("message", ({ data }) => data?.type === "biogl:captured" && done(data.blob));
        postMessage({ type: "biogl:capture", id: "image", kind: "image" }, "*");
      });
      const image = await createImageBitmap(blob);
      const g = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
      g.drawImage(image, 0, 0);
      const { data } = g.getImageData(0, 0, image.width, image.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] < 60 && data[i + 2] < 60) count++;
      return count;
    });
    assert.ok(red > 1000, `${red} red pixels`);
  } finally {
    await browser.close();
    await server.close();
  }
});

test("a preview brings its own Inter, upright and italic", options, async () => {
  const server = await createServer(viteConfig("dev", join(here, "witness"), { port: 0 }));
  await server.listen();
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${server.resolvedUrls!.local[0]}frame.html?s=helix-unzip`);
    const faces = await page.evaluate(async () => {
      const found = [...(await document.fonts.load("500 14px Inter")), ...(await document.fonts.load("italic 500 14px Inter"))];
      return found.map((f) => `${f.style} ${f.status}`);
    });
    assert.deepEqual(faces, ["normal loaded", "italic loaded"]);
  } finally {
    await browser.close();
    await server.close();
  }
});
