import { useEffect, useRef } from "react";

export const meta = {
  title: "Bad canvas",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A canvas sized once, then stretched when its parent changes.",
  author: "your-github-handle",
};

export default function BadCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    c.width = c.clientWidth;
    c.height = c.clientHeight;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#10b981";
    ctx.fillRect(0, 0, c.width / 2, c.height / 2);
  }, []);
  return <canvas ref={ref} style={{ display: "block", width: "100%", height: "100%" }} />;
}
