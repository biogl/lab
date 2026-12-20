// What the hand does. A component has exactly one gesture.
export const GESTURES = ["drag", "press", "hover", "type", "scroll", "idle"] as const;

export type Gesture = (typeof GESTURES)[number];
