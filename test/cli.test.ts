// The command line's own errors: wrong arguments, an unknown type, a stray file at the root,
// nothing to check. Each runs lab for real and reads its JSON.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const lab = join(import.meta.dirname, "..", "cli", "index.ts");

function run(cwd: string, ...a: string[]) {
  const r = spawnSync(process.execPath, [lab, ...a, "--json"], { cwd, encoding: "utf8" });
  const out = JSON.parse(r.stdout || "{}");
  const codes = [...(out.errors ?? []), ...(out.components ?? []).flatMap((c: { errors: unknown[] }) => c.errors)].map(
    (e: { code: string }) => e.code,
  );
  return { status: r.status, codes };
}

const empty = () => mkdtempSync(join(tmpdir(), "biogl-cli-"));

test("an unknown command is a usage error", () => {
  assert.deepEqual(run(empty(), "frobnicate"), { status: 2, codes: ["E_USAGE"] });
});

test("lab new refuses a type that does not exist", () => {
  assert.deepEqual(run(empty(), "new", "nowhere/thing").codes, ["E_TYPE"]);
  // A name every object inherits is not a type either.
  assert.deepEqual(run(empty(), "new", "constructor/thing").codes, ["E_TYPE"]);
});

test("lab root refuses a stray entry at the root of a collection", () => {
  const dir = empty();
  writeFileSync(join(dir, "notes.txt"), "x");
  const r = run(dir, "root");
  assert.equal(r.status, 1);
  assert.deepEqual(r.codes, ["E_ROOT"]);
});

test("lab pack on a component that is not there", () => {
  const dir = empty();
  const to = empty();
  mkdirSync(join(dir, "slider"));
  assert.deepEqual(run(dir, "pack", "slider/ghost", "--to", to).codes, ["E_NO_COMPONENT"]);
});
