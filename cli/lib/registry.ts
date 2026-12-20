// The shadcn registry: one JSON file per component, so `npx shadcn add <url>` puts the file in a project.
// Format: https://ui.shadcn.com/docs/registry (registry.json for the list, registry-item.json for one item).
import { COMPONENT_EXT, COMPONENT_INDEX, GALLERY_URL, componentUrl, packagesToInstall, type Param } from "../../contract/index.ts";

export type RegistryInput = {
  name: string;
  category: string;
  rel: string;
  title: string;
  caption: string;
  gesture: string;
  type: string;
  tags: string[];
  source: string;
  imports: string[];
  params?: Record<string, Param>;
  keys?: Record<string, string>;
};

export function registryItem(c: RegistryInput) {
  const dependencies = packagesToInstall(c.imports);
  return {
    $schema: "https://ui.shadcn.com/schema/registry-item.json",
    name: c.name,
    type: "registry:component",
    title: c.title,
    description: c.caption,
    ...(dependencies.length ? { dependencies } : {}),
    // A folder component (cell/photo/index.tsx) is delivered as one file too, under its own name.
    files: [{ path: c.rel.replace(`/${COMPONENT_INDEX}`, COMPONENT_EXT), type: "registry:component", content: c.source }],
    // Ours, beside the shadcn fields: what the MCP server and other agents need to pick and use it.
    meta: {
      category: c.category,
      gesture: c.gesture,
      type: c.type,
      tags: c.tags,
      page: componentUrl(c.name),
      params: c.params ?? {},
      keys: c.keys ?? {},
    },
  };
}

/** The list of every item, without their code. */
export function registryIndex(items: ReturnType<typeof registryItem>[]) {
  return {
    $schema: "https://ui.shadcn.com/schema/registry.json",
    name: "biogl",
    homepage: GALLERY_URL,
    items: items.map(({ $schema, files, ...item }) => ({ ...item, files: files.map(({ content, ...f }) => f) })),
  };
}
