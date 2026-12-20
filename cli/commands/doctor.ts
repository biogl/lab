// Checks what the machine needs, and gives the command that fixes each missing piece.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { finish, say, type Args } from "../lib/output.ts";
import { loadPlaywright } from "../lib/browser.ts";

type Tool = { name: string; found: string | null; needed: boolean; fix: string };

function version(cmd: string, args: string[]): string | null {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .trim()
      .split("\n")[0];
  } catch {
    return null;
  }
}

export async function doctor(args: Args): Promise<void> {
  const node = process.versions.node;
  const nodeOk = Number(node.split(".")[0]) >= 24;
  // The browsers of lab check --browser, lab record and the posters of lab build.
  const pw = await loadPlaywright();
  const installed = (engine: "chromium" | "webkit") => {
    const path = pw?.[engine].executablePath();
    return path && existsSync(path) ? "installed" : null;
  };
  const fix = "pnpm exec playwright install chromium webkit (in lab)";
  const tools: Tool[] = [
    { name: "node", found: nodeOk ? node : null, needed: true, fix: "Install Node 24 or later: https://nodejs.org" },
    { name: "pnpm", found: version("pnpm", ["--version"]), needed: true, fix: "corepack enable pnpm" },
    { name: "chromium", found: installed("chromium"), needed: false, fix: `${fix}. Until then, Chrome is used if installed.` },
    { name: "webkit", found: installed("webkit"), needed: false, fix },
  ];
  const ok = tools.every((t) => t.found || !t.needed);
  for (const t of tools) {
    const state = t.found ? "ok  " : t.needed ? "MISS" : "skip";
    say(args, `${state} ${t.name.padEnd(8)} ${t.found ?? t.fix}`);
  }
  finish(args, { ok, tools }, ok ? 0 : 2);
}
