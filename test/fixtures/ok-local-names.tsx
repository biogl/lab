export const meta = {
  title: "Cell",
  gesture: "idle",
  type: "loader",
  tags: ["dna"],
  caption: "A cell that breathes.",
  author: "pieetie",
}

// Everyday names that are also browser globals, declared here: they are the file's own.
const frames = 60
type Run = { done: Function }

export default function Cell() {
  const measure = (el: Element) => {
    const { top, left } = el.getBoundingClientRect()
    return top + left + frames
  }
  const wide = typeof window !== "undefined" && window.innerWidth > 600
  const run: Run = { done: () => measure }
  return <svg viewBox="0 0 100 100" width="100%" height="100%" data-wide={wide} data-run={typeof run}><circle cx="50" cy="50" r="30" /></svg>
}
