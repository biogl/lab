export const meta = {
  title: "Cell",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A cell that breathes.",
  author: { name: "Ada Lovelace", url: "https://example.com/ada", avatar: "https://example.com/ada.png" },
}

export default function Cell() {
  return <svg viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="50" r="30" /></svg>
}
