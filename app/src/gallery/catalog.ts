// What the site lists: the components lab found, or, while there are none, empty placeholders so
// every view of the site can be seen.
import { components } from "virtual:biogl/components";
import { TYPES } from "../../../contract/kinds.ts";
import { caption, type Component } from "../shared/types.ts";

export type Item = {
  name: string;
  title: string;
  category: string;
  /** What it is, one of lab/contract/kinds.ts: the gallery files it by this. */
  type: string;
  caption: string;
  /** What it is about: free words (cell, dna...). */
  tags: string[];
  /** The component as lab read it; undefined for a placeholder. */
  spec?: Component;
};

// The placeholders shown while the collection is empty: [type, count, tags].
const PLACEHOLDER_GROUPS: [string, number, string[]][] = [
  ["background", 4, ["cell"]],
  ["loader", 3, ["dna"]],
  ["card", 3, ["protein"]],
  ["button", 2, ["neuron"]],
];

const LABELS: Record<string, string> = { dna: "DNA" };

export function typeLabel(type: string): string {
  return Object.hasOwn(TYPES, type) ? TYPES[type as keyof typeof TYPES] : type.charAt(0).toUpperCase() + type.slice(1);
}

export function categoryLabel(category: string): string {
  return Object.hasOwn(LABELS, category) ? LABELS[category] : category.charAt(0).toUpperCase() + category.slice(1);
}

const real: Item[] = [...components]
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
  .map((s) => ({
    name: s.name,
    title: s.meta?.title ?? s.name,
    category: s.category,
    type: s.meta?.type ?? "",
    caption: caption(s),
    tags: s.meta?.tags ?? [],
    spec: s,
  }));

const placeholders: Item[] = PLACEHOLDER_GROUPS.flatMap(([type, n, tags]) =>
  Array.from({ length: n }, (_, i) => ({
    name: `${type}-${i + 1}`,
    title: "Component",
    category: tags[0],
    type,
    caption: "Not released yet.",
    tags,
  })),
);

/** How many components are out. The placeholders do not count. */
export const released = real.length;

export const items: Item[] = real.length > 0 ? real : placeholders;

// The types the listed components use, in the order of the contract.
export const groups: { type: string; label: string; items: Item[] }[] = Object.keys(TYPES)
  .map((type) => ({ type, label: typeLabel(type), items: items.filter((i) => i.type === type) }))
  .filter((g) => g.items.length > 0);

export function findItem(name: string): Item | undefined {
  return items.find((i) => i.name === name);
}

/** Every word of the query must appear in the title, name, type, subject, sentence or tags. */
export function matches(item: Item, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const text = [
    item.title,
    item.name,
    item.type,
    typeLabel(item.type),
    item.category,
    categoryLabel(item.category),
    item.caption,
    ...item.tags,
  ]
    .join(" ")
    .toLowerCase();
  return words.every((w) => text.includes(w));
}
