// Where the gallery lives. One place, read by the frames, the copied code and the pages for agents.
export const GALLERY_URL = "https://biogl.github.io/ui/";

/** The pages that are not a component, and their titles: the gallery and lab build both read this. */
export const SITE_PAGES = {
  components: "Components",
  brand: "Brand",
  mcp: "MCP",
  privacy: "Privacy Policy",
  terms: "Terms of Use",
} as const;

/** The page of one component in the gallery. */
export const componentUrl = (name: string): string => `${GALLERY_URL}components/${name}/`;

/** The shadcn registry item of one component, written by `lab build`. */
export const registryUrl = (name: string): string => `${GALLERY_URL}r/${name}.json`;
