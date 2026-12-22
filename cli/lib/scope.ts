// The scope of a pull request on a collection: one component per pull request, so each one is
// reviewed, recorded and released on its own. Pure, so it is tested without git.
import { TYPES } from "../../contract/index.ts";
import type { Problem } from "./output.ts";

// The bot that may also change the dependencies. Members of the org are trusted by the workflow
// (--trusted, from GitHub's author association), so no login is written here.
const BOTS = ["dependabot[bot]"];

const isDependencyFile = (f: string) => f === "package.json" || f === "pnpm-lock.yaml" || f.startsWith(".github/workflows/");

// A member may change several components at once (they all move, a rule changes): the title is then a commit
// about the repo, never "Add" or "Fix" and a component.
const REPO_TITLE = /^(refactor|chore|ci|docs)(\([a-z-]+\))?: \S/;

export type Scope =
  { ok: true; kind: "component"; component: string } | { ok: true; kind: "repo" | "dependencies" } | { ok: false; errors: Problem[] };

/** "slider/helix-unzip.tsx" and "loader/mitosis/texture.webp" belong to a component; "README.md" does not. */
export function componentOf(file: string): string | undefined {
  const [type, entry, ...rest] = file.split("/");
  if (!entry || !Object.hasOwn(TYPES, type)) return undefined;
  if (rest.length === 0) return entry.endsWith(".tsx") ? `${type}/${entry.slice(0, -4)}` : undefined;
  return `${type}/${entry}`;
}

/** trusted: the author is a member of the org. Only members (and the bot, for dependencies) change files outside the type folders. */
export function checkScope(input: { files: string[]; title: string; author: string; trusted?: boolean }): Scope {
  const { files, title, author, trusted = false } = input;
  if (files.length === 0) return { ok: false, errors: [{ code: "E_SCOPE", detail: "(no file changed)" }] };
  if (BOTS.includes(author) && files.every(isDependencyFile)) return { ok: true, kind: "dependencies" };
  if (trusted && REPO_TITLE.test(title.trim())) return { ok: true, kind: "repo" };
  if (trusted && !files.some((f) => Object.hasOwn(TYPES, f.split("/")[0]))) return { ok: true, kind: "repo" };

  const outside = files.filter((f) => !componentOf(f));
  const components = [...new Set(files.map(componentOf).filter((c): c is string => !!c))];
  const errors: Problem[] = [];
  for (const file of outside) errors.push({ code: "E_SCOPE", file, detail: "(not part of a component)" });
  if (components.length > 1) errors.push({ code: "E_SCOPE", detail: `(${components.join(", ")})` });
  if (errors.length > 0) return { ok: false, errors };

  const component = components[0];
  const titled = new RegExp(`^(Add ${escape(component)}|Fix ${escape(component)}: \\S.*)$`).test(title.trim());
  if (!titled) return { ok: false, errors: [{ code: "E_PR_TITLE", detail: `(got "${title}", for ${component})` }] };
  return { ok: true, kind: "component", component };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
