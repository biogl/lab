// lab mcp: the biogl MCP server over stdio. Add it to a client with: npx -y @biogl/lab mcp
// --registry <url or folder> reads another registry, for example out/site/r after lab build.
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { GALLERY_URL } from "../../contract/index.ts";
import { handle, type Item, type Registry } from "../lib/mcp.ts";
import { NAME_RE } from "../lib/components.ts";
import type { Args } from "../lib/output.ts";
import { LAB_ROOT } from "../../vite/plugin.ts";

const VERSION: string = JSON.parse(readFileSync(join(LAB_ROOT, "package.json"), "utf8")).version;
const CACHE_MS = 5 * 60_000;

export async function mcp(args: Args): Promise<void> {
  const from = typeof args.flags.registry === "string" ? args.flags.registry : `${GALLERY_URL}r/`;
  const registry = cached(from);
  const lines = createInterface({ input: process.stdin });
  for await (const raw of lines) {
    if (!raw.trim()) continue;
    let reply;
    try {
      reply = await handle(JSON.parse(raw), registry, VERSION);
    } catch {
      reply = { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } };
    }
    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
  }
}

function cached(from: string): Registry {
  const read = async (file: string) => {
    if (/^https?:\/\//.test(from)) {
      const res = await fetch(new URL(file, from.endsWith("/") ? from : `${from}/`));
      if (res.status === 404) return undefined;
      if (!res.ok) throw new Error(`${res.status} on ${file}`);
      return res.json();
    }
    try {
      return JSON.parse(await readFile(join(from, file), "utf8"));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw e;
    }
  };
  let index: { at: number; items: Item[] } | undefined;
  return {
    async index() {
      if (!index || Date.now() - index.at > CACHE_MS) {
        const data = await read("registry.json");
        index = { at: Date.now(), items: data?.items ?? [] };
      }
      return index.items;
    },
    async item(name) {
      if (!NAME_RE.test(name)) return undefined;
      return read(`${name}.json`);
    },
  };
}
