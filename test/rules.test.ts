// One rule, one broken condition: each case starts from a component that passes and changes a
// single thing, then expects exactly one error, with its code and its detail. A fixture that breaks
// three conditions at once would let any two of them be deleted unnoticed.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { FORBIDDEN_GLOBALS, FORBIDDEN_MEMBERS, TEMPLATE } from "../contract/index.ts";
import { readComponent } from "../cli/lib/read.ts";
import { validate } from "../cli/lib/validate.ts";

const dir = mkdtempSync(join(tmpdir(), "biogl-rules-"));
let n = 0;

const META: Record<string, string> = {
  title: `"Cell"`,
  gesture: `"idle"`,
  tags: `["dna"]`,
  caption: `"A cell that breathes."`,
  author: `"pieetie"`,
};

type Case = { meta?: Record<string, string | undefined>; head?: string; body?: string; tail?: string; noDefault?: boolean };

function source({ meta = {}, head = "", body = "", tail = "", noDefault = false }: Case): string {
  const fields = Object.entries({ ...META, ...meta })
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `  ${k}: ${v},`)
    .join("\n");
  const component = noDefault ? "" : `export default function Cell() {\n  ${body}\n  return <svg viewBox="0 0 100 100" />\n}\n`;
  return `${head}\nexport const meta = {\n${fields}\n}\n\n${component}${tail}\n`;
}

function check(c: Case) {
  const file = join(dir, `c${n++}.tsx`);
  writeFileSync(file, source(c));
  return validate({ name: "cell", type: "slider", file, rel: file }, readComponent(file, file));
}

const label = (e: { code: string; detail?: string }) => `${e.code}${e.detail ? ` ${e.detail}` : ""}`;
const problems = (c: Case): string[] => check(c).errors.map(label);

const only = (c: Case, expected: string) => assert.deepEqual(problems(c), [expected]);

test("the base case passes", () => assert.deepEqual(problems({}), []));

test("each required meta field is required on its own", () => {
  for (const k of Object.keys(META)) only({ meta: { [k]: undefined } }, `E_META_FIELD (meta.${k})`);
});

test("a default export is required", () => only({ noDefault: true }, "E_EXPORT_MISSING (default)"));

test("a title: capital first, 3 words, 24 characters", () => {
  only({ meta: { title: `"cell"` } }, "E_TITLE");
  only({ meta: { title: `"Cell That Breathes Slowly"` } }, "E_TITLE");
  only({ meta: { title: `"Mitochondrialcristaeriddle"` } }, "E_TITLE");
  assert.deepEqual(problems({ meta: { title: `"Cell That Breathes"` } }), []);
});

test("a caption: one sentence, 120 characters, no !, no middle dot, no emoji, not the template", () => {
  only({ meta: { caption: `"A cell breathes. It grows."` } }, "E_CAPTION");
  only({ meta: { caption: `"A cell that breathes!"` } }, "E_CAPTION");
  only({ meta: { caption: `"A cell · that breathes."` } }, "E_CAPTION");
  only({ meta: { caption: `"A cell that breathes 🫁."` } }, "E_CAPTION");
  only({ meta: { caption: JSON.stringify("A cell that breathes ".repeat(7)) } }, "E_CAPTION");
  only({ meta: { caption: JSON.stringify(TEMPLATE.caption) } }, "E_CAPTION (still the template's)");
  assert.deepEqual(problems({ meta: { caption: `"A cell, e.g. 10 of them, that breathes."` } }), []);
});

test("tags: 1 to 5, distinct, lowercase words", () => {
  only({ meta: { tags: `[]` } }, "E_TAGS");
  only({ meta: { tags: `["a", "b", "c", "d", "e", "f"]` } }, "E_TAGS");
  only({ meta: { tags: `["dna", "dna"]` } }, "E_TAGS");
  only({ meta: { tags: `["DNA"]` } }, "E_TAGS");
  assert.deepEqual(problems({ meta: { tags: `["a", "b", "c", "d", "e"]` } }), []);
});

test("an author: a GitHub handle or { name, url, avatar }, never the template's", () => {
  only({ meta: { author: `"-ada"` } }, "E_AUTHOR");
  only({ meta: { author: `{ name: "Ada" }` } }, "E_AUTHOR");
  only({ meta: { author: JSON.stringify(TEMPLATE.author) } }, "E_AUTHOR (still the template's)");
});

test("gesture, type, keys, duration and ground", () => {
  only({ meta: { gesture: `"wave"` } }, "E_GESTURE");
  only({ meta: { type: `"loader"` } }, "E_TYPE (meta.type)"); // its folder says it
  only({ meta: { gesture: `"drag"` } }, "E_KEYS");
  only({ meta: { duration: "100" } }, "E_DURATION");
  only({ meta: { ground: `"grey"` } }, "E_GROUND");
});

test("a demo step needs its own number of arguments", () => {
  only({ tail: `export const demo = [["move", 0.5]]` }, `E_DEMO (["move",0.5])`);
  only({ tail: `export const demo = [["down", 1]]` }, `E_DEMO (["down",1])`);
  only({ tail: `export const demo = [["fly"]]` }, `E_DEMO (["fly"])`);
  assert.deepEqual(problems({ tail: `export const demo = [["move", 0.5, 0.5, 400], ["down"], ["wait", 200]]` }), []);
});

test("a scene: a width and a height, in px", () => {
  only({ tail: `export const scene = { width: 458 }` }, "E_SCENE");
  only({ tail: `export const scene = { width: 458, height: "300" }` }, "E_SCENE");
  only({ tail: `export const scene = { width: 458, height: 20 }` }, "E_SCENE");
  assert.deepEqual(problems({ tail: `export const scene = { width: 458, height: 300 }` }), []);
});

test("an import that cannot be read is refused", () => {
  only({ body: `const m = "react"; import(m)` }, "E_IMPORT ((computed) m)");
});

// Written out here, not read from contract/forbidden.ts: a name dropped from the contract must
// fail this test, not quietly take its test with it.
const MUST_BE_FORBIDDEN = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "eval",
  "Function",
  "globalThis",
  "self",
  "top",
  "parent",
  "opener",
  "frames",
  "document.cookie",
  "document.domain",
  "document.defaultView",
  "window.parent",
  "window.top",
  "window.opener",
  "window.fetch",
  "window.localStorage",
  "window.sessionStorage",
  "window.eval",
  "window.Function",
  "navigator.sendBeacon",
];

test("every API a component may not touch is caught", () => {
  for (const api of MUST_BE_FORBIDDEN) only({ body: `const z = ${api}` }, `E_FORBIDDEN (${api})`);
});

test("the contract forbids nothing this test does not know of", () => {
  const listed = [...FORBIDDEN_GLOBALS, ...FORBIDDEN_MEMBERS.map(([o, p]) => `${o}.${p}`)].sort();
  assert.deepEqual(listed, [...MUST_BE_FORBIDDEN].sort());
});

test("a local name only hides the global inside its own scope", () => {
  only({ head: `function f() { const top = 0; return top }`, body: `top.location.href = "/x"` }, "E_FORBIDDEN (top)");
  only({ head: `const g = (self: number) => self`, body: `self.postMessage(1)` }, "E_FORBIDDEN (self)");
  only({ head: `try {} catch (parent) {}`, body: `parent.postMessage(1)` }, "E_FORBIDDEN (parent)");
  assert.deepEqual(problems({ body: `const frames = 60; const f = (top: number) => top + frames` }), []);
});

test("the Function constructor cannot be reached through .constructor", () => {
  only({ body: `(() => 0).constructor("return 1")()` }, "E_FORBIDDEN (.constructor)");
  only({ body: `const k = (() => 0)["constructor"]` }, "E_FORBIDDEN (.constructor)");
});

test("a hype word in the caption warns, and only warns", () => {
  const r = check({ meta: { caption: `"A stunning cell that breathes."` } });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings.map(label), ["W_CAPTION_WORD (stunning)"]);
  assert.deepEqual(check({}).warnings, []);
});

test("a component may import the assets of its own folder, and only those", () => {
  const folder = join(dir, "photo");
  mkdirSync(folder);
  writeFileSync(join(folder, "grid.png"), "");
  const file = join(folder, "index.tsx");
  const credits = `[{ file: "grid.png", source: "self", license: "CC0" }]`;
  const codes = (from: string) => {
    writeFileSync(file, source({ head: `import grid from "${from}"`, meta: { credits } }));
    return validate({ name: "photo", type: "slider", file, rel: file }, readComponent(file, file)).errors.map(label);
  };
  assert.deepEqual(codes("./grid.png"), []);
  for (const bad of ["../grid.png", "./other.png", "./photo/grid.png", "./index.tsx", "/grid.png"])
    assert.deepEqual(codes(bad), [`E_IMPORT (${bad})`]);
  only({ head: `import grid from "./grid.png"` }, "E_IMPORT (./grid.png)");
});
