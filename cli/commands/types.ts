// lab types: TypeScript on the components of the collection. An empty collection passes,
// where a bare tsc fails with "No inputs were found".
// The packages a component may import (contract/allowlist.ts) live in lab, not in the collection:
// tsc runs on a config that extends the collection's own and resolves them, and their types, from lab.
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { LAB_ROOT } from "../../vite/plugin.ts";
import { finish, say, type Args } from "../lib/output.ts";
import { findComponents } from "../lib/components.ts";
import { ASSET_EXTENSIONS } from "../../contract/index.ts";

export function types(args: Args): void {
  const root = process.cwd();
  if (findComponents(root).length === 0) {
    say(args, "ok   types: no components yet");
    finish(args, { ok: true, components: 0 });
  }
  const dir = join(root, "node_modules", ".lab");
  const modules = join(LAB_ROOT, "node_modules");
  mkdirSync(dir, { recursive: true });
  const config = {
    extends: relative(dir, join(root, "tsconfig.json")),
    compilerOptions: {
      paths: { "*": [`${modules}/@types/*`, `${modules}/*`] },
      resolveJsonModule: true,
      typeRoots: [join(modules, "@types")],
    },
    include: [`${relative(dir, root)}/*/**/*.tsx`, "assets.d.ts"],
  };
  // An imported picture is its address, a .glsl file its text, a .json file its content.
  const files = ASSET_EXTENSIONS.filter((e) => e !== ".json").map(
    (e) => `declare module "*${e}" {\n  const value: string;\n  export default value;\n}\n`,
  );
  writeFileSync(join(dir, "assets.d.ts"), files.join(""));
  writeFileSync(join(dir, "tsconfig.json"), `${JSON.stringify(config, null, 2)}\n`);
  const run = spawnSync("tsc", ["-p", join(dir, "tsconfig.json")], {
    stdio: args.json ? "pipe" : "inherit",
    shell: process.platform === "win32",
  });
  finish(args, { ok: run.status === 0 }, run.status === 0 ? 0 : 1);
}
