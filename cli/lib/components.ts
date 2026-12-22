// Finds components in a collection folder: <type>/<name>.tsx or <type>/<name>/index.tsx.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { COMPONENT_EXT, COMPONENT_INDEX, TYPES } from "../../contract/index.ts";

export type ComponentFile = {
  name: string;
  type: string;
  file: string; // absolute path
  rel: string; // path from the collection root
};

// kebab-case, 2 to 32 characters: no double, leading or trailing hyphen.
export const NAME_RE = /^(?=.{2,32}$)[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function findComponents(root: string): ComponentFile[] {
  const out: ComponentFile[] = [];
  for (const type of Object.keys(TYPES)) {
    const dir = join(root, type);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir).sort()) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        const index = join(full, COMPONENT_INDEX);
        if (existsSync(index)) out.push(make(root, type, entry, index));
      } else if (entry.endsWith(COMPONENT_EXT)) {
        out.push(make(root, type, entry.slice(0, -COMPONENT_EXT.length), full));
      }
    }
  }
  return out;
}

function make(root: string, type: string, name: string, file: string): ComponentFile {
  return { name, type, file, rel: relative(root, file) };
}
