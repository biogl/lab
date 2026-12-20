export const meta = {
  title: "Bad share",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A drawing that cannot be turned into an image.",
  author: "your-github-handle",
};

export default function BadShare() {
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%">
      <rect x="60" y="60" width="80" height="80" fill="#10b981" />
      <text>{"\u0001"}</text>
    </svg>
  );
}
