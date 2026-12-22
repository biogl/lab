// Creates a component from the template. Refuses a taken name or an unknown type.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { COMPONENT_EXT, TEMPLATE, TYPES, pascal } from "../../contract/index.ts";
import { fail, finish, say, type Args } from "../lib/output.ts";
import { NAME_RE, findComponents } from "../lib/components.ts";

export function create(args: Args): void {
  const target = args.positional[0];
  const [type, name] = target?.split("/") ?? [];
  if (!type || !name) fail(args, { code: "E_USAGE", detail: "Use lab new <type>/<name>." });
  if (!Object.hasOwn(TYPES, type)) {
    fail(args, { code: "E_TYPE", detail: `Known: ${Object.keys(TYPES).join(", ")}.` }, 1);
  }
  if (!NAME_RE.test(name)) fail(args, { code: "E_NAME" }, 1);
  const root = process.cwd();
  if (findComponents(root).some((s) => s.name === name)) fail(args, { code: "E_NAME_TAKEN" }, 1);

  const file = join(root, type, `${name}${COMPONENT_EXT}`);
  if (existsSync(file)) fail(args, { code: "E_NAME_TAKEN" }, 1);
  mkdirSync(join(root, type), { recursive: true });
  writeFileSync(file, template(name));
  say(args, `Created ${type}/${name}${COMPONENT_EXT}. Run lab dev to see it.`);
  finish(args, { ok: true, file });
}

function template(name: string): string {
  const title = name
    .split("-")
    .map((w, i) => (i === 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
  const component = pascal(name);
  return `export const meta = {
  title: ${JSON.stringify(title)},
  gesture: "idle", // how you play with it: drag, press, hover, type, scroll or idle
  // what it is about, 1 to 5 free words, lowercase, hyphen between words: "cell", "dna", "cell-division"
  tags: ["your-subject"],
  caption: ${JSON.stringify(TEMPLATE.caption)},
  author: {
    name: ${JSON.stringify(TEMPLATE.author.name)},
    url: ${JSON.stringify(TEMPLATE.author.url)},
    avatar: ${JSON.stringify(TEMPLATE.author.avatar)},
  },
}

// Optional. Each entry becomes a control in the gallery, and a prop of the component.
export const params = {
  // speed: { value: 1, min: 0.5, max: 2, step: 0.1 },
  // shape: { value: "round", options: ["round", "flat"] },
  // tint: { color: "#10ba82" },
}

export default function ${component}() {
  // It takes the size of its parent: no margin, no background of its own.
  return <svg viewBox="0 0 100 100" width="100%" height="100%" />
}
`;
}
