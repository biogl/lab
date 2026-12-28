// The share popup: makes an image or a short video of the component (the frame draws it), shows it,
// and offers to post it on X or to save it. Where the browser can share files (phones, Safari),
// "Post on X" hands the file to the system sheet; elsewhere it saves the file and opens a post.
import { useEffect, useRef, useState } from "react";
import { GROUNDS, STAGE, type CaptureKind, type Ground } from "../frame/capture.ts";
import { componentUrl } from "../../../contract/site.ts";
import { frameSandbox } from "./frame-url.ts";
import { Close, XLogo } from "./icons.tsx";

type Made = { kind: CaptureKind; blob: Blob; url: string };
type State = { step: "making"; kind: CaptureKind } | { step: "ready"; made: Made } | { step: "failed"; message: string };

export function ShareDialog({
  name,
  title,
  src,
  ground,
  onClose,
}: {
  name: string;
  title: string;
  src: string;
  ground: Ground;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const made = useRef<Partial<Record<CaptureKind, Made>>>({});
  const asked = useRef(new Set<CaptureKind>());
  const failed = useRef<Partial<Record<CaptureKind, string>>>({});
  const [kind, setKind] = useState<CaptureKind>("image");
  const [state, setState] = useState<State>({ step: "making", kind: "image" });
  const [percent, setPercent] = useState(0);
  const [saved, setSaved] = useState("");
  const url = componentUrl(name);
  const text = `${title}, on biogl`;

  useEffect(() => {
    dialog.current?.showModal();
    const all = made.current;
    return () => Object.values(all).forEach((m) => m && URL.revokeObjectURL(m.url));
  }, []);

  /** Asks the frame for a picture, once: it makes one at a time, and may be at it already. */
  const make = (k: CaptureKind) => {
    if (!ready.current || asked.current.has(k)) return;
    asked.current.add(k);
    frame.current?.contentWindow?.postMessage({ type: "biogl:capture", id: k, kind: k, ground }, "*");
  };

  const show = (k: CaptureKind) => {
    const done = made.current[k];
    const message = failed.current[k];
    if (done) setState({ step: "ready", made: done });
    else if (message) setState({ step: "failed", message });
    else setState({ step: "making", kind: k });
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      // Safari gives a message the frame posts once the capture is done this window as its source.
      if (event.source !== frame.current?.contentWindow && event.source !== window) return;
      const data = event.data;
      if (data?.type === "biogl:ready") {
        ready.current = true;
        // a moment for the component to settle before the first picture
        window.setTimeout(() => make("image"), 600);
      } else if (data?.type === "biogl:captured" && data.blob instanceof Blob) {
        const k = data.id as CaptureKind;
        const m = { kind: k, blob: data.blob, url: URL.createObjectURL(data.blob) };
        made.current[k] = m;
        if (k === kind) show(k);
        next(k);
      } else if (data?.type === "biogl:capture-progress") {
        if (data.id === "video") setPercent(Number(data.percent));
      } else if (data?.type === "biogl:capture-failed") {
        const k = data.id as CaptureKind;
        failed.current[k] = String(data.message);
        if (k === kind) show(k);
        next(k);
      }
    };
    // A video takes a while: on a computer it is made behind the image, before it is asked for.
    const next = (k: CaptureKind) => {
      if (k === "image" && (kind === "video" || matchMedia("(pointer: fine)").matches)) make("video");
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [kind]);

  const pick = (k: CaptureKind) => {
    setKind(k);
    setSaved("");
    show(k);
    // the image comes first, then the video
    if (made.current.image || failed.current.image) make(k);
  };

  const file = (m: Made) => new File([m.blob], `${name}.${m.blob.type.split("/")[1] ?? "bin"}`, { type: m.blob.type });

  const save = (m: Made) => {
    const a = document.createElement("a");
    a.href = m.url;
    a.download = file(m).name;
    a.click();
    setSaved("Saved.");
  };

  // On a phone the system sheet lists the X app, so the file goes there. On a computer the sheet has
  // no X (macOS lists Mail, Messages, AirDrop), so the file is saved, an image also goes to the
  // clipboard to paste, and X opens on a new post.
  const post = async (m: Made) => {
    const f = file(m);
    const phone = matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.canShare?.({ files: [f] })) {
      await navigator.share({ files: [f], text, url }).catch(() => {});
      return;
    }
    // the copy starts while the page still has focus, before X opens in a new tab
    const copied =
      m.kind === "image" && navigator.clipboard?.write
        ? navigator.clipboard.write([new ClipboardItem({ [m.blob.type]: m.blob })]).then(
            () => true,
            () => false,
          )
        : Promise.resolve(false);
    window.open(`https://x.com/intent/post?${new URLSearchParams({ text, url })}`, "_blank", "noopener");
    save(m);
    if (await copied) setSaved("Copied. Paste it in the post.");
    else setSaved("Saved. Add it to the post.");
  };

  return (
    <dialog ref={dialog} className="share" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div className="share-head">
        <h2>Share {title}</h2>
        <button type="button" className="round round-small" onClick={() => dialog.current?.close()} aria-label="Close">
          <Close />
        </button>
      </div>

      <div className="share-media" style={{ background: GROUNDS[ground].bg }}>
        <iframe
          ref={frame}
          src={`${src}&share=1`}
          title={title}
          sandbox={frameSandbox}
          tabIndex={-1}
          aria-hidden="true"
          style={{ width: STAGE.width, height: STAGE.height }}
        />
        {state.step === "ready" &&
          (state.made.kind === "image" ? (
            <img src={state.made.url} alt={`${title}, on biogl`} />
          ) : (
            <video src={state.made.url} autoPlay loop muted playsInline />
          ))}
        {state.step === "making" && (
          <p className="share-note">{state.kind === "image" ? "Making the image…" : `Making the video… ${percent}%`}</p>
        )}
        {state.step === "failed" && <p className="share-note">{state.message}</p>}
      </div>

      <div className="share-foot">
        <div className="seg seg-small" role="tablist" aria-label="Format">
          {(["image", "video"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => pick(k)}>
              {k === "image" ? "Image" : "Video"}
            </button>
          ))}
        </div>
        <span className="share-saved">{saved}</span>
        <button
          type="button"
          className="sheet-copy sheet-copy-alt"
          disabled={state.step !== "ready"}
          onClick={() => state.step === "ready" && save(state.made)}
        >
          Save
        </button>
        <button
          type="button"
          className="sheet-copy sheet-copy-prompt share-post"
          aria-label="Post on X"
          disabled={state.step !== "ready"}
          onClick={() => state.step === "ready" && void post(state.made)}
        >
          Post on
          <XLogo />
        </button>
      </div>
    </dialog>
  );
}
