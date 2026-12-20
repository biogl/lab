// lab dev: the gallery on localhost, with hot reload. Frames are served by the same server.
import { createServer } from "vite";
import { finish, say, type Args } from "../lib/output.ts";
import { findComponents } from "../lib/components.ts";
import { viteConfig } from "../../vite/config.ts";

export async function dev(args: Args): Promise<void> {
  const root = process.cwd();
  const port = args.flags.port ? Number(args.flags.port) : undefined;
  const server = await createServer(viteConfig("dev", root, { port }));
  await server.listen();
  const url = server.resolvedUrls?.local[0] ?? "";
  say(args, `lab dev: ${findComponents(root).length} components at ${url}`);
  if (args.json) finish(args, { ok: true, url });
}
