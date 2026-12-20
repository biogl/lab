// The site keeps its spacing on a 4 px grid (0.25rem): padding, margins, gaps, positions, sizes and
// radii. Font sizes, line heights, transforms, fluid values (clamp, calc, min, max) and 1 or 2 px
// hairlines are left free. The rule has its own wrong sample, so it cannot pass in silence.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const SPACING =
  /^(padding|margin|gap|row-gap|column-gap|inset|top|left|right|bottom|width|height|min-width|min-height|max-width|max-height|border-radius|scroll-margin)(-[a-z-]+)?$/;

/** The declarations whose spacing is off the grid, as "line: property value". */
export function offGrid(css: string): string[] {
  const bad: string[] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  // Every declaration, whether it ends with ; or with the closing brace, one or several per line.
  // Not a media query: (max-width: 767px) is a breakpoint, not spacing.
  for (const m of text.matchAll(/(?<![(\w-])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
    const [, prop, value] = m;
    if (!SPACING.test(prop) || /clamp\(|calc\(|min\(|max\(|round\(/.test(value)) continue;
    for (const [, n, unit] of value.matchAll(/(?<![\w.-])-?(\d*\.?\d+)(rem|px)\b/g)) {
      const px = unit === "rem" ? Number(n) * 16 : Number(n);
      if (px > 2 && px % 4 !== 0) {
        const line = text.slice(0, m.index).split("\n").length;
        bad.push(`${line}: ${prop} ${value.trim()}`);
      }
    }
  }
  return bad;
}

// Known exceptions, each with its reason. A new off-grid value has to be added here on purpose.
const ALLOWED = new Map([
  // the hero buttons' hover: the background grows 9 px each side, as the neighbours move 9 px aside
  ["inset-inline -9px", "matches translateX(9px)"],
]);

test("the site's spacing is on the 4 px grid", () => {
  const css = readFileSync(join(import.meta.dirname, "../app/src/gallery/site.css"), "utf8");
  assert.deepEqual(
    offGrid(css).filter((d) => !ALLOWED.has(d.replace(/^\d+: /, ""))),
    [],
  );
});

test("the grid rule catches a value off the grid", () => {
  assert.equal(offGrid(".a {\n  padding: 0.375rem 1rem;\n}").length, 1);
  assert.equal(offGrid(".a {\n  gap: 1px;\n  font-size: 0.8125rem;\n  width: clamp(1rem, 2vw, 3rem);\n}").length, 0);
  assert.equal(offGrid(".a {\n  margin-top: -6px;\n}").length, 1, "a negative value");
  assert.equal(offGrid(".a { gap: 8px; padding: 10px }").length, 1, "several on one line, the last with no ;");
  assert.equal(offGrid("@media (max-width: 767px) {\n  .a { gap: 8px; }\n}").length, 0, "a breakpoint is not spacing");
  assert.equal(offGrid(".a { width: var(--space-6px); }").length, 0, "a name is not a value");
});
