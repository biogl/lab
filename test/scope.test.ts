// One pull request, one component: what passes and what does not.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkScope, componentOf } from "../cli/lib/scope.ts";

const codes = (r: ReturnType<typeof checkScope>) => (r.ok ? [] : r.errors.map((e) => e.code));

test("a file or a folder in a type folder is a component", () => {
  assert.equal(componentOf("slider/helix-unzip.tsx"), "slider/helix-unzip");
  assert.equal(componentOf("loader/mitosis/index.tsx"), "loader/mitosis");
  assert.equal(componentOf("loader/mitosis/texture.webp"), "loader/mitosis");
  assert.equal(componentOf("README.md"), undefined);
  assert.equal(componentOf("slider/notes.md"), undefined);
  assert.equal(componentOf("docs/helix.tsx"), undefined);
  assert.equal(componentOf("toString/x.tsx"), undefined);
});

test("one component with the right title passes", () => {
  const add = checkScope({ files: ["slider/helix-unzip.tsx"], title: "Add slider/helix-unzip", author: "ada" });
  assert.deepEqual(add, { ok: true, kind: "component", component: "slider/helix-unzip" });
  const fix = checkScope({
    files: ["loader/mitosis/index.tsx", "loader/mitosis/texture.webp"],
    title: "Fix loader/mitosis: spindle drawn too late",
    author: "ada",
  });
  assert.equal(fix.ok, true);
});

test("two components, or a file outside one, fail with E_SCOPE", () => {
  assert.deepEqual(codes(checkScope({ files: ["slider/a.tsx", "slider/b.tsx"], title: "Add slider/a", author: "ada" })), ["E_SCOPE"]);
  assert.deepEqual(codes(checkScope({ files: ["slider/a.tsx", "README.md"], title: "Add slider/a", author: "ada" })), ["E_SCOPE"]);
  assert.deepEqual(codes(checkScope({ files: [], title: "Add slider/a", author: "ada" })), ["E_SCOPE"]);
});

test("a title that does not name the component fails with E_PR_TITLE", () => {
  for (const title of ["Add slider/b", "add slider/a", "Fix slider/a", "Fix slider/a: ", "New helix"]) {
    assert.deepEqual(codes(checkScope({ files: ["slider/a.tsx"], title, author: "ada" })), ["E_PR_TITLE"], title);
  }
});

test("files outside the type folders are for members of the org (and the bot, for dependencies)", () => {
  const deps = { files: ["package.json", "pnpm-lock.yaml"], title: "Bump lab" };
  assert.deepEqual(checkScope({ ...deps, author: "dependabot[bot]" }), { ok: true, kind: "dependencies" });
  assert.deepEqual(checkScope({ ...deps, author: "ada", trusted: true }), { ok: true, kind: "repo" });
  assert.deepEqual(codes(checkScope({ ...deps, author: "ada" })), ["E_SCOPE", "E_SCOPE"]);
  const workflow = { files: [".github/workflows/pr.yml"], title: "x" };
  assert.deepEqual(checkScope({ ...workflow, author: "ada", trusted: true }), { ok: true, kind: "repo" });
  assert.deepEqual(codes(checkScope({ ...workflow, author: "ada" })), ["E_SCOPE"]);
  assert.deepEqual(checkScope({ ...workflow, author: "dependabot[bot]" }), { ok: true, kind: "dependencies" });
  assert.deepEqual(codes(checkScope({ files: ["README.md"], title: "x", author: "dependabot[bot]" })), ["E_SCOPE"]);
  const docs = { files: ["README.md", "LICENSE", "tsconfig.json"], title: "Explain the collection" };
  assert.deepEqual(checkScope({ ...docs, author: "ada", trusted: true }), { ok: true, kind: "repo" });
  assert.deepEqual(codes(checkScope({ ...docs, author: "ada" })), ["E_SCOPE", "E_SCOPE", "E_SCOPE"]);
  // A member's pull request does not mix a component with the rest either.
  assert.deepEqual(codes(checkScope({ files: ["slider/a.tsx", "README.md"], title: "Add slider/a", author: "ada", trusted: true })), [
    "E_SCOPE",
  ]);
  assert.deepEqual(codes(checkScope({ files: ["slider/notes.md"], title: "x", author: "ada", trusted: true })), ["E_SCOPE"]);
});

test("a member may change several components under a title about the repo", () => {
  const move = {
    files: [".github/workflows/pr.yml", "cell/a.tsx", "button/a.tsx", "slider/b.tsx"],
    title: "refactor: file components by type",
  };
  assert.deepEqual(checkScope({ ...move, author: "ada", trusted: true }), { ok: true, kind: "repo" });
  assert.equal(checkScope({ ...move, author: "ada" }).ok, false);
  assert.deepEqual(codes(checkScope({ files: ["slider/a.tsx", "slider/b.tsx"], title: "Add slider/a", author: "ada", trusted: true })), [
    "E_SCOPE",
  ]);
});
