// A share card of the running component: the scene on its ground, the biogl symbol and name in one
// corner, the component's title in the other. 1600 × 900, the size X shows without a crop.
// The gallery asks for it by postMessage; the frame draws it, so it works across origins.
//
// The video plays the component's demo once, with the values set on the page: the hand goes slowly, so
// that each gesture can be followed, and the end fades into the start, so that it loops like a GIF.
// Where WebCodecs exists the clock is held, each frame steps it by 1/30 s, and the frames go straight
// to the H.264 encoder. Elsewhere it is recorded in real time.
import { GROUNDS, type Ground } from "../../../contract/meta.ts";
import { LOGO_PATH } from "../gallery/logo.tsx";
import { holdClock, releaseClock, stepClock } from "./clock.ts";
import { demoPlayer } from "./demo-player.ts";
import { mp4, type Sample } from "./mp4.ts";
import { snapshot } from "./snapshot.ts";

export const CARD = { width: 1600, height: 900, pad: 64, foot: 96 } as const;
/** The size the frame must have to hold the largest scene at 1:1; a smaller one is enlarged. */
export const STAGE = { width: CARD.width - 2 * CARD.pad, height: CARD.height - 2 * CARD.pad - CARD.foot } as const;

export type CaptureKind = "image" | "video";
export type { Ground };
export { GROUNDS };
export type CaptureOptions = {
  title: string;
  ground: Ground;
  demo?: unknown[][];
  /** How long the video is when there is no demo. */
  ms: number;
  /** How many times slower than written the demo is played. */
  pace?: number;
  /** Pictures per second. */
  fps?: number;
  restart: () => void;
  /** Hears how far the video is, from 0 to 1. */
  onProgress?: (part: number) => void;
};
/** A part of the scene, in px. */
type Box = { x: number; y: number; width: number; height: number };

const ACCENT = "#10ba82";
const FPS = 30;
/** How much the card enlarges a component, at most. */
const MAX_SCALE = 3;
const PACE = 2.5;
/** The still moments around the demo, and the fade back to the start, in ms. */
const LEAD = 500;
const TAIL = 900;
const FADE = 500;
/** Before an image, how far time runs ahead for an entrance to end, and how long that may really take, in ms. */
const ENTRANCE = 8000;
const PATIENCE = 1000;
/** The pictures of the first look at a demo, the one that measures it. */
const LOOKS = 40;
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
    const time = holdTime();
    try {
      const start = Date.now();
      // what never rests is taken on its way
      for (let t = 0; t < ENTRANCE && Date.now() - start < PATIENCE; t += 1000 / FPS) await time.step(t, () => false);
      box = await drawn(scene);
      await draw();
    } finally {
      time.release();
    }
    return new Promise((done, fail) => out.toBlob((b) => (b ? done(b) : fail(new Error("No image."))), "image/png"));
  }

  const again = () => {
    o.restart();
    return new Promise((done) => setTimeout(done, 400));
  };
  // The demo is played once to know all the room it takes, entrance included, then again from the start.
  await again();
  const first = slowly(o);
  const fps = o.fps ?? FPS;
  box = await room(scene, first.hand, first.ms, fps);
  await again();
  const { hand, ms } = slowly(o);
  const opening = document.createElement("canvas");
  opening.width = CARD.width;
  opening.height = CARD.height;
  const picture = async (t: number) => {
    o.onProgress?.(t / ms);
    await draw();
    if (t === 0) opening.getContext("2d")!.drawImage(out, 0, 0);
    ctx.globalAlpha = Math.max(0, 1 - (ms - 1000 / fps - t) / FADE);
    ctx.drawImage(opening, 0, 0);
    ctx.globalAlpha = 1;
  };
  if ("VideoEncoder" in window) {
    const codec = await firstCodec();
    if (codec) return fastVideo(out, picture, hand, ms, fps, codec);
  }
  return realTimeVideo(out, picture, hand, ms, fps);
}

/** Moves the demo to a time of the video, and says whether the hand did something. */
type Hand = (t: number) => boolean;

/** The demo played once, slowly, between two still moments. */
function slowly({ demo, ms, pace = PACE }: CaptureOptions): { hand: Hand; ms: number } {
  const player = demoPlayer(demo);
  if (!player) return { hand: () => false, ms };
  const last = player.length - 0.001; // one step more would start it again
  return {
    hand: (t) => t >= LEAD && player.advance(Math.min(last, (t - LEAD) / pace)),
    ms: LEAD + player.length * pace + TAIL,
  };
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
  draw: (t: number) => Promise<void>,
  hand: Hand,
  ms: number,
  fps: number,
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
  const config: VideoEncoderConfig = {
    codec,
    width: CARD.width,
    height: CARD.height,
    bitrate: 8_000_000,
    framerate: fps,
    avc: { format: "avc" },
  };
  const fast: VideoEncoderConfig = { ...config, hardwareAcceleration: "prefer-hardware" };
  const { supported } = await VideoEncoder.isConfigSupported(fast).catch(() => ({ supported: false }));
  encoder.configure(supported ? fast : config);

  const frames = Math.round((ms / 1000) * fps);
  const time = holdTime();
  let quiet = 0;
  try {
    for (let k = 0; k < frames; k++) {
      const t = (k * 1000) / fps;
      const moved = await time.step(t, hand);
      // while nothing moves the last picture is still true, except under the fade
      quiet = moved ? 0 : quiet + 1;
      if (k < 2 || quiet < 3 || t > ms - FADE - 1000 / fps) await draw(t);
      const frame = new VideoFrame(out, { timestamp: Math.round((k * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: k % (fps * 2) === 0 });
      frame.close();
      if (encoder.encodeQueueSize > 4) await new Promise((r) => encoder.addEventListener("dequeue", r, { once: true }));
      if (failed) throw failed;
    }
    await encoder.flush();
  } finally {
    time.release();
    encoder.close();
  }
  if (failed) throw failed;
  if (!avcC) throw new Error("The encoder gave no H.264 description.");
  return mp4(samples, avcC, CARD.width, CARD.height, fps);
}

async function realTimeVideo(
  out: HTMLCanvasElement,
  draw: (t: number) => Promise<void>,
  hand: Hand,
  ms: number,
  fps: number,
): Promise<Blob> {
  const type = MOTION.find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error("This browser cannot record video.");
  const recorder = new MediaRecorder(out.captureStream(fps), { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = new Promise<void>((done) => (recorder.onstop = () => done()));
  await draw(0);
  recorder.start();
  const start = performance.now();
  for (let t = 0; t < ms; t = performance.now() - start) {
    hand(t);
    await draw(t || 1);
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
  const svgs = [...document.querySelectorAll("svg")]
    .filter((s) => s.querySelector("animate, animateMotion, animateTransform, set"))
    .map((s) => ({ s, at: s.getCurrentTime(), paused: s.animationsPaused() }));
  let changed = false;
  const watch = new MutationObserver(() => (changed = true));
  watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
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
    /** Goes to a time of the video, and says whether something may have moved on the way. */
    async step(t: number, hand: Hand): Promise<boolean> {
      now = t;
      changed = false;
      let moved = svgs.length > 0 || [...css.values()].some((a) => a.playing);
      if (stepClock(t0 + t)) moved = true;
      for (const [a, { from }] of css) {
        if (a.playState === "idle") css.delete(a);
        else if (t - from < Number(a.effect?.getComputedTiming().endTime ?? 0)) a.currentTime = t - from;
        else {
          a.finish();
          css.delete(a);
        }
      }
      for (const { s, at } of svgs) s.setCurrentTime(at + t / 1000);
      if (hand(t)) moved = true;
      await settle();
      join();
      return moved || changed;
    },
    release() {
      watch.disconnect();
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
async function room(scene: HTMLElement, hand: Hand, ms: number, fps: number): Promise<Box | null> {
  const time = holdTime();
  const frames = Math.round((ms / 1000) * fps);
  const every = Math.max(1, Math.round(frames / LOOKS));
  let all: Box | null = null;
  let moved = true;
  try {
    for (let k = 0; k < frames; k++) {
      if (await time.step((k * 1000) / fps, hand)) moved = true;
      if (k % every || !moved) continue;
      moved = false;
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
