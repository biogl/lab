// What may sit at the root of a collection. Anything else fails lab root.
import { CATEGORIES } from "./categories.ts";

export const ROOT_FILES = [
  ".gitignore",
  "AGENTS.md",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "LICENSE",
  "README.md",
  "SECURITY.md",
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
] as const;

export const ROOT_DIRS = [".git", ".github", "node_modules", "out", ...Object.keys(CATEGORIES)] as const;

// Files that may sit in a component folder, next to index.tsx. At most 500 kB per folder.
export const ASSET_EXTENSIONS = [".webp", ".png", ".svg", ".json", ".glsl"] as const;
export const ASSET_FOLDER_BYTES = 500_000;
