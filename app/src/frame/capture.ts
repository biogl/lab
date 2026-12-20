// A share card of the running component: the scene on its ground, the biogl symbol and name in one
// corner, the component's title in the other. 1600 × 900, the size X shows without a crop.
// The gallery asks for it by postMessage; the frame draws it, so it works across origins.
//
// The video plays the component's demo with the values set on the page. Where WebCodecs exists it
// is rendered faster than real time: the clock is held, each frame steps it by 1/30 s, and the
// frames go straight to the H.264 encoder. Elsewhere it is recorded in real time.
import { GROUNDS, type Ground } from "../../../contract/meta.ts";
import { LOGO_PATH } from "../gallery/logo.tsx";
import { holdClock, releaseClock, stepClock } from "./clock.ts";
import { demoPlayer, type DemoPlayer } from "./demo-player.ts";
import { mp4, type Sample } from "./mp4.ts";
import { snapshot } from "./snapshot.ts";

export const CARD = { width: 1600, height: 900, pad: 64, foot: 96 } as const;
/** The size the frame must have so the scene fills the card's stage at 1:1. */
export const STAGE = { width: CARD.width - 2 * CARD.pad, height: CARD.height - 2 * CARD.pad - CARD.foot } as const;

export type CaptureKind = "image" | "video";
export type { Ground };
export { GROUNDS };
export type CaptureOptions = { title: string; ground: Ground; demo?: unknown[][]; ms: number };

const ACCENT = "#10ba82";
const FPS = 30;
const CODECS = ["avc1.42E028", "avc1.42002A", "avc1.4D0028", "avc1.640028"];
const MOTION = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];

export async function capture(kind: CaptureKind, o: CaptureOptions): Promise<Blob> {
  const scene = document.querySelector<HTMLElement>(".scene");
  if (!scene) throw new Error("Nothing to capture.");
  const out = document.createElement("canvas");
  out.width = CARD.width;
  out.height = CARD.height;
  const ctx = out.getContext("2d")!;
  const draw = async () => {
    ctx.fillStyle = GROUNDS[o.ground].bg;
    ctx.fillRect(0, 0, CARD.width, CARD.height);
    await drawScene(ctx, scene);
    drawFoot(ctx, o);
  };

  if (kind === "image") {
    await draw();
    return new Promise((done, fail) => out.toBlob((b) => (b ? done(b) : fail(new Error("No image."))), "image/png"));
  }

  const demo = demoPlayer(o.demo);
  if ("VideoEncoder" in window) {
    const codec = await firstCodec();
    if (codec) return fastVideo(out, draw, demo, o.ms, codec);
  }
  return realTimeVideo(out, draw, demo, o.ms);
}

async function firstCodec(): Promise<string | null> {
  for (const codec of CODECS) {
    const { supported } = await VideoEncoder.isConfigSupported({ codec, width: CARD.width, height: CARD.height }).catch(() => ({
      supported: false,
    }));
    if (supported) return codec;
  }
  return null;
}

async function fastVideo(
  out: HTMLCanvasElement,
  draw: () => Promise<void>,
  demo: DemoPlayer | null,
  ms: number,
  codec: string,
): Promise<Blob> {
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
  encoder.configure({ codec, width: CARD.width, height: CARD.height, bitrate: 8_000_000, framerate: FPS, avc: { format: "avc" } });

  const frames = Math.round((ms / 1000) * FPS);
  const undo = holdTime();
  try {
    for (let k = 0; k < frames; k++) {
      const t = (k * 1000) / FPS;
      undo.step(t);
      demo?.advance(t);
      await settle();
      await draw();
      const frame = new VideoFrame(out, { timestamp: Math.round((k * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(frame, { keyFrame: k % (FPS * 2) === 0 });
      frame.close();
      if (encoder.encodeQueueSize > 4) await new Promise((r) => encoder.addEventListener("dequeue", r, { once: true }));
      if (failed) throw failed;
    }
    await encoder.flush();
  } finally {
    undo.release();
    encoder.close();
  }
  if (failed) throw failed;
  if (!avcC) throw new Error("The encoder gave no H.264 description.");
  return mp4(samples, avcC, CARD.width, CARD.height, FPS);
}

async function realTimeVideo(out: HTMLCanvasElement, draw: () => Promise<void>, demo: DemoPlayer | null, ms: number): Promise<Blob> {
  const type = MOTION.find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error("This browser cannot record video.");
  const recorder = new MediaRecorder(out.captureStream(FPS), { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = new Promise<void>((done) => (recorder.onstop = () => done()));
  await draw();
  recorder.start();
  const start = performance.now();
  while (performance.now() - start < ms) {
    demo?.advance(performance.now() - start);
    await draw();
    await new Promise((r) => requestAnimationFrame(r));
  }
  recorder.stop();
  await stopped;
  return new Blob(parts, { type: type.split(";")[0] });
}

/** Holds JS time, CSS animations and SVG animations together, and moves them as one. */
function holdTime() {
  const t0 = holdClock();
  const css = document.getAnimations().map((a) => ({ a, at: Number(a.currentTime ?? 0), playing: a.playState === "running" }));
  css.forEach(({ a }) => a.pause());
  const svgs = [...document.querySelectorAll("svg")].map((s) => ({ s, at: s.getCurrentTime(), paused: s.animationsPaused() }));
  svgs.forEach(({ s }) => s.pauseAnimations());
  const capture = Element.prototype.setPointerCapture;
  const release = Element.prototype.releasePointerCapture;
  // the demo's pointer is not a real one, and capturing it would throw
  Element.prototype.setPointerCapture = function () {};
  Element.prototype.releasePointerCapture = function () {};
  return {
    step(t: number) {
      stepClock(t0 + t);
      for (const { a, at } of css) a.currentTime = at + t;
      for (const { s, at } of svgs) s.setCurrentTime(at + t / 1000);
    },
    release() {
      releaseClock();
      css.forEach(({ a, playing }) => playing && a.play());
      svgs.forEach(({ s, paused }) => !paused && s.unpauseAnimations());
      Element.prototype.setPointerCapture = capture;
      Element.prototype.releasePointerCapture = release;
    },
  };
}

/** Waits until React has rendered what the last frame callbacks set. */
function settle(): Promise<void> {
  return new Promise((done) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => done();
    channel.port2.postMessage(null);
  });
}

/** What the scene shows, fitted into the stage of the card. */
async function drawScene(ctx: CanvasRenderingContext2D, scene: HTMLElement) {
  const { image, width, height } = await snapshot(scene);
  if (!width || !height) throw new Error("The component has no size.");
  const scale = Math.min(STAGE.width / width, STAGE.height / height);
  const w = width * scale;
  const h = height * scale;
  ctx.drawImage(image, CARD.pad + (STAGE.width - w) / 2, CARD.pad + (STAGE.height - h) / 2, w, h);
}

/** The symbol and "biogl" on the left, the title on the right, on one line. */
function drawFoot(ctx: CanvasRenderingContext2D, o: CaptureOptions) {
  const g = GROUNDS[o.ground];
  const size = 40;
  const s = size / 875;
  const top = CARD.height - CARD.pad - size;
  ctx.save();
  ctx.translate(CARD.pad - 92 * s, top - 81 * s);
  ctx.scale(s, s);
  ctx.fillStyle = ACCENT;
  ctx.fill(new Path2D(LOGO_PATH), "evenodd");
  ctx.restore();

  const mid = top + size / 2;
  ctx.textBaseline = "middle";
  ctx.font = "600 32px Inter, system-ui, sans-serif";
  ctx.fillStyle = g.ink;
  ctx.textAlign = "left";
  ctx.fillText("biogl", CARD.pad + size * (837 / 875) + 16, mid);
  ctx.font = "500 28px Inter, system-ui, sans-serif";
  ctx.fillStyle = g.muted;
  ctx.textAlign = "right";
  ctx.fillText(o.title, CARD.width - CARD.pad, mid);
}
