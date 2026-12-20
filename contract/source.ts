// What a component's source looks like once it leaves the repository.
import { componentUrl } from "./site.ts";

/**
 * The code people get, everywhere (the Code tab, Copy code, Copy prompt, the pages for agents).
 * The author stays in the component file, where the gallery reads it for the "By" line, but it is
 * ours, not theirs: drop the `author` field of `meta`, string or object, with its line.
 * In its place, one line on top links back to the component's page, where the author is shown.
 */
export function publicSource(source: string, name: string): string {
  return `// ${componentUrl(name)}\n${withoutAuthor(source)}`;
}

// Only the `author` property of the `meta` object goes, found by walking that object's text: strings,
// template literals and comments are skipped, so an `author:` anywhere else in the file stays.
// (This runs in the browser too, where the parser lab uses is not available.)
function withoutAuthor(source: string): string {
  const meta = /export\s+const\s+meta\b[^=]*=\s*/.exec(source);
  if (!meta) return source;
  let i = meta.index + meta[0].length;
  if (source[i] !== "{") return source;
  let depth = 0;
  let start = -1; // where the author property starts, once found at depth 1
  let expectKey = false;
  for (; i < source.length; i++) {
    const c = source[i];
    // A key comes first, before the quote test: "author": is a key, not a string to skip.
    if (depth === 1 && expectKey && /\S/.test(c) && !(c === "/" && (source[i + 1] === "/" || source[i + 1] === "*"))) {
      expectKey = false;
      if (/^(author|"author"|'author')\s*:/.test(source.slice(i))) start = i;
    }
    if (c === '"' || c === "'" || c === "`") {
      i = skipString(source, i);
      continue;
    }
    if (c === "/" && source[i + 1] === "/") {
      i = source.indexOf("\n", i);
      if (i < 0) return source;
      continue;
    }
    if (c === "/" && source[i + 1] === "*") {
      i = source.indexOf("*/", i + 2) + 1;
      if (i <= 0) return source;
      continue;
    }
    if (c === "{" || c === "[" || c === "(") {
      depth++;
      if (depth === 1) expectKey = true;
      continue;
    }
    if (c === "}" || c === "]" || c === ")") {
      depth--;
      if (depth === 0) return start < 0 ? source : cut(source, start, i, false);
      continue;
    }
    if (depth !== 1) continue;
    if (c === ",") {
      if (start >= 0) return cut(source, start, i, true);
      expectKey = true;
      continue;
    }
  }
  return source;
}

/** The index of the quote that closes the string opened at i. */
function skipString(source: string, i: number): number {
  const quote = source[i];
  for (let j = i + 1; j < source.length; j++) {
    if (source[j] === "\\") j++;
    else if (source[j] === quote) return j;
  }
  return source.length;
}

/**
 * Removes the property that runs from start to end. Followed by a comma: the property, its comma and
 * the line it leaves empty. The last one: the property and the comma before it, keeping the line break.
 */
function cut(source: string, start: number, end: number, comma: boolean): string {
  if (comma) {
    let from = start;
    while (from > 0 && (source[from - 1] === " " || source[from - 1] === "\t")) from--;
    let to = end + 1;
    while (source[to] === " " || source[to] === "\t") to++;
    if (source[to] === "\n") to++;
    return source.slice(0, from) + source.slice(to);
  }
  let to = end;
  while (/\s/.test(source[to - 1])) to--;
  let from = start;
  while (from > 0 && /\s/.test(source[from - 1])) from--;
  if (source[from - 1] === ",") from--;
  return source.slice(0, from) + source.slice(to);
}
