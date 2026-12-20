// The steps a demo can play. Coordinates go from 0 to 1 inside the frame.
export const DEMO_STEPS = {
  move: { args: ["x", "y"], optional: ["ms"] },
  down: { args: [], optional: [] },
  up: { args: [], optional: [] },
  click: { args: ["x", "y"], optional: [] },
  type: { args: ["text"], optional: ["ms"] },
  key: { args: ["key"], optional: [] },
  scroll: { args: ["dy"], optional: ["ms"] },
  wait: { args: ["ms"], optional: [] },
} as const;

export type DemoStep = keyof typeof DEMO_STEPS;
