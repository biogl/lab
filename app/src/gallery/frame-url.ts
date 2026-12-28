// Where a component's frame lives: the gallery's own server in dev, the embed URL in a build.
import { embedUrl, embedVersion } from "virtual:biogl/components";

export function frameUrl(name: string, options: Record<string, string | number | undefined> = {}): string {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(options)) if (v !== undefined) query.set(k, String(v));
  if (!embedUrl) {
    query.set("s", name);
    return `${import.meta.env.BASE_URL}frame.html?${query}`;
  }
  // A browser may keep the frame page of an earlier deploy, whose files are gone: a new build is a new address.
  query.set("v", embedVersion);
  return `${embedUrl}${name}/?${query}`;
}

// In a build the frame runs sandboxed: without allow-same-origin its origin is opaque, so it
// cannot read the gallery. "allow-forms" lets a component hear its own form being submitted; nothing
// is sent, the frame's policy says form-action 'none'. In dev some embedded browsers refuse the sandbox on localhost.
export const frameSandbox = import.meta.env.DEV ? undefined : "allow-scripts allow-forms";
