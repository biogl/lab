export const meta = {
  title: "Bad tall",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A column that ignores the height of its parent.",
  author: "your-github-handle",
};

export default function BadTall() {
  return <div style={{ width: "100%", height: 1200, background: "#10b981" }} />;
}
