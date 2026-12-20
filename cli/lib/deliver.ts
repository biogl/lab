// The code people get: the public source, in one file, with the component's own files written into it.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { ASSET_IMPORT, COMPONENT_INDEX, assetUrl, publicSource } from "../../contract/index.ts";
import type { ComponentFile } from "./components.ts";

const PICTURES: Record<string, string> = { ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };

export function deliver(c: ComponentFile): string {
  return publicSource(withAssets(readFileSync(c.file, "utf8"), c), c.name);
}

/** The files a component imports from its own folder. */
export function importedAssets(source: string, file: string): string[] {
  if (basename(file) !== COMPONENT_INDEX) return [];
  return [...source.matchAll(ASSET_IMPORT)].map((m) => m[2]).filter((f) => existsSync(join(dirname(file), f)));
}

function withAssets(source: string, c: ComponentFile): string {
  const files = importedAssets(source, c.file);
  return source.replace(ASSET_IMPORT, (whole: string, constant: string, file: string) => {
    if (!files.includes(file)) return whole;
    const content = readFileSync(join(dirname(c.file), file));
    const type = PICTURES[extname(file)];
    if (type) return `const ${constant} = "data:${type};base64,${content.toString("base64")}"; // ${assetUrl(c.name, file)}`;
    const text = content.toString("utf8").trim();
    return `const ${constant} = ${extname(file) === ".json" ? text : "`" + text.replace(/[`\\]|\$\{/g, "\\$&") + "`"};`;
  });
}
