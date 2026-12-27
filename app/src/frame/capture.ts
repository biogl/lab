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
/** The size the frame must have to hold the largest scene at 1:1; a smaller one is enlarged. */
export const STAGE = { width: CARD.width - 2 * CARD.pad, height: CARD.height - 2 * CARD.pad - CARD.foot } as const;

export type CaptureKind = "image" | "video";
export type { Ground };
export { GROUNDS };
export type CaptureOptions = { title: string; ground: Ground; demo?: unknown[][]; ms: number; restart: () => void };
/** A part of the scene, in px. */
type Box = { x: number; y: number; width: number; height: number };

const ACCENT = "#10ba82";
const FPS = 30;
/** How much the card enlarges a component, at most. */
const MAX_SCALE = 3;
/** The pictures per second of the first look at a demo, the one that measures it. */
const LOOKS = 5;
const CODECS = ["avc1.42E028", "avc1.42002A", "avc1.4D0028", "avc1.640028"];
const MOTION = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];

export async function capture(kind: CaptureKind, o: CaptureOptions): Promise<Blob> {
  const scene = document.querySelector<HTMLElement>(".scene");
  if (!scene) throw new Error("Nothing to capture.");
  const out = document.createElement("canvas");
  out.width = CARD.width;
  out.height = CARD.height;
  const ctx = out.getContext("2d")!;
  let box: Box | null = null;
  const draw = async () => {
    ctx.fillStyle = GROUNDS[o.ground].bg;
    ctx.fillRect(0, 0, CARD.width, CARD.height);
    await drawScene(ctx, scene, box);
    drawFoot(ctx, o);
  };

  if (kind === "image") {
    box = await drawn(scene);
    await draw();
    return new Promise((done, fail) => out.toBlob((b) => (b ? done(b) : fail(new Error("No image."))), "image/png"));
  }

  // The demo is played once to know all the room it takes, then again from the start.
  box = await room(scene, demoPlayer(o.demo), o.ms);
  o.restart();
  await new Promise((done) => setTimeout(done, 400));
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
      undo.join();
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
  let now = 0;
  const css = new Map<Animation, { from: number; playing: boolean }>();
  // What starts on the way (a transition, after a click) is held too, from its own start.
  const join = () => {
    for (const a of document.getAnimations()) {
      if (css.has(a) || a.playState === "finished") continue;
      const fresh = now > 0;
      css.set(a, { from: now - (fresh ? 0 : Number(a.currentTime ?? 0)), playing: a.playState === "running" });
      a.pause();
      if (fresh) a.currentTime = 0;
    }
  };
  join();
  const svgs = [...document.querySelectorAll("svg")].map((s) => ({ s, at: s.getCurrentTime(), paused: s.animationsPaused() }));
  svgs.forEach(({ s }) => s.pauseAnimations());
  const capture = Element.prototype.setPointerCapture;
  const release = Element.prototype.releasePointerCapture;
  // the demo's pointer is not a real one, and capturing it would throw
  Element.prototype.setPointerCapture = function () {};
  Element.prototype.releasePointerCapture = function () {};
  // a copy button answers as it does for a hand, and what the visitor has copied stays
  const copied = async () => {};
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copied, write: copied } });
  return {
    step(t: number) {
      now = t;
      stepClock(t0 + t);
      for (const [a, { from }] of css) {
        if (a.playState === "idle") css.delete(a);
        else if (t - from < Number(a.effect?.getComputedTiming().endTime ?? 0)) a.currentTime = t - from;
        else {
          a.finish();
          css.delete(a);
        }
      }
      for (const { s, at } of svgs) s.setCurrentTime(at + t / 1000);
    },
    join,
    release() {
      releaseClock();
      css.forEach(({ playing }, a) => playing && a.play());
      svgs.forEach(({ s, paused }) => !paused && s.unpauseAnimations());
      Element.prototype.setPointerCapture = capture;
      Element.prototype.releasePointerCapture = release;
      delete (navigator as { clipboard?: Clipboard }).clipboard;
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

/** The part of the scene that shows something, or null when nothing does. */
async function drawn(scene: HTMLElement): Promise<Box | null> {
  const { image, width, height } = await snapshot(scene, 1);
  if (!width || !height) return null;
  const c = document.createElement("canvas");
  c.width = Math.ceil(width);
  c.height = Math.ceil(height);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(image, 0, 0, width, height);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let [left, top, right, bottom] = [c.width, c.height, 0, 0];
  for (let i = 3, n = 0; i < data.length; i += 4, n++) {
    if (data[i] < 16) continue;
    const x = n % c.width;
    const y = Math.floor(n / c.width);
    if (x < left) left = x;
    if (x >= right) right = x + 1;
    if (y < top) top = y;
    if (y >= bottom) bottom = y + 1;
  }
  return right ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}

/** The part of the scene the component takes over its whole demo. */
async function room(scene: HTMLElement, demo: DemoPlayer | null, ms: number): Promise<Box | null> {
  const time = holdTime();
  let all: Box | null = null;
  try {
    for (let k = 0; k < (ms * FPS) / 1000; k++) {
      const t = (k * 1000) / FPS;
      time.step(t);
      demo?.advance(t);
      await settle();
      time.join();
      if (k % (FPS / LOOKS)) continue;
      const box = await drawn(scene);
      if (!box || !all) {
        all ??= box;
        continue;
      }
      const x = Math.min(all.x, box.x);
      const y = Math.min(all.y, box.y);
      const right = Math.max(all.x + all.width, box.x + box.width);
      const bottom = Math.max(all.y + all.height, box.y + box.height);
      all = { x, y, width: right - x, height: bottom - y };
    }
  } finally {
    time.release();
  }
  return all;
}

/** What the scene shows, in the middle of the stage of the card and as large as it can be. */
async function drawScene(ctx: CanvasRenderingContext2D, scene: HTMLElement, part: Box | null) {
  const { width, height } = scene.getBoundingClientRect();
  if (!width || !height) throw new Error("The component has no size.");
  const box = part ?? { x: 0, y: 0, width, height };
  const scale = Math.min(MAX_SCALE, STAGE.width / box.width, STAGE.height / box.height);
  const picture = await snapshot(scene, scale);
  const x = CARD.pad + (STAGE.width - box.width * scale) / 2 - box.x * scale;
  const y = CARD.pad + (STAGE.height - box.height * scale) / 2 - box.y * scale;
  ctx.drawImage(picture.image, x, y, picture.width * scale, picture.height * scale);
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
