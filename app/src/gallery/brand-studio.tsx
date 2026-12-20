// The post studio on /brand: the footer's band, tuned by a few settings, with the headline and the
// lockup on top, saved as an image or a 6 s video. The preview is the export itself, scaled down.
import { useEffect, useRef, useState } from "react";
import { mp4, type Sample } from "../frame/mp4.ts";
import { BAND_DEFAULTS, createBand, type Band } from "./foot-band.ts";
import { LOGO_PATH } from "./logo.tsx";

const LOOKS = {
  "White on black": { ground: "#000000", band: "#2b2b2b", ink: "#ffffff" },
  "Green on black": { ground: "#000000", band: "#10ba82", ink: "#ffffff" },
  "White on green": { ground: "#10ba82", band: "#0c9467", ink: "#ffffff" },
  "Black on white": { ground: "#ffffff", band: "#e6e6e6", ink: "#000000" },
} as const;
type Look = keyof typeof LOOKS;

const nextLook = (l: Look): Look => {
  const all = Object.keys(LOOKS) as Look[];
  return all[(all.indexOf(l) + 1) % all.length];
};

const FORMATS = { "16:9": [1600, 900], "1:1": [1080, 1080] } as const;
type Format = keyof typeof FORMATS;

type Settings = { look: Look; format: Format; variation: number; size: number; height: number; speed: number; headline: string };
const START: Settings = {
  look: "White on black",
  format: "16:9",
  variation: 0,
  size: 1,
  height: 0.4,
  speed: 1,
  headline: "Components about living things",
};

const FPS = 30;
const SECONDS = 6;

const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Variation 0 is the footer's band; every other one is a new draw of it. */
const seedOf = (v: number) => (v === 0 ? BAND_DEFAULTS.seed : 1414 + v * 7919);

function setBand(band: Band, s: Settings) {
  band.set({ seed: seedOf(s.variation), zoom: s.size, top: s.height, fade: false, ink: rgb(LOOKS[s.look].band) });
}

/** One picture of the post: the ground, the band, the headline at the top left, the lockup at the bottom left. */
function compose(ctx: CanvasRenderingContext2D, bandCanvas: HTMLCanvasElement, s: Settings) {
  const [W, H] = FORMATS[s.format];
  const look = LOOKS[s.look];
  const k = Math.min(W / 1200, H / 630);
  const pad = 72 * k;
  ctx.fillStyle = look.ground;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(bandCanvas, 0, 0, W, H);
  ctx.fillStyle = look.ink;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if (s.headline.trim()) {
    const size = 56 * k;
    ctx.font = `600 ${size}px "Inter biogl Titles", "Inter biogl", sans-serif`;
    let y = pad + size * 0.8;
    for (const line of wrap(ctx, s.headline.trim(), W * 0.55)) {
      ctx.fillText(line, pad, y);
      y += size * 1.15;
    }
  }
  const lh = 40 * k;
  const s0 = lh / 875;
  ctx.save();
  ctx.translate(pad - 92 * s0, H - pad - lh - 81 * s0);
  ctx.scale(s0, s0);
  ctx.fill(new Path2D(LOGO_PATH), "evenodd");
  ctx.restore();
  ctx.font = `600 ${36 * k}px "biogl Inter", "Inter biogl Titles", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillText("biogl", pad + lh * (837 / 875) + 12 * k, H - pad - lh / 2 - 2 * k);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

export function BrandStudio() {
  const [s, setS] = useState<Settings>(START);
  const [busy, setBusy] = useState<"" | "image" | "video">("");
  const [note, setNote] = useState("");
  const view = useRef<HTMLCanvasElement>(null);
  const live = useRef<{ band: Band; canvas: HTMLCanvasElement } | null>(null);
  const time = useRef(0);
  const settings = useRef(s);
  settings.current = s;
  const [W, H] = FORMATS[s.format];

  // the live preview: its own band, drawn at the export size while on screen
  useEffect(() => {
    const canvas = document.createElement("canvas");
    const band = createBand(canvas);
    const out = view.current;
    if (!band || !out) return;
    live.current = { band, canvas };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let prev = 0;
    let visible = false;
    const frame = (now: number) => {
      const cur = settings.current;
      time.current += prev ? Math.min(0.05, (now - prev) / 1000) * cur.speed : 0;
      prev = now;
      band.draw(time.current, cur.speed > 0);
      compose(out.getContext("2d")!, canvas, cur);
      raf = visible && !reduce ? requestAnimationFrame(frame) : 0;
    };
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        prev = 0;
        raf = requestAnimationFrame(frame);
      }
    });
    seen.observe(out);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      live.current = null;
    };
  }, []);

  useEffect(() => {
    const l = live.current;
    if (!l || !view.current) return;
    view.current.width = W;
    view.current.height = H;
    l.band.layout(W, H, 1);
    setBand(l.band, s);
    l.band.draw(time.current, false);
    compose(view.current.getContext("2d")!, l.canvas, s);
  }, [s, W, H]);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setNote("");
    setS((p) => ({ ...p, [key]: value }));
  };

  const save = (blob: Blob, ext: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `biogl-post.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const image = () => {
    setBusy("image");
    view.current!.toBlob((b) => {
      setBusy("");
      if (b) save(b, "png");
      setNote(b ? "Saved." : "The image could not be made.");
    }, "image/png");
  };

  const video = async () => {
    setBusy("video");
    setNote("");
    try {
      const blob = await renderVideo(s);
      save(blob, blob.type === "video/mp4" ? "mp4" : "webm");
      setNote("Saved.");
    } catch (e) {
      setNote((e as Error).message);
    }
    setBusy("");
  };

  return (
    <div className="studio">
      <label className="row row-text studio-headline">
        <span>headline</span>
        <input value={s.headline} maxLength={60} onChange={(e) => set("headline", e.currentTarget.value)} placeholder="None" />
      </label>
      <div className="studio-stage">
        <canvas
          ref={view}
          width={W}
          height={H}
          style={{ aspectRatio: `${W} / ${H}` }}
          aria-label="The post, as it will be saved"
          role="img"
        />
      </div>
      <div className="studio-side">
        <div className="studio-rows">
          <button type="button" className="row row-switch" onClick={() => set("look", nextLook(s.look))}>
            <span>colors</span>
            <span className="row-color">
              <span
                className="row-swatch"
                style={{ background: `linear-gradient(135deg, ${LOOKS[s.look].ground} 50%, ${LOOKS[s.look].band} 50%)` }}
              />
              {s.look}
            </span>
          </button>
          <Choice name="format" value={s.format} options={Object.keys(FORMATS)} onChange={(v) => set("format", v as Format)} />
          <Slider name="variation" value={s.variation} min={0} max={50} step={1} onChange={(v) => set("variation", v)} />
          <Slider name="size" value={s.size} min={0.5} max={2} step={0.05} onChange={(v) => set("size", v)} />
          <Slider name="height" value={s.height} min={0.1} max={0.8} step={0.01} onChange={(v) => set("height", v)} />
          <Slider name="speed" value={s.speed} min={0} max={3} step={0.1} onChange={(v) => set("speed", v)} />
        </div>
        <div className="studio-actions">
          <span className="share-saved">{busy === "video" ? "Making the video…" : note}</span>
          <button type="button" className="sheet-copy sheet-copy-alt" disabled={!!busy} onClick={image}>
            Image
          </button>
          <button type="button" className="sheet-copy sheet-copy-prompt" disabled={!!busy} onClick={() => void video()}>
            Video
          </button>
        </div>
      </div>
    </div>
  );
}

function Choice({ name, value, options, onChange }: { name: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="row">
      <span>{name}</span>
      <span className="row-select">
        {value}
        <select value={value} onChange={(e) => onChange(e.currentTarget.value)}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </span>
    </label>
  );
}

function Slider({
  name,
  value,
  min,
  max,
  step,
  onChange,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="row row-range" style={{ "--fill": `${fill}%` } as React.CSSProperties}>
      <span>{name}</span>
      <output>{value}</output>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      />
    </label>
  );
}

/** 6 s of the post from the band's first state: H.264 by WebCodecs where it exists, faster than real time; else recorded. */
async function renderVideo(s: Settings): Promise<Blob> {
  const [W, H] = FORMATS[s.format];
  const bandCanvas = document.createElement("canvas");
  const band = createBand(bandCanvas);
  if (!band) throw new Error("This browser has no WebGL2.");
  band.layout(W, H, 1);
  setBand(band, s);
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const ctx = out.getContext("2d")!;
  const frames = SECONDS * FPS;
  const at = (k: number) => {
    band.draw((k / FPS) * s.speed, s.speed > 0);
    compose(ctx, bandCanvas, s);
  };

  const codec = "VideoEncoder" in window ? await firstCodec(W, H) : null;
  if (!codec) return recordVideo(out, at, frames);

  const samples: Sample[] = [];
  let avcC: Uint8Array | null = null;
  let failed: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const desc = meta?.decoderConfig?.description;
      if (desc && !avcC) avcC = new Uint8Array(desc instanceof ArrayBuffer ? desc : (desc as ArrayBufferView).buffer.slice(0));
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === "key" });
    },
    error: (e) => (failed = e),
  });
  encoder.configure({ codec, width: W, height: H, bitrate: 8_000_000, framerate: FPS, avc: { format: "avc" } });
  try {
    for (let k = 0; k < frames; k++) {
      at(k);
      const frame = new VideoFrame(out, { timestamp: Math.round((k * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(frame, { keyFrame: k % (FPS * 2) === 0 });
      frame.close();
      if (encoder.encodeQueueSize > 4) await new Promise((r) => encoder.addEventListener("dequeue", r, { once: true }));
      if (failed) throw failed;
    }
    await encoder.flush();
  } finally {
    encoder.close();
  }
  if (failed) throw failed;
  if (!avcC) throw new Error("The encoder gave no H.264 description.");
  return mp4(samples, avcC, W, H, FPS);
}

async function firstCodec(width: number, height: number): Promise<string | null> {
  for (const codec of ["avc1.42E028", "avc1.42002A", "avc1.4D0028", "avc1.640028"]) {
    const { supported } = await VideoEncoder.isConfigSupported({ codec, width, height }).catch(() => ({ supported: false }));
    if (supported) return codec;
  }
  return null;
}

async function recordVideo(out: HTMLCanvasElement, at: (k: number) => void, frames: number): Promise<Blob> {
  const type = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
  if (!type) throw new Error("This browser cannot make a video.");
  const recorder = new MediaRecorder(out.captureStream(FPS), { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = new Promise<void>((done) => (recorder.onstop = () => done()));
  at(0);
  recorder.start();
  const start = performance.now();
  for (let k = 0; k < frames;) {
    await new Promise((r) => requestAnimationFrame(r));
    k = Math.floor(((performance.now() - start) / 1000) * FPS);
    at(Math.min(k, frames - 1));
  }
  recorder.stop();
  await stopped;
  return new Blob(parts, { type: type.split(";")[0] });
}
