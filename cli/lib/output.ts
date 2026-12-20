// One output format for every command.
// Text mode prints one ASCII line per problem: file:line:col CODE message.
// JSON mode prints one object with "schema": 1.
import { ERRORS, type ErrorCode } from "../../contract/index.ts";

export type Problem = {
  code: ErrorCode;
  file?: string;
  path?: string; // absolute, in JSON output
  line?: number;
  col?: number;
  detail?: string;
};

export type Args = {
  positional: string[];
  flags: Record<string, string | true>;
  json: boolean;
};

// Flags that take no value: the word after one is a name, not its value (lab check --browser dna/x).
const SWITCHES = new Set(["all", "browser", "skip-browser", "json", "help"]);

export function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (v !== undefined) flags[k] = v;
      else if (!SWITCHES.has(k) && argv[i + 1] && !argv[i + 1].startsWith("--")) flags[k] = argv[++i];
      else flags[k] = true;
    } else positional.push(a);
  }
  return { positional, flags, json: flags.json === true };
}

export function formatProblem(p: Problem): string {
  const where = p.file ? `${p.file}${p.line ? `:${p.line}:${p.col ?? 1}` : ""} ` : "";
  const message = p.detail ? `${ERRORS[p.code]} ${p.detail}` : ERRORS[p.code];
  return `${where}${p.code} ${message}`;
}

// Exit codes: 0 ok, 1 a check failed, 2 usage or environment.
export function finish(args: Args, result: Record<string, unknown> & { ok: boolean }, exitCode?: number): never {
  const code = exitCode ?? (result.ok ? 0 : 1);
  if (args.json) process.stdout.write(JSON.stringify({ schema: 1, ...result }, null, 2) + "\n");
  process.exit(code);
}

export function fail(args: Args, problem: Problem, exitCode = 2): never {
  if (!args.json) process.stderr.write(formatProblem(problem) + "\n");
  finish(args, { ok: false, errors: [problem] }, exitCode);
}

export function say(args: Args, line: string): void {
  if (!args.json) process.stdout.write(line + "\n");
}
