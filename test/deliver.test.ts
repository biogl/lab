// A component that uses files of its own folder is copied as one file that still works.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { integrationPrompt, linkAssets } from "../contract/index.ts";
import { deliver } from "../cli/lib/deliver.ts";
import { registryItem } from "../cli/lib/registry.ts";

const dir = mkdtempSync(join(tmpdir(), "biogl-deliver-"));
const file = join(dir, "photo", "index.tsx");
mkdirSync(join(dir, "photo"));
const picture = Buffer.from([137, 80, 78, 71, 0, 255]);
const shader = "void main() { /* ` ${x} \\ */ }";
writeFileSync(join(dir, "photo", "grid.png"), picture);
writeFileSync(join(dir, "photo", "points.json"), '{ "a": [1, 2] }\n');
writeFileSync(join(dir, "photo", "wave.glsl"), shader);
writeFileSync(
  file,
  `import { useState } from "react";
import grid from "./grid.png";
import points from './points.json'
import wave from "./wave.glsl";
import gone from "./gone.png";

export const meta = { title: "Photo", author: "ada" };
export default () => <img src={grid} alt={'import x from "./grid.png";'} />;
`,
);
const code = deliver({ name: "photo", category: "cell", file, rel: "cell/photo/index.tsx" });
const URL_OF_GRID = "https://biogl.github.io/ui/r/photo/grid.png";

test("the copied code holds its files, and nothing else changes", () => {
  const lines = code.split("\n");
  assert.equal(lines[0], "// https://biogl.github.io/ui/components/photo/");
  assert.equal(lines[1], `import { useState } from "react";`);
  assert.equal(lines[2], `const grid = "data:image/png;base64,${picture.toString("base64")}"; // ${URL_OF_GRID}`);
  assert.equal(lines[3], `const points = { "a": [1, 2] };`);
  assert.equal(new Function(`${lines[4]} return wave;`)(), shader);
  assert.equal(lines[5], `import gone from "./gone.png";`);
  assert.match(code, /alt=\{'import x from "\.\/grid\.png";'\}/);
  assert.doesNotMatch(code, /ada/);
});

test("where the code is read, the address stands for the picture", () => {
  assert.match(linkAssets(code), new RegExp(`^const grid = "${URL_OF_GRID}";$`, "m"));
  assert.doesNotMatch(linkAssets(code), /data:image/);
});

test("the prompt tells an agent to download the picture, and only then", () => {
  const input = { name: "photo", title: "Photo", caption: "A photo." };
  const text = integrationPrompt({ ...input, code });
  assert.doesNotMatch(text, /data:image/);
  assert.match(text, /^4\. It uses a picture\. Download each one into public\/photo\//m);
  assert.ok(text.includes(`   - grid: ${URL_OF_GRID}`));
  assert.deepEqual(
    [...text.matchAll(/^(\d)\. /gm)].map((m) => m[1]),
    ["1", "2", "3", "4", "5", "6"],
  );
  const plain = integrationPrompt({ ...input, code: "export default () => null;\n" });
  assert.doesNotMatch(plain, /picture/);
  assert.deepEqual(
    [...plain.matchAll(/^(\d)\. /gm)].map((m) => m[1]),
    ["1", "2", "3", "4", "5"],
  );
});

test("shadcn gets a folder component as one file with its own name", () => {
  const base = { name: "photo", category: "cell", title: "", caption: "", gesture: "", type: "", tags: [], source: code, imports: [] };
  assert.equal(registryItem({ ...base, rel: "cell/photo/index.tsx" }).files[0].path, "cell/photo.tsx");
  assert.equal(registryItem({ ...base, rel: "cell/photo.tsx" }).files[0].path, "cell/photo.tsx");
});
