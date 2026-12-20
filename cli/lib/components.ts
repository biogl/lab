// Finds components in a collection folder: <category>/<name>.tsx or <category>/<name>/index.tsx.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { CATEGORIES, COMPONENT_EXT, COMPONENT_INDEX } from "../../contract/index.ts";

export type ComponentFile = {
  name: string;
  category: string;
  file: string; // absolute path
  rel: string; // path from the collection root
};

// kebab-case, 2 to 32 characters: no double, leading or trailing hyphen.
export const NAME_RE = /^(?=.{2,32}$)[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function findComponents(root: string): ComponentFile[] {
  const out: ComponentFile[] = [];
  for (const category of Object.keys(CATEGORIES)) {
    const dir = join(root, category);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir).sort()) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        const index = join(full, COMPONENT_INDEX);
        if (existsSync(index)) out.push(make(root, category, entry, index));
      } else if (entry.endsWith(COMPONENT_EXT)) {
        out.push(make(root, category, entry.slice(0, -COMPONENT_EXT.length), full));
      }
    }
  }
  return out;
}

function make(root: string, category: string, name: string, file: string): ComponentFile {
  return { name, category, file, rel: relative(root, file) };
}
