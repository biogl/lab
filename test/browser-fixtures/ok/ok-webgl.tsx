import { useEffect, useRef } from "react";

export const meta = {
  title: "Ok webgl",
  gesture: "idle",
  type: "scene",
  tags: ["cell"],
  caption: "A WebGL canvas drawn once, when it changes size.",
  author: "your-github-handle",
};

export default function OkWebgl() {
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const gl = ref.current!.getContext("webgl")!;
    const draw = () => {
      const c = ref.current!;
      c.width = box.current!.clientWidth;
      c.height = box.current!.clientHeight;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(c.width / 4, c.height / 4, c.width / 2, c.height / 2);
      gl.clearColor(0.06, 0.73, 0.51, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };
    const seen = new ResizeObserver(draw);
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={box} style={{ width: "100%", height: "100%", overflow: "hidden" }}>
      <canvas ref={ref} style={{ display: "block" }} />
    </div>
  );
}
