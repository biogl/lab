// lab pack: a checked component moves from a workshop into the collection, never over another.
// The browser checks of pack are in browser.test.ts; here they are skipped.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const lab = join(import.meta.dirname, "..", "cli", "index.ts");
const fixture = (name: string) => join(import.meta.dirname, "fixtures", name);

function folders() {
  const base = mkdtempSync(join(tmpdir(), "biogl-pack-"));
  const workshop = join(base, "workshop");
  const ui = join(base, "ui");
  mkdirSync(join(workshop, "slider"), { recursive: true });
  mkdirSync(ui);
  return { workshop, ui };
}

const run = (cwd: string, ...a: string[]) => {
  const r = spawnSync(process.execPath, [lab, "pack", ...a, "--skip-browser", "--json"], { cwd, encoding: "utf8" });
  return { status: r.status, out: JSON.parse(r.stdout || "{}") };
};

test("a component that passes the check is copied, with nothing committed", () => {
  const { workshop, ui } = folders();
  copyFileSync(fixture("ok-author.tsx"), join(workshop, "slider", "spiral.tsx"));
  const r = run(workshop, "slider/spiral", "--to", ui);
  assert.equal(r.status, 0);
  assert.ok(existsSync(join(ui, "slider", "spiral.tsx")));
  assert.ok(r.out.steps.includes('git commit -m "Add slider/spiral"'));
});

test("a folder component moves with its assets", () => {
  const { workshop, ui } = folders();
  mkdirSync(join(workshop, "slider", "spiral"));
  const cell = readFileSync(fixture("ok-author.tsx"), "utf8").replace(
    "  author:",
    '  credits: [{ file: "texture.webp", source: "self", license: "CC0" }],\n  author:',
  );
  writeFileSync(join(workshop, "slider", "spiral", "index.tsx"), cell);
  writeFileSync(join(workshop, "slider", "spiral", "texture.webp"), "");
  assert.equal(run(workshop, "slider/spiral", "--to", ui).status, 0);
  assert.ok(existsSync(join(ui, "slider", "spiral", "texture.webp")));
});

test("a name the collection already uses is refused", () => {
  const { workshop, ui } = folders();
  copyFileSync(fixture("ok-author.tsx"), join(workshop, "slider", "spiral.tsx"));
  mkdirSync(join(ui, "card"));
  copyFileSync(fixture("ok-author.tsx"), join(ui, "card", "spiral.tsx"));
  const r = run(workshop, "slider/spiral", "--to", ui);
  assert.equal(r.status, 1);
  assert.deepEqual(
    r.out.errors.map((e: { code: string }) => e.code),
    ["E_NAME_TAKEN"],
  );
  assert.ok(!existsSync(join(ui, "slider", "spiral.tsx")));
});

test("a component that fails the check is not packed", () => {
  const { workshop, ui } = folders();
  copyFileSync(fixture("E_GROUND.tsx"), join(workshop, "slider", "spiral.tsx"));
  const r = run(workshop, "slider/spiral", "--to", ui);
  assert.equal(r.status, 1);
  assert.deepEqual(
    r.out.errors.map((e: { code: string }) => e.code),
    ["E_PACK"],
  );
  assert.ok(!existsSync(join(ui, "slider", "spiral.tsx")));
});
