// APIs a component may not touch.
// This is a lint, not the wall: the real barrier is the frame (a sandboxed iframe, a CSP with
// connect-src 'none', and in production an origin of its own) plus a human review of every component.

// Names a component may not use at all, even as plain globals.
export const FORBIDDEN_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "eval",
  "Function",
  "globalThis",
  "self",
  "top",
  "parent",
  "opener",
  "frames",
] as const;

// Member chains like document.cookie or window.parent.
export const FORBIDDEN_MEMBERS = [
  ["document", "cookie"],
  ["document", "domain"],
  ["window", "parent"],
  ["window", "top"],
  ["window", "opener"],
  ["window", "fetch"],
  ["window", "localStorage"],
  ["window", "sessionStorage"],
  ["window", "eval"],
  ["window", "Function"],
  ["document", "defaultView"],
  ["navigator", "sendBeacon"],
] as const;

// No computed access (window["fetch"]) and no destructuring on these objects.
export const GUARDED_OBJECTS = ["window", "document", "navigator"] as const;

export const FORBIDDEN_PROPS = /^on(Mouse|Touch)[A-Z]/;
