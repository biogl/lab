// lab root: the root of a collection holds only allowed files and folders.
// It reads what git would publish (tracked files plus new files that are not ignored),
// so private files that git ignores never count, and committed agent folders do.
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROOT_DIRS, ROOT_FILES } from "../../contract/index.ts";
import { finish, formatProblem, say, type Args, type Problem } from "../lib/output.ts";

export function root(args: Args): void {
  const dir = process.cwd();
  const errors: Problem[] = [];
  for (const entry of rootEntries(dir)) {
    const isDir = statSync(join(dir, entry)).isDirectory();
    const allowed = isDir ? (ROOT_DIRS as readonly string[]).includes(entry) : (ROOT_FILES as readonly string[]).includes(entry);
    if (!allowed) errors.push({ code: "E_ROOT", file: entry, path: join(dir, entry) });
  }
  for (const e of errors) say(args, formatProblem(e));
  say(args, errors.length === 0 ? "ok   root" : `FAIL root: ${errors.length} entries`);
  finish(args, { ok: errors.length === 0, errors });
}

function rootEntries(dir: string): string[] {
  try {
    const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return [
      ...new Set(
        files
          .split("\n")
          .filter(Boolean)
          .map((f) => f.split("/")[0]),
      ),
    ];
  } catch {
    // Not a git repo: look at the folder itself.
    return readdirSync(dir).filter((e) => e !== ".DS_Store" && e !== "node_modules" && e !== "out");
  }
}
