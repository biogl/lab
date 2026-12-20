// lab: one entry, one command per file in cli/commands.
import { fail, parseArgs, say } from "./lib/output.ts";
import { build } from "./commands/build.ts";
import { check } from "./commands/check.ts";
import { dev } from "./commands/dev.ts";
import { doctor } from "./commands/doctor.ts";
import { create } from "./commands/new.ts";
import { pack } from "./commands/pack.ts";
import { mcp } from "./commands/mcp.ts";
import { root } from "./commands/root.ts";
import { scope } from "./commands/scope.ts";
import { types } from "./commands/types.ts";
import { record } from "./commands/record.ts";

const COMMANDS = {
  doctor: { run: doctor, help: "Check Node, pnpm and the browsers, and say how to fix each." },
  new: { run: create, help: "Create a component from the template: lab new <category>/<name>." },
  dev: { run: dev, help: "Open the gallery locally, with hot reload." },
  check: {
    run: check,
    help: "Check components against the contract. No name: the changed ones. --all: every one. --browser: also run them in Chromium and WebKit.",
  },
  types: { run: types, help: "Run TypeScript on the components. An empty collection passes." },
  record: {
    run: record,
    help: "Take the poster of each component (its link preview, 1200 x 630) into out/posters. No name: every one. lab build takes them too.",
  },
  pack: { run: pack, help: "Copy a component from a private workshop into the collection: lab pack <category>/<name> --to <folder>." },
  build: { run: build, help: "Build the gallery, the frames, llms.txt and one .md page per component." },
  root: { run: root, help: "Check that the root of the collection holds only allowed files." },
  mcp: { run: mcp, help: "Run the biogl MCP server over stdio, for agents. --registry <url or folder>." },
  scope: {
    run: scope,
    help: "Check a pull request: one component, and its title. --base <ref> --title <title> --author <login> [--trusted true].",
  },
} as const;

const args = parseArgs(process.argv.slice(2));
const name = args.positional.shift();

// lab alone is a usage error (exit 2); lab help and --help are not.
if (!name || name === "help" || args.flags.help) {
  say(args, "Usage: lab <command> [options] [--json]\n");
  for (const [n, c] of Object.entries(COMMANDS)) say(args, `  ${n.padEnd(8)} ${c.help}`);
  process.exit(name || args.flags.help ? 0 : 2);
}

const command = COMMANDS[name as keyof typeof COMMANDS];
if (!command) fail(args, { code: "E_USAGE", detail: `Unknown command: ${name}. Run lab help.` });
await command.run(args);
