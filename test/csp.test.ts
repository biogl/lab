// The frame's policy is the wall a component runs behind; the gallery's lets only its own scripts run.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { frameCsp, withGalleryCsp } from "../vite/plugin.ts";

const directives = (csp: string) => new Map(csp.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)] as const));

test("a built frame reaches no network, starts no worker and runs no inline or eval'd code", () => {
  const d = directives(frameCsp(false));
  assert.deepEqual(d.get("connect-src"), ["'none'"]);
  assert.deepEqual(d.get("worker-src"), ["'none'"]);
  assert.deepEqual(d.get("script-src"), ["'self'"]);
  assert.deepEqual(d.get("default-src"), ["'self'"]);
  for (const k of ["object-src", "base-uri", "form-action"]) assert.deepEqual(d.get(k), ["'none'"]);
});

test("the dev frame only opens what Vite needs, on this machine", () => {
  assert.deepEqual(directives(frameCsp(true)).get("connect-src"), ["'self'", "ws://localhost:*", "ws://127.0.0.1:*"]);
});

test("the frame page carries the placeholder the policy replaces", () => {
  assert.ok(readFileSync(join(import.meta.dirname, "..", "app", "frame.html"), "utf8").includes("__CSP__"));
});

test("the gallery allows its inline scripts by hash only, and frames only the embed origin", () => {
  const script = "document.documentElement.dataset.theme = 'light'";
  const html = withGalleryCsp(`<head>\n    <meta charset="utf-8" />\n<script>${script}</script></head>`, "https://embed.example.org/x/");
  const csp = /content="([^"]+)"/.exec(html)![1];
  const d = directives(csp);
  const hash = `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
  assert.deepEqual(d.get("script-src"), ["'self'", hash]);
  assert.deepEqual(d.get("frame-src"), ["https://embed.example.org"]);
  assert.deepEqual(d.get("connect-src"), ["'self'", "https://api.github.com"]);
});

test("a page the gallery's policy cannot be put in stops the build", () => {
  assert.throws(() => withGalleryCsp("<head><meta charset=utf-8></head>", ""), /CSP/);
});

test("the gallery's own page has the anchor the policy goes after", () => {
  assert.ok(readFileSync(join(import.meta.dirname, "..", "app", "index.html"), "utf8").includes('<meta charset="utf-8" />'));
});
