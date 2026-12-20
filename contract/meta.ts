// Rules for the meta export.
// meta.ref is optional: a link to what inspired the component (a paper, a page, a picture).
export const REF_PATTERN = /^https:\/\/\S+$/;

export const LIMITS = {
  titleChars: 24,
  titleWords: 3,
  captionChars: 120,
  maxParams: 4,
  maxTags: 5,
  durationMin: 3000,
  durationMax: 15000,
  durationDefault: 6000,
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

/** The ground a component is shown on: its background and its text, in the gallery, the share image and the checks. */
export type Ground = "light" | "dark";
export const GROUNDS: Record<Ground, { bg: string; ink: string; muted: string }> = {
  light: { bg: "#ffffff", ink: "#0b0b0c", muted: "#8a8a8f" },
  dark: { bg: "#0b0b0c", ink: "#f5f5f7", muted: "#8a8a8f" },
};
