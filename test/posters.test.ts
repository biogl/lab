// How much a poster enlarges a component: the same for all, unless it would not fit.
import assert from "node:assert/strict";
import { test } from "node:test";
import { POSTER, posterScale } from "../cli/lib/posters.ts";

test("components are enlarged by the same amount, whatever the height of their scene", () => {
  for (const height of [300, 350, 404]) assert.equal(posterScale({ width: 458, height }), 1.55);
});

test("a component larger than its poster is made to fit", () => {
  const scale = posterScale({ width: 1472, height: 800 });
  assert.ok(1472 * scale <= POSTER.width && 800 * scale <= POSTER.height);
});
