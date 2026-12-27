// A component as the gallery sees it: what lab read from the file, without running it.
import type { Param } from "../../../contract/prompt.ts";
import { fillCaption, type Ground } from "../../../contract/meta.ts";

export { paramValue, type Param } from "../../../contract/prompt.ts";

/** Who made a component, as set in its file: the name shown, a link to a profile, a picture. */
export type Author = { name: string; url: string; avatar: string };

export type Component = {
  name: string;
  /** What it is: its folder, one of lab/contract/kinds.ts. */
  type: string;
  rel: string;
  meta: {
    title: string;
    gesture: string;
    /** What it is about: free words. */
    tags?: string[];
    caption: string;
    ref?: string;
    author: string | Author;
    keys?: Record<string, string>;
    credits?: { file: string; source: string; license: string }[];
    duration?: number;
    /** The ground the component is made for: light (the default) or dark. */
    ground?: Ground;
  };
  facts?: Record<string, number | string>;
  params?: Record<string, Param>;
  /** The size it is drawn for, in px: its demo and its share image use it. */
  scene?: { width: number; height: number };
  demo?: unknown[][];
};

export function caption(s: Pick<Component, "meta" | "facts">): string {
  return fillCaption(s.meta?.caption, s.facts);
}

// Keeps only declared params, with the right type, clamped to their range.
// Used on values that come from the URL or from postMessage.
export function cleanParam(p: Param, raw: unknown): number | string | undefined {
  if ("color" in p) return typeof raw === "string" && /^#[0-9a-f]{3,8}$/i.test(raw) ? raw : undefined;
  if ("options" in p) return typeof raw === "string" && p.options.includes(raw) ? raw : undefined;
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  return Number.isFinite(n) ? Math.min(p.max, Math.max(p.min, n)) : undefined;
}

export function refLink(ref: string | undefined): string | undefined {
  return ref?.startsWith("https://") ? ref : undefined;
}
