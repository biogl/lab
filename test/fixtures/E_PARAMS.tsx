import { useEffect, useRef, useState, type PointerEvent } from "react"

export const meta = {
  title: "Helix unzip",
  gesture: "drag",
  type: "loader",
  tags: ["dna"],
  caption: "The double helix opens base pair by base pair, like a zipper.",
  author: "pieetie",
  keys: { ArrowRight: "unzip", ArrowLeft: "zip" },
}

export const facts = { bpPerTurn: 10.5 }

export const params = {
  pairs: { value: 32, min: 16, max: 48, step: 1 },
  a: { value: 1, min: 0, max: 2 },
  b: { value: 1, min: 0, max: 2 },
  c: { value: 1, min: 0, max: 2 },
  d: { value: 1, min: 0, max: 2 },
  e: { value: 1, min: 0, max: 2 },
  f: { value: 1, min: 0, max: 2 },
  g: { value: 1, min: 0, max: 2 },
  h: { value: 1, min: 0, max: 2 },
}

export const demo = [
  ["move", 0.15, 0.5],
  ["down"],
  ["move", 0.85, 0.5, 1600],
  ["up"],
  ["wait", 800],
]

const W = 800
const H = 400
const AMP = 70
const BASES = ["#3b82f6", "#f59e0b", "#10b981", "#ef4444"]

type Rung = { x: number; y1: number; y2: number; depth: number; opened: boolean; color: string }

export default function HelixUnzip({ pairs = 32 }: { pairs?: number }) {
  const [open, setOpen] = useState(0)
  const [time, setTime] = useState(0)
  const svg = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (still) return
    let frame = 0
    const tick = (t: number) => {
      setTime(t / 1000)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setOpen((o) => Math.min(1, o + 0.1))
      if (e.key === "ArrowLeft") setOpen((o) => Math.max(0, o - 0.1))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const toOpen = (e: PointerEvent<SVGSVGElement>) => {
    const box = svg.current!.getBoundingClientRect()
    setOpen(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)))
  }

  const step = (W - 80) / (pairs - 1)
  const turn = (Math.PI * 2) / facts.bpPerTurn
  const rungs: Rung[] = Array.from({ length: pairs }, (_, i) => {
    const x = 40 + i * step
    const phase = i * turn + time * 0.8
    const opened = i / (pairs - 1) < open
    const spread = opened ? 1.9 : 1
    const y1 = H / 2 + Math.sin(phase) * AMP * spread
    const y2 = H / 2 - Math.sin(phase) * AMP * spread
    const depth = (Math.cos(phase) + 1) / 2
    return { x, y1, y2, depth, opened, color: BASES[i % 4] }
  })

  const strand = (key: "y1" | "y2") => rungs.map((r, i) => `${i === 0 ? "M" : "L"}${r.x},${r[key]}`).join(" ")

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      height="100%"
      style={{ cursor: "ew-resize", display: "block" }}
      onPointerDown={(e) => {
        dragging.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        toOpen(e)
      }}
      onPointerMove={(e) => dragging.current && toOpen(e)}
      onPointerUp={() => (dragging.current = false)}
    >
      {rungs.map((r, i) =>
        r.opened ? null : (
          <line key={i} x1={r.x} y1={r.y1} x2={r.x} y2={r.y2} stroke={r.color} strokeWidth={4} strokeOpacity={0.35 + r.depth * 0.6} strokeLinecap="round" />
        ),
      )}
      <path d={strand("y1")} fill="none" stroke="#111" strokeWidth={3} strokeLinejoin="round" />
      <path d={strand("y2")} fill="none" stroke="#111" strokeWidth={3} strokeLinejoin="round" strokeOpacity={0.55} />
    </svg>
  )
}
