export const meta = {
  title: "Bad touch",
  gesture: "idle",
  tags: ["dna"],
  caption: "A square that keeps every finger, so the page never scrolls.",
  author: "your-github-handle",
};

export default function BadTouch() {
  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%" style={{ touchAction: "none" }}>
      <rect x="60" y="60" width="80" height="80" fill="#10b981" />
    </svg>
  );
}
