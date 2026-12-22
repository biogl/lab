// The code people get never carries the author: it stays in the repository file only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { publicSource } from "../contract/source.ts";
import { componentUrl } from "../contract/site.ts";

const object = `export const meta = {
  title: "X",
  author: {
    name: "Ada, Countess",
    url: "https://example.com/{ada}",
    avatar: "https://example.com/ada.png",
  },
  keys: { ArrowRight: "go" },
}
`;

test("drops an author object, braces and commas inside strings included", () => {
  assert.equal(
    publicSource(object, "x"),
    `// ${componentUrl("x")}\nexport const meta = {\n  title: "X",\n  keys: { ArrowRight: "go" },\n}\n`,
  );
});

test("drops an author handle", () => {
  assert.equal(
    publicSource(`export const meta = {\n  author: "ada",\n  title: "X",\n}`, "x"),
    `// ${componentUrl("x")}\nexport const meta = {\n  title: "X",\n}`,
  );
});

test("adds the link line, even without author", () => {
  const s = `export const meta = { title: "X" }\n`;
  assert.equal(publicSource(s, "x"), `// ${componentUrl("x")}\n${s}`);
});

test("the registry item installs the code people copy, with its packages but not React", async () => {
  const { registryItem, registryIndex } = await import("../cli/lib/registry.ts");
  const item = registryItem({
    name: "x",
    type: "slider",
    gesture: "idle",
    rel: "slider/x.tsx",
    title: "X",
    caption: "An x.",
    source: "// code",
    imports: ["react", "motion/react", "@react-three/fiber", "three", "motion"],
  });
  assert.deepEqual(item.dependencies, ["@react-three/fiber", "motion", "three"]);
  assert.equal(item.files[0].content, "// code");
  assert.equal("content" in registryIndex([item]).items[0].files[0], false);
});

test("leaves an author outside meta alone, and drops the last property cleanly", () => {
  const before = `const data = {\n  author: "Doe, Jane", year: 1953 }\nexport const meta = {\n  title: "X",\n  author: "a",\n} as const\n`;
  assert.equal(
    publicSource(before, "x"),
    `// ${componentUrl("x")}\nconst data = {\n  author: "Doe, Jane", year: 1953 }\nexport const meta = {\n  title: "X",\n} as const\n`,
  );
  const last = `export const meta = {\n  title: "X", // an author: here\n  author: "a"\n}\n`;
  assert.equal(publicSource(last, "x"), `// ${componentUrl("x")}\nexport const meta = {\n  title: "X", // an author: here\n}\n`);
});

test("drops a quoted author key", () => {
  for (const key of [`"author"`, `'author'`]) {
    assert.equal(
      publicSource(`export const meta = {\n  ${key}: { name: "a" },\n  title: "X",\n}\n`, "x"),
      `// ${componentUrl("x")}\nexport const meta = {\n  title: "X",\n}\n`,
    );
  }
});
