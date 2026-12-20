import { useEffect, useState } from "react";

export const meta = {
  title: "Bad spin",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A square that spins even when motion should stop.",
  author: "your-github-handle",
};

export default function BadSpin() {
  const [a, setA] = useState(0);
  useEffect(() => {
    console.error("boom");
    let id = 0;
    const tick = () => {
      setA((v) => v + 3);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%">
      <rect x="60" y="60" width="80" height="80" fill="#10b981" transform={`rotate(${a} 100 100)`} />
      <image href="https://example.com/x.png" width="10" height="10" />
    </svg>
  );
}
