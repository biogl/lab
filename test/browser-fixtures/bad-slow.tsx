import { useState } from "react";

export const meta = {
  title: "Bad slow",
  gesture: "hover",
  type: "loader",
  tags: ["dna"],
  caption: "A square that blocks the page for 40 ms on each move of the pointer.",
  author: "your-github-handle",
};

export default function BadSlow() {
  const [x, setX] = useState(0);
  const onPointerMove = () => {
    const end = performance.now() + 40;
    while (performance.now() < end);
    setX((v) => (v + 5) % 60);
  };
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%" onPointerMove={onPointerMove}>
      <rect x={60 + x} y="60" width="80" height="80" fill="#10b981" />
    </svg>
  );
}
