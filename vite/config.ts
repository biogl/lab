// Vite settings shared by lab dev and lab build.
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import type { InlineConfig } from "vite";
import { ASSET_FOLDER_BYTES } from "../contract/index.ts";
import { APP_ROOT, LAB_ROOT, biogl } from "./plugin.ts";

export type Target = "dev" | "site" | "embed";

export type ConfigOptions = {
  base?: string;
  embedUrl?: string;
  embedVersion?: string;
  outDir?: string;
  port?: number;
};

export function viteConfig(target: Target, collection: string, opts: ConfigOptions = {}): InlineConfig {
  const input: Record<string, string> | undefined =
    target === "site"
      ? { gallery: join(APP_ROOT, "index.html") }
      : target === "embed"
        ? { frame: join(APP_ROOT, "frame.html") }
        : undefined;
  // The built frame has an opaque origin: it may show its own files but not read them back, which the
  // share image needs. So a component's images are written into its code. The fonts stay files: a preview reads only the ones it uses.
  const assetsInlineLimit =
    target === "embed" ? (file: string, content: Buffer) => !file.endsWith(".woff2") && content.length <= ASSET_FOLDER_BYTES : undefined;
  return {
    configFile: false,
    root: APP_ROOT,
    base: opts.base ?? "/",
    logLevel: target === "dev" ? "info" : "warn",
    plugins: [react(), biogl({ collection, embedUrl: opts.embedUrl ?? "", embedVersion: opts.embedVersion })],
    server: { port: opts.port ?? 5210, fs: { allow: [LAB_ROOT, collection] } },
    build: input
      ? {
          outDir: opts.outDir,
          emptyOutDir: true,
          rollupOptions: { input },
          assetsInlineLimit,
          // The frame's script would list what to preload for every component. Its page does it, for its own one (lab build).
          modulePreload: target === "embed" ? false : undefined,
        }
      : undefined,
  };
}
