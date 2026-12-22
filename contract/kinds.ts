// What a component is. It lives in the folder of its type, one of this closed list, and the gallery
// files it the same way. Its subject (cell, dna, neuron...) goes in meta.tags, which are free.
// The type never shows in a public URL. Adding one takes a new version of lab.
export const TYPES = {
  background: "Backgrounds",
  hero: "Heroes",
  card: "Cards",
  button: "Buttons",
  toggle: "Toggles",
  slider: "Sliders",
  input: "Inputs",
  select: "Selects",
  tabs: "Tabs",
  menu: "Menus",
  modal: "Modals",
  tooltip: "Tooltips",
  toast: "Toasts",
  loader: "Loaders",
  progress: "Progress",
  skeleton: "Skeletons",
  badge: "Badges",
  avatar: "Avatars",
  chart: "Charts",
  counter: "Counters",
  timeline: "Timelines",
  text: "Text effects",
  icon: "Icons",
  illustration: "Illustrations",
  scene: "3D scenes",
  cursor: "Cursors",
  scroll: "Scroll effects",
  transition: "Transitions",
} as const;

export type ComponentType = keyof typeof TYPES;

// meta.tags: free words about the subject, lowercase, a hyphen between words ("cell", "dna", "cell-division").
export const TAG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
