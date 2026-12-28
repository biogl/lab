// lab record: the poster of each component (its link preview, 1200 x 630) into out/posters.
// lab build takes the same posters for the site. The video and the loop are not built yet.
import { join } from "node:path";
import { fail, finish, say, type Args } from "../lib/output.ts";
import { findComponents } from "../lib/components.ts";
import { readComponent } from "../lib/read.ts";
import { takePosters, type PosterTarget } from "../lib/posters.ts";

export async function record(args: Args): Promise<void> {
  const root = process.cwd();
  const all = findComponents(root);
  const wanted = args.positional.map((p) =>
    p
      .split("/")
      .pop()!
      .replace(/\.tsx$/, ""),
  );
  const chosen = wanted.length ? all.filter((s) => wanted.includes(s.name)) : all;
  const missing = wanted.filter((w) => !all.some((s) => s.name === w));
  if (missing.length) fail(args, { code: "E_USAGE", detail: `No component named ${missing.join(", ")}.` });
  if (chosen.length === 0) {
    say(args, "ok   record: no components yet");
    finish(args, { ok: true, posters: [] });
  }
  const dir = join(root, "out", "posters");
  const targets = chosen.map((s) => {
    const { meta, scene } = readComponent(s.file, s.rel).exports as { meta?: { ground?: string }; scene?: PosterTarget["scene"] };
    return { name: s.name, ground: meta?.ground === "dark" ? ("dark" as const) : ("light" as const), scene };
  });
  const taken = await takePosters(root, targets, dir);
  if (taken === null) fail(args, { code: "E_USAGE", detail: "No Chromium or Chrome found: pnpm exec playwright install chromium." });
  for (const name of taken) say(args, `ok   ${join("out", "posters", `${name}.png`)}`);
  const failed = targets.map((t) => t.name).filter((n) => !taken.includes(n));
  for (const name of failed) say(args, `fail ${name}: no poster (the frame did not get ready)`);
  finish(args, { ok: failed.length === 0, dir, posters: taken, failed });
}
