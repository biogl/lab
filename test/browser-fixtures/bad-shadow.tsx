import { useEffect, useRef } from "react";

export const meta = {
  title: "Bad shadow",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A square inside a shadow root, which the share image cannot see.",
  author: "your-github-handle",
};

export default function BadShadow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current!.shadowRoot ?? ref.current!.attachShadow({ mode: "open" });
    root.innerHTML = '<div style="width:100px;height:100px;background:#10b981"></div>';
  }, []);
  return <div ref={ref} />;
}
