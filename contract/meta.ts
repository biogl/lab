// Rules for the meta export.
// meta.ref is optional: a link to what inspired the component (a paper, a page, a picture).
export const REF_PATTERN = /^https:\/\/\S+$/;

export const LIMITS = {
  titleChars: 24,
  titleWords: 3,
  captionChars: 120,
  maxParams: 8,
  maxTags: 5,
  durationMin: 3000,
  durationMax: 15000,
  durationDefault: 6000,
  sceneMin: 160,
  sceneMax: 1472,
} as const;

// The words lab new writes for the contributor to replace. A component that still has them fails.
export const TEMPLATE = {
  caption: "One sentence that says what the component shows.",
  author: { name: "Your name", url: "https://your-x-github-or-site", avatar: "https://a-square-picture-of-you.png" },
} as const;

/** A caption with its {fact} placeholders filled from facts; an unknown one stays as written. */
export function fillCaption(caption: string | undefined, facts: Record<string, unknown> | undefined): string {
  return (caption ?? "").replace(/\{(\w+)\}/g, (all, k: string) => (facts && Object.hasOwn(facts, k) ? String(facts[k]) : all));
}

/** The ground a component is shown on: its background and its text, in the gallery, the share image and the checks.
 *  Each is the gallery's sheet of the same theme (its ink at 6 % or 9 % on the page), so a stage
 *  is one with the panel around it and keeps an edge on the page. */
export type Ground = "light" | "dark";
export const GROUNDS: Record<Ground, { bg: string; ink: string; muted: string }> = {
  light: { bg: "#f3f3f3", ink: "#0b0b0c", muted: "#8a8a8f" },
  dark: { bg: "#151515", ink: "#f5f5f7", muted: "#8a8a8f" },
};
