// Reads a component without running it. The exports meta, facts, params, scene and demo
// must be plain literals, so they can be read straight from the syntax tree.
import { readFileSync } from "node:fs";
import { parseSync } from "oxc-parser";
import { FORBIDDEN_GLOBALS, FORBIDDEN_MEMBERS, FORBIDDEN_PROPS, GUARDED_OBJECTS } from "../../contract/index.ts";
import type { Problem } from "./output.ts";

type Node = { type: string; start: number; end: number; [key: string]: any };

export type ReadComponent = {
  source: string;
  exports: Record<string, unknown>;
  /** Where each literal export (meta, facts, params, scene, demo) is declared, as an offset in source. */
  exportAt: Record<string, number>;
  hasDefault: boolean;
  imports: { source: string; at: number }[];
  findings: { kind: "forbidden" | "mouse-touch"; name: string; at: number }[];
  problems: Problem[];
  lineCol: (offset: number) => { line: number; col: number };
};

const LITERAL_EXPORTS = ["meta", "facts", "params", "scene", "demo"];

export function readComponent(file: string, rel: string): ReadComponent {
  const source = readFileSync(file, "utf8");
  const lineStarts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === "\n") lineStarts.push(i + 1);
  const lineCol = (offset: number) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, col: offset - lineStarts[lo] + 1 };
  };

  const out: ReadComponent = {
    source,
    exports: {},
    exportAt: {},
    hasDefault: false,
    imports: [],
    findings: [],
    problems: [],
    lineCol,
  };

  const parsed = parseSync(file, source, { lang: "tsx", sourceType: "module" });
  if (parsed.errors.length > 0) {
    const e = parsed.errors[0];
    const at = e.labels?.[0]?.start ?? 0;
    out.problems.push({ code: "E_PARSE", file: rel, ...lineCol(at), detail: e.message });
    return out;
  }

  for (const imp of parsed.module.staticImports) {
    // import type { X } from "y" is erased at build time: it loads nothing.
    const typeOnly = imp.entries.length > 0 && imp.entries.every((e: { isType: boolean }) => e.isType);
    if (typeOnly || /^import\s+type\b/.test(source.slice(imp.start, imp.end))) continue;
    out.imports.push({ source: imp.moduleRequest.value, at: imp.moduleRequest.start });
  }
  for (const imp of parsed.module.dynamicImports ?? []) {
    // A string literal gives its value; anything else (a variable, a template) cannot be checked.
    const raw = source.slice(imp.moduleRequest.start, imp.moduleRequest.end);
    const quoted = /^(["'])(.*)\1$/s.exec(raw);
    out.imports.push({ source: quoted ? quoted[2] : `(computed) ${raw}`, at: imp.start });
  }

  for (const stmt of parsed.program.body as Node[]) {
    if (stmt.type === "ExportDefaultDeclaration") out.hasDefault = true;
    if (stmt.type !== "ExportNamedDeclaration" || stmt.declaration?.type !== "VariableDeclaration") continue;
    for (const d of stmt.declaration.declarations as Node[]) {
      const name = d.id?.name;
      if (!LITERAL_EXPORTS.includes(name)) continue;
      out.exportAt[name] = stmt.start;
      try {
        out.exports[name] = literal(d.init);
      } catch (node) {
        const at = (node as Node).start ?? d.start;
        out.problems.push({ code: "E_EXPORT_STATIC", file: rel, ...lineCol(at), detail: `(${name})` });
      }
    }
  }

  // Words that are also everyday local names (const frames = 60, const { top } = box): a use is
  // taken as the local only inside the scope that declares it. The others (fetch, eval...) always count.
  const { scopes, nodes: bindings } = bindingsOf(parsed.program as Node);
  const local = (name: string, ancestors: Node[]) => SHADOWABLE.has(name) && ancestors.some((a) => scopes.get(name)?.has(a) ?? false);

  walk(parsed.program as Node, (node, parent, ancestors) => {
    const isKey =
      (parent?.type === "MemberExpression" && parent.property === node && !parent.computed) ||
      (parent?.type === "Property" && parent.key === node && !parent.computed);
    // Type positions (a Function annotation) erase at build time.
    const inType = parent !== undefined && parent.type.startsWith("TS") && !VALUE_TS.has(parent.type);
    const isReference = node.type === "Identifier" && !isKey && !inType && !bindings.has(node) && !local(node.name, ancestors);
    if (isReference && (FORBIDDEN_GLOBALS as readonly string[]).includes(node.name)) {
      out.findings.push({ kind: "forbidden", name: node.name, at: node.start });
    }
    // window, document and navigator are only read through a dot (window.innerWidth): aliased,
    // passed on or wrapped ((0, window).fetch), they could reach anything.
    if (isReference && (GUARDED_OBJECTS as readonly string[]).includes(node.name)) {
      const dotted = parent?.type === "MemberExpression" && parent.object === node;
      const typeOf = parent?.type === "UnaryExpression" && parent.operator === "typeof";
      if (!dotted && !typeOf) out.findings.push({ kind: "forbidden", name: node.name, at: node.start });
    }
    // x.constructor reaches Function from any function: (() => 0).constructor("code")().
    if (node.type === "MemberExpression" && memberName(node) === "constructor") {
      out.findings.push({ kind: "forbidden", name: ".constructor", at: node.start });
    }
    if (node.type === "MemberExpression") {
      const obj = node.object?.type === "Identifier" ? node.object.name : undefined;
      if (node.computed && obj && (GUARDED_OBJECTS as readonly string[]).includes(obj)) {
        // window["fetch"] or document[key] hides what is reached.
        out.findings.push({ kind: "forbidden", name: `${obj}[…]`, at: node.start });
      }
      for (const [o, prop] of FORBIDDEN_MEMBERS) {
        if (!node.computed && obj === o && node.property?.name === prop) {
          out.findings.push({ kind: "forbidden", name: `${o}.${prop}`, at: node.start });
        }
      }
    }
    // const { localStorage } = window
    if (node.type === "VariableDeclarator" && node.id?.type === "ObjectPattern" && node.init?.type === "Identifier") {
      if ((GUARDED_OBJECTS as readonly string[]).includes(node.init.name)) {
        out.findings.push({ kind: "forbidden", name: `{…} = ${node.init.name}`, at: node.start });
      }
    }
    // import.meta.glob and friends let Vite pull in any file.
    if (node.type === "MetaProperty" && node.meta?.name === "import") {
      out.findings.push({ kind: "forbidden", name: `${node.meta?.name}.${node.property?.name}`, at: node.start });
    }
    if (node.type === "JSXAttribute" && FORBIDDEN_PROPS.test(node.name?.name ?? "")) {
      out.findings.push({ kind: "mouse-touch", name: node.name.name, at: node.start });
    }
  });

  return out;
}

const SHADOWABLE = new Set(["self", "top", "parent", "opener", "frames"]);

// TypeScript nodes that wrap a value rather than a type.
const VALUE_TS = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
]);

// Every name the file binds (variables, functions, classes, parameters, imports, catch), the
// scopes it is bound in, and the identifier nodes that bind it. A scope is the node a use must sit
// inside to see the binding: the function for var and parameters, the block for let, const and class.
function bindingsOf(program: Node): { scopes: Map<string, Set<Node>>; nodes: Set<Node> } {
  const scopes = new Map<string, Set<Node>>();
  const nodes = new Set<Node>();
  const pattern = (p: Node | null | undefined, scope: Node | undefined): void => {
    if (!p || !scope) return;
    if (p.type === "Identifier") {
      if (!scopes.has(p.name)) scopes.set(p.name, new Set());
      scopes.get(p.name)!.add(scope);
      nodes.add(p);
    } else if (p.type === "ObjectPattern")
      for (const prop of p.properties) pattern(prop.type === "RestElement" ? prop.argument : prop.value, scope);
    else if (p.type === "ArrayPattern") for (const e of p.elements) pattern(e, scope);
    else if (p.type === "RestElement") pattern(p.argument, scope);
    else if (p.type === "AssignmentPattern") pattern(p.left, scope);
    else if (p.type === "TSParameterProperty") pattern(p.parameter, scope);
  };
  const nearest = (ancestors: Node[], kinds: RegExp) => [...ancestors].reverse().find((a) => kinds.test(a.type));
  walk(program, (node, parent, ancestors) => {
    const all = [...ancestors, node];
    if (node.type === "VariableDeclarator") {
      const kind = parent?.kind;
      pattern(node.id, nearest(ancestors, kind === "var" ? FUNCTION_SCOPE : BLOCK_SCOPE));
    } else if (FUNCTION.test(node.type)) {
      // A declared function is bound where it stands; a named function expression only inside itself.
      pattern(node.id, node.type === "FunctionDeclaration" ? nearest(ancestors, BLOCK_SCOPE) : node);
      for (const p of node.params ?? []) pattern(p, node);
    } else if (node.type === "ClassDeclaration") pattern(node.id, nearest(ancestors, BLOCK_SCOPE));
    else if (node.type === "ClassExpression") pattern(node.id, node);
    else if (node.type === "CatchClause") pattern(node.param, node);
    else if (/^Import(Default|Namespace)?Specifier$/.test(node.type)) pattern(node.local, nearest(all, /^Program$/));
  });
  return { scopes, nodes };
}

const FUNCTION = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;
const FUNCTION_SCOPE = /^(Program|FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;
const BLOCK_SCOPE =
  /^(Program|BlockStatement|StaticBlock|SwitchStatement|ForStatement|ForInStatement|ForOfStatement|FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;

// The name a member expression reads: x.name, or x["name"] with a plain string.
function memberName(node: Node): string | undefined {
  if (!node.computed) return node.property?.name;
  const p = node.property;
  if (p?.type === "Literal" && typeof p.value === "string") return p.value;
  if (p?.type === "TemplateLiteral" && p.expressions.length === 0) return p.quasis[0]?.value.cooked;
  return undefined;
}

// Turns a literal node into a value. Throws the node it cannot read.
function literal(node: Node | null | undefined): unknown {
  if (!node) throw node;
  switch (node.type) {
    // `{ ... } as const`, `satisfies Meta` and `value!` only add types: read what is inside.
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
    case "TSTypeAssertion":
      return literal(node.expression);
    case "Literal":
      if (node.regex) throw node;
      return node.value;
    case "TemplateLiteral":
      if (node.expressions.length > 0) throw node;
      return node.quasis.map((q: Node) => q.value.cooked).join("");
    case "UnaryExpression":
      if (node.operator === "-" && node.argument.type === "Literal") return -node.argument.value;
      throw node;
    case "ArrayExpression":
      return node.elements.map((e: Node) => literal(e));
    case "ObjectExpression": {
      const obj: Record<string, unknown> = {};
      for (const p of node.properties as Node[]) {
        if (p.type !== "Property" || p.computed || p.kind !== "init") throw p;
        const key = p.key.type === "Identifier" ? p.key.name : String(p.key.value);
        obj[key] = literal(p.value);
      }
      return obj;
    }
    default:
      throw node;
  }
}

function walk(node: Node, visit: (n: Node, parent: Node | undefined, ancestors: Node[]) => void, ancestors: Node[] = []): void {
  visit(node, ancestors[ancestors.length - 1], ancestors);
  ancestors.push(node);
  for (const key in node) {
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) if (child && typeof child.type === "string") walk(child, visit, ancestors);
    } else if (value && typeof value === "object" && typeof value.type === "string") {
      walk(value, visit, ancestors);
    }
  }
  ancestors.pop();
}
