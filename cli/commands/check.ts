// lab check: the static checks of the contract, on the changed components by default.
import { execFileSync } from "node:child_process";
import { relative, resolve } from "node:path";
import { fail, finish, formatProblem, say, type Args } from "../lib/output.ts";
import { readComponent } from "../lib/read.ts";
import { findComponents, type ComponentFile } from "../lib/components.ts";
import { validate, type ComponentReport } from "../lib/validate.ts";
import { browserChecks, browserTarget, loadPlaywright } from "../lib/browser.ts";
import { componentOf } from "../lib/scope.ts";

export async function check(args: Args): Promise<void> {
  const root = process.cwd();
  const all = findComponents(root);
  let chosen: ComponentFile[];

  // An empty collection has nothing to break: --all, or no name, passes.
  if (all.length === 0 && args.positional.length === 0) {
    say(args, "ok   check: no components yet");
    finish(args, { ok: true, components: [] });
  }

  if (args.flags.all) chosen = all;
  else if (args.positional.length > 0) {
    chosen = all.filter((s) => args.positional.includes(s.name) || args.positional.includes(s.rel));
  } else {
    // A changed file counts for its component, whether it is the code or an asset of its folder.
    const changed = changedFiles(root);
    if (changed === null) chosen = all;
    else {
      const touched = new Set(changed.map(componentOf));
      chosen = all.filter((s) => touched.has(componentOf(s.rel)));
      if (chosen.length === 0) {
        say(args, "ok   check: no component changed. Add --all to check every one.");
        finish(args, { ok: true, components: [] });
      }
    }
  }
  if (chosen.length === 0) fail(args, { code: "E_NO_COMPONENT" }, 1);

  const reads = chosen.map((s) => readComponent(s.file, s.rel));
  const reports: ComponentReport[] = chosen.map((s, i) => validate(s, reads[i]));

  // A name must be unique in the whole collection.
  const seen = new Map<string, string>();
  for (const s of all) {
    const other = seen.get(s.name);
    const report = reports.find((r) => r.name === s.name);
    if (other && report) {
      report.errors.push({ code: "E_NAME_TAKEN", file: s.rel, detail: `(${other})` });
      report.ok = false;
    }
    seen.set(s.name, s.rel);
  }

  // --browser: each component that passes runs in Chromium (desktop) and WebKit (phone).
  const browser = Boolean(args.flags.browser);
  if (browser) {
    if (!(await loadPlaywright())) fail(args, { code: "E_BROWSER" });
    const targets = reports.flatMap((r, i) => (r.ok ? [browserTarget(chosen[i], reads[i])] : []));
    const results = await browserChecks(root, targets).catch((e: Error) =>
      fail(args, { code: "E_BROWSER", detail: `(${e.message.split("\n")[0]})` }),
    );
    for (const r of reports) {
      const b = results.get(r.name);
      if (!b) continue;
      r.errors.push(...b.errors);
      r.warnings.push(...b.warnings);
      r.measures = b.measures;
      r.skipped = [];
      r.ok = r.errors.length === 0;
    }
  }

  for (const r of reports) {
    for (const e of r.errors) say(args, formatProblem(e));
    for (const w of r.warnings) say(args, formatProblem(w));
    say(args, `${r.ok ? "ok  " : "FAIL"} ${relative(root, r.file)}`);
  }
  const ok = reports.every((r) => r.ok);
  // JSON paths are absolute; text keeps short relative paths.
  for (const r of reports) {
    for (const p of [...r.errors, ...r.warnings]) if (p.file) p.path = resolve(root, p.file);
  }
  say(args, `\n${reports.filter((r) => r.ok).length}/${reports.length} ok.${browser ? "" : " Add --browser for the browser checks."}`);
  finish(args, { ok, components: reports });
}

// Files changed since the main branch (the remote's, else the local one), plus uncommitted and
// untracked ones. null when this is not a git repo.
function changedFiles(root: string): string[] | null {
  const git = (...a: string[]) => {
    try {
      return execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return null;
    }
  };
  const status = git("status", "--porcelain", "--untracked-files=all");
  if (status === null) return null;
  const files = status
    .split("\n")
    .filter(Boolean)
    .map((l) => l.slice(3).split(" -> ").pop()!);
  const base = git("merge-base", "HEAD", "origin/main") ?? git("merge-base", "HEAD", "main");
  if (base) files.push(...git("diff", "--name-only", base.trim(), "HEAD")!.split("\n").filter(Boolean));
  return [...new Set(files.map((f) => relative(root, resolve(root, f))))];
}
