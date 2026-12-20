// lab pack: moves a finished component from a private workshop folder into the collection.
// It runs every check first, the browsers included, refuses a name the collection already uses, copies the file
// (or the folder with its assets) and says the git steps. It runs no git command itself.
import { cpSync, existsSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { COMPONENT_INDEX } from "../../contract/index.ts";
import { fail, finish, formatProblem, say, type Args } from "../lib/output.ts";
import { readComponent } from "../lib/read.ts";
import { findComponents } from "../lib/components.ts";
import { browserChecks, browserTarget, loadPlaywright } from "../lib/browser.ts";
import { validate } from "../lib/validate.ts";

export async function pack(args: Args): Promise<void> {
  const from = process.cwd();
  const target = args.positional[0];
  const to = args.flags.to ? resolve(String(args.flags.to)) : undefined;
  if (!target || !to) fail(args, { code: "E_USAGE", detail: "Use lab pack <category>/<name> --to <collection folder>." });
  if (!existsSync(to) || !statSync(to).isDirectory()) fail(args, { code: "E_USAGE", detail: `No folder at ${to}.` });
  if (to === from) fail(args, { code: "E_USAGE", detail: "--to must be another folder than this one." });

  const [category, name] = target.split("/");
  const found = findComponents(from).find((s) => s.category === category && s.name === name);
  if (!found) fail(args, { code: "E_NO_COMPONENT", detail: `No ${target} in ${from}.` }, 1);

  const read = readComponent(found.file, found.rel);
  const report = validate(found, read);
  if (!report.ok) {
    for (const e of report.errors) say(args, formatProblem(e));
    fail(args, { code: "E_PACK", detail: "Fix the errors above, then pack again." }, 1);
  }

  const taken = findComponents(to).find((s) => s.name === name);
  if (taken) fail(args, { code: "E_NAME_TAKEN", detail: `(${taken.rel})` }, 1);

  // The same browser checks as a pull request, here where fixing is cheap. They cost about half a minute.
  let measures: Record<string, number> | undefined;
  if (args.flags["skip-browser"]) say(args, "Browser checks skipped: run lab check --browser before the pull request.");
  else {
    if (!(await loadPlaywright())) fail(args, { code: "E_BROWSER" });
    const results = await browserChecks(from, [browserTarget(found, read)]).catch((e: Error) =>
      fail(args, { code: "E_BROWSER", detail: `(${e.message.split("\n")[0]})` }),
    );
    const { errors, warnings, ...rest } = results.get(name)!;
    measures = rest.measures;
    for (const p of [...errors, ...warnings]) say(args, formatProblem(p));
    if (errors.length)
      fail(
        args,
        { code: "E_PACK", detail: `Fix the errors above, then pack again. (${[...new Set(errors.map((e) => e.code))].join(", ")})` },
        1,
      );
  }

  // A folder component moves with its assets, a single file moves alone.
  const isFolder = found.file.endsWith(`/${COMPONENT_INDEX}`);
  const source = isFolder ? dirname(found.file) : found.file;
  const dest = join(to, relative(from, source));
  if (existsSync(dest)) fail(args, { code: "E_NAME_TAKEN", detail: `(${relative(to, dest)})` }, 1);
  cpSync(source, dest, { recursive: true, errorOnExist: true });

  const rel = relative(to, dest);
  const steps = [
    `cd ${JSON.stringify(to)}`,
    `git switch -c add/${category}-${name}`,
    `git add ${rel}`,
    `git commit -m "Add ${category}/${name}"`,
  ];
  say(args, `Packed ${target} into ${rel}. Nothing was committed. Next:\n\n  ${steps.join("\n  ")}`);
  finish(args, { ok: true, file: dest, steps, measures });
}
