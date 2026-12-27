// The static checks of the contract. The browser checks (cli/lib/browser.ts) run on top with --browser.
import { readdirSync, statSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import {
  ASSET_EXTENSIONS,
  ASSET_FOLDER_BYTES,
  CAPTION_BLACKLIST,
  COMPONENT_INDEX,
  DEMO_STEPS,
  GESTURES,
  LIMITS,
  REF_PATTERN,
  TAG_PATTERN,
  TEMPLATE,
  isAllowedImport,
  type ErrorCode,
} from "../../contract/index.ts";
import type { Problem } from "./output.ts";
import type { ReadComponent } from "./read.ts";
import type { ComponentFile } from "./components.ts";
import { NAME_RE } from "./components.ts";
import { importedAssets } from "./deliver.ts";

export type ComponentReport = {
  name: string;
  type: string;
  file: string;
  ok: boolean;
  errors: Problem[];
  warnings: Problem[];
  skipped: string[];
  measures?: Record<string, number>;
};

// What lab check --browser adds; listed as skipped until it runs.
export const BROWSER_CHECKS = ["console", "network", "empty", "reduced-motion", "mobile", "size", "capture", "fps", "gesture", "ground"];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const GITHUB_HANDLE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

// Three things and no more: the name shown, a link to a profile (X, GitHub, a site), a picture.
function authorOk(a: unknown): boolean {
  if (typeof a === "string") return GITHUB_HANDLE.test(a);
  if (!isObject(a)) return false;
  const keys = Object.keys(a);
  if (keys.length !== 3 || !["name", "url", "avatar"].every((k) => keys.includes(k))) return false;
  const { name, url, avatar } = a;
  return (
    typeof name === "string" &&
    name.trim().length > 0 &&
    name.length <= 40 &&
    typeof url === "string" &&
    REF_PATTERN.test(url) &&
    typeof avatar === "string" &&
    REF_PATTERN.test(avatar)
  );
}

export function validate(spec: ComponentFile, read: ReadComponent): ComponentReport {
  const errors: Problem[] = [...read.problems];
  const warnings: Problem[] = [];
  const at = (code: ErrorCode, offset = 0, detail?: string) => errors.push({ code, file: spec.rel, ...read.lineCol(offset), detail });
  const metaAt = read.exportAt.meta ?? 0;

  if (!NAME_RE.test(spec.name)) at("E_NAME");

  if (errors.some((e) => e.code === "E_PARSE")) return report(spec, errors, warnings);

  // Only meta and the component are required. facts, params, scene and demo are optional.
  if (!Object.hasOwn(read.exports, "meta") && !errors.some((e) => e.detail === "(meta)")) at("E_EXPORT_MISSING", 0, "(meta)");
  if (!read.hasDefault) at("E_EXPORT_MISSING", 0, "(default)");

  const meta = read.exports.meta;
  const facts = isObject(read.exports.facts) ? read.exports.facts : {};
  if (isObject(meta)) {
    const str = (k: string) => (typeof meta[k] === "string" ? (meta[k] as string) : undefined);
    for (const k of ["title", "gesture", "caption"]) {
      if (!str(k)) at("E_META_FIELD", metaAt, `(meta.${k})`);
    }
    const title = str("title");
    if (title) {
      const words = title.trim().split(/\s+/);
      if (title.length > LIMITS.titleChars || words.length > LIMITS.titleWords || !/^[A-Z0-9]/.test(title)) {
        at("E_TITLE", metaAt);
      }
    }
    const gesture = str("gesture");
    if (gesture && !(GESTURES as readonly string[]).includes(gesture)) at("E_GESTURE", metaAt);
    if (Object.hasOwn(meta, "type")) at("E_TYPE", metaAt, "(meta.type)");
    if (meta.tags === undefined) at("E_META_FIELD", metaAt, "(meta.tags)");
    else if (!tagsOk(meta.tags)) at("E_TAGS", metaAt);
    const caption = str("caption");
    if (caption) {
      // A new sentence starts after . or ? followed by a capital letter (so "e.g. 10" stays one).
      const sentences = caption.split(/[.?]\s+(?=[A-Z])/).length;
      if (
        caption.length > LIMITS.captionChars ||
        sentences > 1 ||
        caption.includes("!") ||
        caption.includes("·") ||
        /\p{Extended_Pictographic}/u.test(caption)
      ) {
        at("E_CAPTION", metaAt);
      }
      if (caption === TEMPLATE.caption) at("E_CAPTION", metaAt, "(still the template's)");
      const cited = [...caption.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      if (cited.some((c) => !Object.hasOwn(facts, c))) at("E_CAPTION_FACT", metaAt);
      for (const word of caption.toLowerCase().match(/[a-z]+/g) ?? []) {
        if (Object.hasOwn(CAPTION_BLACKLIST, word)) {
          warnings.push({ code: "W_CAPTION_WORD", file: spec.rel, ...read.lineCol(metaAt), detail: `(${word})` });
        }
      }
    }
    if (meta.ref !== undefined && !(typeof meta.ref === "string" && REF_PATTERN.test(meta.ref))) at("E_REF", metaAt);
    // The author, as shown on the component page: a name, a link and a picture set by the
    // contributor, or only a GitHub handle (its GitHub picture and profile are then used).
    if (meta.author === undefined) at("E_META_FIELD", metaAt, "(meta.author)");
    else if (!authorOk(meta.author)) at("E_AUTHOR", metaAt);
    else if (isObject(meta.author) && Object.values(TEMPLATE.author).some((v) => Object.values(meta.author as object).includes(v))) {
      at("E_AUTHOR", metaAt, "(still the template's)");
    }
    if (gesture === "drag" && !isObject(meta.keys)) at("E_KEYS", metaAt);
    if (meta.duration !== undefined) {
      const d = meta.duration;
      if (typeof d !== "number" || d < LIMITS.durationMin || d > LIMITS.durationMax) at("E_DURATION", metaAt);
    }
    if (meta.ground !== undefined && meta.ground !== "light" && meta.ground !== "dark") at("E_GROUND", metaAt);
  } else if (Object.hasOwn(read.exports, "meta")) {
    at("E_META_FIELD", metaAt);
  }

  // A folder component (dna/helix/index.tsx) may hold assets. Each one needs a credit:
  // where it comes from and its license, so anyone can copy the component safely.
  if (basename(spec.file) === COMPONENT_INDEX) {
    const folder = dirname(spec.file);
    // Hidden files go through the same rules (only the Finder's .DS_Store, never committed, is left out).
    const assets = readdirSync(folder).filter((f) => f !== COMPONENT_INDEX && f !== ".DS_Store");
    const credited = new Set(
      Array.isArray(isObject(meta) ? meta.credits : undefined)
        ? ((meta as Record<string, unknown>).credits as { file?: string }[]).map((c) => c?.file)
        : [],
    );
    let bytes = 0;
    for (const f of assets) {
      bytes += statSync(join(folder, f)).size;
      if (!(ASSET_EXTENSIONS as readonly string[]).includes(extname(f))) at("E_ASSET", 0, `(${f})`);
      if (!credited.has(f)) at("E_CREDITS", metaAt, `(${f})`);
    }
    if (bytes > ASSET_FOLDER_BYTES) at("E_ASSET", 0, `(${bytes} bytes)`);
  }

  const params = read.exports.params;
  if (params !== undefined) {
    const ok =
      isObject(params) &&
      Object.keys(params).length <= LIMITS.maxParams &&
      Object.values(params).every(
        (p) =>
          isObject(p) &&
          ((typeof p.value === "number" && typeof p.min === "number" && typeof p.max === "number") ||
            Array.isArray(p.options) ||
            typeof p.color === "string"),
      );
    if (!ok) at("E_PARAMS", read.exportAt.params ?? 0);
  }

  const scene = read.exports.scene;
  if (scene !== undefined) {
    const size = (v: unknown) => typeof v === "number" && v >= LIMITS.sceneMin && v <= LIMITS.sceneMax;
    if (!isObject(scene) || !size(scene.width) || !size(scene.height)) at("E_SCENE", read.exportAt.scene ?? 0);
  }

  const demo = read.exports.demo;
  if (demo !== undefined) {
    const demoAt = read.exportAt.demo ?? 0;
    if (!Array.isArray(demo)) at("E_DEMO", demoAt);
    else {
      for (const step of demo) {
        const name = Array.isArray(step) ? step[0] : undefined;
        const rule = typeof name === "string" && Object.hasOwn(DEMO_STEPS, name) ? DEMO_STEPS[name as keyof typeof DEMO_STEPS] : undefined;
        const n = Array.isArray(step) ? step.length - 1 : -1;
        if (!rule || n < rule.args.length || n > rule.args.length + rule.optional.length) {
          at("E_DEMO", demoAt, `(${JSON.stringify(step)})`);
        }
      }
    }
  }

  const ownAssets = new Set(
    importedAssets(read.source, spec.file)
      .filter((f) => (ASSET_EXTENSIONS as readonly string[]).includes(extname(f)))
      .map((f) => `./${f}`),
  );
  for (const imp of read.imports) {
    if (!isAllowedImport(imp.source) && !ownAssets.has(imp.source)) at("E_IMPORT", imp.at, `(${imp.source})`);
  }
  for (const f of read.findings) {
    at(f.kind === "mouse-touch" ? "E_MOUSE_TOUCH" : "E_FORBIDDEN", f.at, `(${f.name})`);
  }

  return report(spec, errors, warnings);
}

function report(spec: ComponentFile, errors: Problem[], warnings: Problem[]): ComponentReport {
  return {
    name: spec.name,
    type: spec.type,
    file: spec.file,
    ok: errors.length === 0,
    errors,
    warnings,
    skipped: BROWSER_CHECKS,
  };
}

function tagsOk(tags: unknown): boolean {
  if (!Array.isArray(tags) || tags.length === 0 || tags.length > LIMITS.maxTags) return false;
  return new Set(tags).size === tags.length && tags.every((t) => typeof t === "string" && TAG_PATTERN.test(t));
}
