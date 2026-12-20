// A component may use files of its own folder. The code people copy is a single file, so each import
// of such a file is replaced by what it holds (cli/lib/deliver.ts):
//   import grid from "./grid.png"   ->   const grid = "data:image/png;base64,..."; // https://.../grid.png
// Where the code is read rather than run (the Code tab, the prompt, the pages for agents), the same
// line shows the address of the file instead.
import { GALLERY_URL } from "./site.ts";

/** The public address of a component's file, written there by `lab build`. */
export const assetUrl = (name: string, file: string): string => `${GALLERY_URL}r/${name}/${file}`;

/** The one way to import a file: `import grid from "./grid.png"`, alone on its lines. */
export const ASSET_IMPORT = /^import\s+([A-Za-z_$][\w$]*)\s+from\s+["']\.\/([^"'/\\?]+)["'];?[ \t]*$/gm;

/** The same code with the address of each picture in place of the picture. */
export function linkAssets(code: string): string {
  return code.replace(/^(const [\w$]+ = )"data:[^"]*"; \/\/ (https:\S+)$/gm, (_, start, url) => `${start}"${url}";`);
}

/** The addresses that linkAssets wrote, with the name of the constant that holds each one. */
export function linkedAssets(code: string, name: string): { constant: string; url: string }[] {
  return [...code.matchAll(/^const ([\w$]+) = "(https:[^"]+)";$/gm)]
    .map((m) => ({ constant: m[1], url: m[2] }))
    .filter((a) => a.url.startsWith(assetUrl(name, "")));
}
