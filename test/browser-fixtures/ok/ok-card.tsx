import { useState } from "react";

export const meta = {
  title: "Ok card",
  gesture: "press",
  tags: ["cell"],
  caption: "A card in plain HTML, with a style sheet, a canvas and an input.",
  author: "your-github-handle",
};

const css = `
.ok-card { width: 320px; max-width: 100%; box-sizing: border-box; padding: 8px 16px; border-radius: 20px; background: #fff; border: 1px solid #ddd; box-shadow: 0 12px 32px rgb(0 0 0 / .12); font: 500 16px/24px system-ui; color: #0b0b0c }
.ok-card::before { content: "Cell"; display: inline-block; padding: 2px 10px; border-radius: 99px; background: #10ba82; color: #fff; font-size: 13px }
.ok-card h3 { margin: 4px 0; font-size: 18px }
.ok-card .dot { animation: ok-beat 1s infinite alternate; transform-origin: center; transform-box: fill-box }
.ok-card .list { height: 24px; overflow: hidden; margin: 4px 0 }
.ok-card button { border: 0; border-radius: 12px; padding: 2px 16px; background: #0b0b0c; color: #fff; font: inherit }
.ok-card input { font: inherit; width: 100%; box-sizing: border-box; margin-bottom: 4px }
@keyframes ok-beat { to { transform: scale(1.5) } }
@media (prefers-reduced-motion: reduce) { .ok-card .dot { animation: none } }
`;

export default function OkCard() {
  const [n, setN] = useState(0);
  return (
    <div style={{ height: "100%", display: "grid", placeItems: "center" }} onPointerDown={() => setN((v) => v + 1)}>
      <style>{css}</style>
      <div className="ok-card">
        <h3>Mitosis {n}</h3>
        <svg width="120" height="40" style={{ display: "block" }}>
          <linearGradient id="ok-g">
            <stop stopColor="#10ba82" />
            <stop offset="1" stopColor="#3b82f6" />
          </linearGradient>
          <rect width="60" height="40" rx="8" fill="url(#ok-g)" />
          <circle className="dot" cx="95" cy="20" r="10" fill="#f59e0b" />
        </svg>
        <div className="list" ref={(e) => void (e && (e.scrollTop = 24))}>
          <div>hidden line</div>
          <div>second line</div>
          <div>third line</div>
        </div>
        <canvas
          width={60}
          height={20}
          ref={(c) => {
            const g = c?.getContext("2d");
            if (g) ((g.fillStyle = "#ef4444"), g.fillRect(0, 0, 60, 20));
          }}
        />
        <input defaultValue="typed value" />
        <button type="button">Divide</button>
      </div>
    </div>
  );
}
