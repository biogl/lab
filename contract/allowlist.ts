// The only packages a component may import. lab resolves them from its own folder.
export const ALLOWED_IMPORTS = [
  "react",
  "react-dom",
  "motion",
  "motion/react",
  "three",
  "@react-three/fiber",
  "d3-scale",
  "d3-shape",
  "d3-force",
] as const;

export function isAllowedImport(source: string): boolean {
  return (ALLOWED_IMPORTS as readonly string[]).includes(source);
}

/** The npm package behind an import: "motion/react" is "motion", "@react-three/fiber" stays whole. */
export function packageOf(source: string): string {
  const parts = source.split("/");
  return source.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

/** What a project installs for a component, besides React, which it already has. */
export function packagesToInstall(imports: string[]): string[] {
  return [...new Set(imports.filter((i) => !i.startsWith(".")).map(packageOf))].filter((p) => p !== "react" && p !== "react-dom").sort();
}
