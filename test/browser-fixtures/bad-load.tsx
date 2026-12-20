if (Date.now() > 0) throw new Error("broken at load");

export const meta = {
  title: "Bad load",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A file that throws as soon as it is loaded.",
  author: "your-github-handle",
};

export default function BadLoad() {
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%">
      <rect x="60" y="60" width="80" height="80" fill="#10b981" />
    </svg>
  );
}
