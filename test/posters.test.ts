// How much a poster enlarges a component: enough to be seen small, never past its edges.
import assert from "node:assert/strict";
import { test } from "node:test";
import { POSTER, posterScale } from "../cli/lib/posters.ts";

test("a component fits in its poster, up to three times its size", () => {
  assert.equal(posterScale({ width: 160, height: 160 }), 3);
  for (const scene of [
    { width: 480, height: 320 },
    { width: 320, height: 400 },
    { width: 900, height: 200 },
  ]) {
    const scale = posterScale(scene);
    assert.ok(scale > 1 && scene.width * scale <= POSTER.width && scene.height * scale <= POSTER.height);
  }
});

test("a component larger than its poster is not shrunk", () => {
  assert.equal(posterScale({ width: 1472, height: 800 }), 1);
});
