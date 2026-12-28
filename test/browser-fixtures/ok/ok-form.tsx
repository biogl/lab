import { useState } from "react";

// Its demo writes in the field and submits it: a hand that types nothing makes it throw.
export const meta = {
  title: "Ok form",
  gesture: "press",
  tags: ["cell"],
  caption: "A field and the button that submits it.",
  author: "your-github-handle",
};
export const scene = { width: 300, height: 200 };
export const demo = [
  ["click", 0.35, 0.5],
  ["wait", 100],
  ["type", "cell", 300],
  ["wait", 100],
  ["click", 0.85, 0.5],
  ["wait", 400],
];

export default function OkForm() {
  const [sent, setSent] = useState("");
  return (
    <div style={{ height: "100%", display: "grid", placeItems: "center" }}>
      <form
        style={{ display: "flex", width: 260, height: 64, padding: 8, boxSizing: "border-box", background: sent ? "#c0392b" : "#3b82f6" }}
        onSubmit={(e) => {
          e.preventDefault();
          const { value } = e.currentTarget.elements.namedItem("word") as HTMLInputElement;
          if (!value) throw new Error("submitted empty");
          setSent(value);
        }}
      >
        <input name="word" aria-label="Word" style={{ width: 160, fontSize: 16 }} />
        <button style={{ flex: 1 }}>{sent || "Send"}</button>
      </form>
    </div>
  );
}
