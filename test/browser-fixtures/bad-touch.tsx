export const meta = {
  title: "Bad touch",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A square that gives the finger back to the page.",
  author: "your-github-handle",
};

export default function BadTouch() {
  return (
    <>
      <svg viewBox="0 0 200 200" width="100%" height="100%">
        <rect x="60" y="60" width="80" height="80" fill="#10b981" />
      </svg>
      <style>{".scene { touch-action: auto !important }"}</style>
    </>
  );
}
