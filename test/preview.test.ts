// The link preview of a page: the component's poster when it has one, else the common image.
import assert from "node:assert/strict";
import { test } from "node:test";
import { withPreview } from "../cli/commands/build.ts";

const shell = `<html><head><title>x</title><meta name="description" content="x" /></head><body></body></html>`;
const site = "https://example.org/ui/";

test("a page without a poster keeps the common image", () => {
  const html = withPreview(shell, { title: "Components - biogl", description: "d" }, site);
  assert.match(html, /og:image" content="https:\/\/example.org\/ui\/og.png"/);
  assert.match(html, /og:image:alt" content="biogl, components about living things"/);
});

test("a component with a poster points at it, and says what it shows", () => {
  const html = withPreview(
    shell,
    { title: "Helix - biogl", description: "d", image: "og/helix.png", alt: `Two "strands" & <rungs>` },
    site,
  );
  assert.match(html, /og:image" content="https:\/\/example.org\/ui\/og\/helix.png"/);
  assert.match(html, /og:image:alt" content="Two &quot;strands&quot; &amp; &lt;rungs>"/);
});

test("a page with an address names it as canonical", () => {
  const html = withPreview(shell, { title: "Terms - biogl", description: "d", url: `${site}terms` }, site);
  assert.match(html, /<link rel="canonical" href="https:\/\/example.org\/ui\/terms" \/>/);
});
