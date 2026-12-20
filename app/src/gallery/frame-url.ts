// Where a component's frame lives: the gallery's own server in dev, the embed URL in a build.
import { embedUrl } from "virtual:biogl/components";

export function frameUrl(name: string, options: Record<string, string | number | undefined> = {}): string {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(options)) if (v !== undefined) query.set(k, String(v));
  if (!embedUrl) {
    query.set("s", name);
    return `${import.meta.env.BASE_URL}frame.html?${query}`;
  }
  const q = query.toString();
  return `${embedUrl}${name}/${q ? `?${q}` : ""}`;
}

// In a build the frame runs sandboxed: without allow-same-origin its origin is opaque, so it
// cannot read the gallery. In dev some embedded browsers refuse the sandbox on localhost.
export const frameSandbox = import.meta.env.DEV ? undefined : "allow-scripts";
