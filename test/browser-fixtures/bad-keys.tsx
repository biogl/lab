export const meta = {
  title: "Bad keys",
  gesture: "idle",
  tags: ["dna"],
  keys: { ArrowRight: "next" },
  caption: "A square that promises a key and never listens to it.",
  author: "your-github-handle",
};

export default function BadKeys() {
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%">
      <rect x="60" y="60" width="80" height="80" fill="#10b981" />
    </svg>
  );
}
