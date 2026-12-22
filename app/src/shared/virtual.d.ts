declare module "virtual:biogl/components" {
  import type { ComponentType } from "react";
  import type { Component } from "./types.ts";
  export const embedUrl: string;
  export const embedVersion: string;
  export const components: Component[];
  export const loaders: Record<string, () => Promise<{ default: ComponentType<any> } & Record<string, unknown>>>;
  export const sources: Record<string, () => Promise<{ default: string }>>;
}
