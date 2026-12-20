// lab scope: run by the pr workflow of a collection. It reads the files the pull request changes
// from git, then checks that they make one component and that the title names it.
import { execFileSync } from "node:child_process";
import { fail, finish, formatProblem, say, type Args } from "../lib/output.ts";
import { checkScope } from "../lib/scope.ts";

export function scope(args: Args): void {
  const { base, title, author } = args.flags;
  if (typeof base !== "string" || typeof title !== "string" || typeof author !== "string") {
    fail(args, { code: "E_USAGE", detail: "lab scope --base <ref> --title <title> --author <login>" });
  }
  let files: string[];
  try {
    // --no-renames: a component moved out of another counts as a change to both.
    const out = execFileSync("git", ["diff", "--name-only", "--no-renames", base, "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    files = out.split("\n").filter(Boolean);
  } catch {
    fail(args, { code: "E_USAGE", detail: `(git cannot compare ${base} with HEAD)` });
  }
  const result = checkScope({ files, title, author, trusted: args.flags.trusted === "true" });
  if (!result.ok) {
    for (const e of result.errors) say(args, formatProblem(e));
    say(args, "FAIL scope");
    finish(args, { ok: false, errors: result.errors, files });
  }
  say(args, result.kind === "component" ? `ok   scope ${result.component}` : `ok   scope (${result.kind})`);
  finish(args, { ...result, files });
}
