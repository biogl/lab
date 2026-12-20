// Every check has a fixture that must fail with its own code, and the witness must pass.
// A check that never fails could be silent without anyone seeing it.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ERRORS, COMPONENT_EXT, COMPONENT_INDEX, type ErrorCode } from "../contract/index.ts";
import { readComponent } from "../cli/lib/read.ts";
import { validate } from "../cli/lib/validate.ts";

const here = import.meta.dirname;
const fixtures = join(here, "fixtures");
const components = (dir: string) => readdirSync(dir).filter((f) => f.endsWith(COMPONENT_EXT));

function run(file: string, name = "helix-unzip") {
  return validate({ name, category: "dna", file, rel: file }, readComponent(file, file));
}

function failsWith(file: string, code: string) {
  const report = run(file);
  assert.equal(report.ok, false, `${file} passed`);
  assert.ok(
    report.errors.some((e) => e.code === code),
    `expected ${code}, got ${report.errors.map((e) => e.code).join(", ") || "nothing"}`,
  );
}

// Codes that need a whole collection or the command line, each with the test file that asserts it.
// The test below reads each file, so a code listed here cannot lose its test unseen.
const TESTED_IN: Partial<Record<ErrorCode, string>> = {
  E_BROWSER_CONSOLE: "browser.test.ts",
  E_BROWSER_NETWORK: "browser.test.ts",
  E_BROWSER_EMPTY: "browser.test.ts",
  E_BROWSER_MOTION: "browser.test.ts",
  E_BROWSER_CRASH: "browser.test.ts",
  E_BROWSER_MOBILE: "browser.test.ts",
  E_BROWSER_SIZE: "browser.test.ts",
  E_BROWSER_CAPTURE: "browser.test.ts",
  W_BROWSER_FPS: "browser.test.ts",
  W_BROWSER_GESTURE: "browser.test.ts",
  W_BROWSER_GROUND: "browser.test.ts",
  E_NO_COMPONENT: "cli.test.ts",
  E_CATEGORY: "cli.test.ts",
  E_ROOT: "cli.test.ts",
  E_USAGE: "cli.test.ts",
  E_NAME_TAKEN: "pack.test.ts",
  E_PACK: "pack.test.ts",
  E_SCOPE: "scope.test.ts",
  E_PR_TITLE: "scope.test.ts",
  W_CAPTION_WORD: "rules.test.ts",
};

// Not tested by any automated test yet. Keep this list short and honest.
const UNTESTED: ErrorCode[] = [
  "E_BROWSER", // Playwright missing: the tests run where it is installed
];

const covered = new Set<string>([
  ...components(fixtures).map((f) => f.replace(COMPONENT_EXT, "")),
  ...readdirSync(join(fixtures, "folders")),
  "E_NAME",
]);

test("the witness passes", () => {
  const report = run(join(here, "witness/dna/helix-unzip.tsx"));
  assert.deepEqual(report.errors, []);
});

test("every error code has a failing fixture", () => {
  const missing = Object.keys(ERRORS).filter((c) => !covered.has(c) && !(c in TESTED_IN) && !UNTESTED.includes(c as ErrorCode));
  assert.deepEqual(missing, []);
});

test("each code tested elsewhere is asserted in the file named for it", () => {
  for (const [code, file] of Object.entries(TESTED_IN)) {
    assert.ok(readFileSync(join(here, file), "utf8").includes(`"${code}`), `${code} is not in ${file}`);
  }
});

for (const entry of components(fixtures)) {
  const name = entry.replace(COMPONENT_EXT, "");
  if (name.startsWith("ok-")) {
    test(`fixture ${name} passes`, () => assert.deepEqual(run(join(fixtures, entry)).errors, []));
  } else {
    test(`fixture ${name} fails with ${name}`, () => failsWith(join(fixtures, entry), name));
  }
}

for (const code of readdirSync(join(fixtures, "folders"))) {
  test(`folder fixture ${code} fails with ${code}`, () => failsWith(join(fixtures, "folders", code, COMPONENT_INDEX), code));
}

for (const entry of components(join(fixtures, "bypass"))) {
  test(`bypass ${entry} is forbidden`, () => failsWith(join(fixtures, "bypass", entry), "E_FORBIDDEN"));
}

test("a bad name fails", () => {
  const report = run(join(here, "witness/dna/helix-unzip.tsx"), "Helix_Unzip");
  assert.ok(report.errors.some((e) => e.code === "E_NAME"));
});

test("names inherited from Object are not types, facts or categories", () => {
  failsWith(join(fixtures, "proto", "type.tsx"), "E_TYPE");
  failsWith(join(fixtures, "proto", "caption.tsx"), "E_CAPTION_FACT");
});

test("a hidden file in a component folder is an asset like any other", () => {
  failsWith(join(fixtures, "hidden-asset", COMPONENT_INDEX), "E_ASSET");
});

test("the words of the template do not pass", () => {
  failsWith(join(fixtures, "template", "caption.tsx"), "E_CAPTION");
});
