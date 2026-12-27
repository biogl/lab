// Turns what the scene shows into something a canvas can draw. A scene that is one canvas, or one
// plain svg, is taken as it is. Anything else (a card, a button, a list) is copied with the styles
// the browser computed for it into an svg's foreignObject, which the browser can draw as an image.

export type Picture = { image: CanvasImageSource; width: number; height: number };

/** `scale` is how large the picture will be drawn: writing a canvas down finer than that only takes time. */
export async function snapshot(scene: HTMLElement, scale: number): Promise<Picture> {
  if (scene.querySelector(".crashed")) throw new Error("The component stopped working.");
  const canvas = onlyCanvas(scene);
  if (canvas) return { image: canvas, ...size(canvas) };
  const svg = onlySvg(scene);
  if (svg) {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const { width, height } = size(svg);
    const { color, fontFamily, fontSize, fontWeight } = getComputedStyle(svg);
    Object.assign(clone.style, { color, fontFamily, fontSize, fontWeight });
    clone.setAttribute("width", String(width));
    clone.setAttribute("height", String(height));
    return { image: await load(new XMLSerializer().serializeToString(clone)), width, height };
  }
  const { width, height } = size(scene);
  const copy = new XMLSerializer().serializeToString(await styled(scene, scale));
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${copy}</foreignObject></svg>`;
  return { image: await load(markup), width, height };
}

const size = (e: Element) => {
  const { width, height } = e.getBoundingClientRect();
  return { width, height };
};

/** An svg as an image. From a data: address: a blob: one would stop the canvas from being read. */
async function load(markup: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await img.decode();
  return img;
}

/** A canvas as a data: address, no finer than the scale it will be drawn at. */
function written(canvas: HTMLCanvasElement, scale: number): string {
  const width = Math.ceil(canvas.clientWidth * scale);
  const height = Math.ceil(canvas.clientHeight * scale);
  if (!width || !height || width * height >= canvas.width * canvas.height) return canvas.toDataURL();
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(canvas, 0, 0, width, height);
  return c.toDataURL();
}

const CLEAR = /^(rgba\(0, 0, 0, 0\)|transparent)$/;

/** Whether an element shows something of its own, besides its children. */
function paints(e: Element): boolean {
  const s = getComputedStyle(e);
  return (
    !CLEAR.test(s.backgroundColor) ||
    s.backgroundImage !== "none" ||
    s.boxShadow !== "none" ||
    parseFloat(s.borderTopWidth) + parseFloat(s.borderRightWidth) + parseFloat(s.borderBottomWidth) + parseFloat(s.borderLeftWidth) > 0 ||
    alters(s)
  );
}

/** Whether a style changes how the content inside is drawn. */
const alters = (s: CSSStyleDeclaration) =>
  s.opacity !== "1" || s.filter !== "none" || s.transform !== "none" || s.clipPath !== "none" || parseFloat(s.borderTopLeftRadius) > 0;

/** The canvas, when the scene is nothing but one: wrappers around it that show nothing do not count. */
function onlyCanvas(scene: Element): HTMLCanvasElement | null {
  const found = scene.querySelectorAll("canvas");
  if (found.length !== 1 || scene.textContent?.trim()) return null;
  for (const e of scene.querySelectorAll("*")) {
    if (e === found[0] ? paints(e) : !(e instanceof HTMLDivElement) || paints(e)) return null;
  }
  return found[0];
}

/** The svg, when it is all the component is and carries its own look: no style sheet, no CSS animation. */
function onlySvg(scene: Element): SVGSVGElement | null {
  const parts = [...(scene.firstElementChild?.children ?? [])];
  if (parts.length !== 1 || !(parts[0] instanceof SVGSVGElement)) return null;
  if (scene.querySelector("style, foreignObject") || document.getAnimations().length) return null;
  return paints(parts[0]) ? null : parts[0];
}

// The copy starts each element from CSS's initial values, then lists only what differs.
// Logical sizes repeat the physical ones; animations are already in the computed values.
const SKIP = /(^|-)(block|inline)(-|$)|^(animation|transition|-webkit-locale|cursor|pointer-events|will-change)/;

async function styled(scene: HTMLElement, scale: number): Promise<HTMLElement> {
  const upsideDown = await (flipsShadows ??= shadowsFlip());

  // A native control (input, select...) starts from its own plain self: naming its border or its
  // background, even unchanged, would take its native look away.
  const plain = new Map<string, Map<string, string>>();
  const startOf = (e?: Element) => {
    const control = e?.matches("input, select, textarea, progress, meter") ? e : null;
    const key = control ? `${control.localName} ${control.getAttribute("type")}` : "";
    let start = plain.get(key);
    if (!start) {
      const bare = (control ?? document.createElement("div")).cloneNode(false) as HTMLElement;
      for (const a of [...bare.attributes]) if (a.name !== "type") bare.removeAttribute(a.name);
      if (!control) bare.style.cssText = "all:initial";
      document.body.append(bare);
      const s = getComputedStyle(bare);
      start = new Map();
      for (const p of s) if (!SKIP.test(p)) start.set(p, s.getPropertyValue(p));
      bare.remove();
      plain.set(key, start);
    }
    return { start, text: control ? "" : "all:initial;" };
  };

  const css = async (s: CSSStyleDeclaration, of?: Element) => {
    const { start, text } = startOf(of);
    let out = text;
    for (const [p, before] of start) {
      let value = s.getPropertyValue(p);
      if (!value || value === before) continue;
      // the ring around what has the focus is for a hand, not for a picture
      if (p.startsWith("outline") && of === document.activeElement) continue;
      if (upsideDown && /^(box|text)-shadow$/.test(p)) value = flipShadow(value);
      out += `${p}:${value.includes("url(") ? await embedded(value) : value};`;
    }
    // "0px 0px" is what an empty div gives too, but there it means its middle: an svg part turned around
    // the corner of its drawing would turn around its center.
    if (of instanceof SVGElement) out += `transform-origin:${s.transformOrigin};`;
    return out;
  };

  const copy = async (from: Element): Promise<Element> => {
    const s = getComputedStyle(from);
    let to: Element;
    if (from instanceof HTMLCanvasElement) {
      to = document.createElement("img");
      // else WebKit reads a large one later, and the picture misses it
      to.setAttribute("decoding", "sync");
      to.setAttribute("src", written(from, scale));
    } else {
      to = from.cloneNode(false) as Element;
      if (from instanceof HTMLImageElement) {
        to.removeAttribute("srcset");
        to.removeAttribute("loading");
        to.setAttribute("decoding", "sync");
        to.setAttribute("src", await embed(from.currentSrc || from.src));
      } else if (from instanceof SVGImageElement) {
        to.removeAttribute("xlink:href");
        to.setAttribute("href", await embed(from.href.animVal));
      } else if (from instanceof HTMLInputElement) {
        to.setAttribute("value", from.value);
        to.toggleAttribute("checked", from.checked);
      }
    }
    to.setAttribute("style", await css(s, from));
    if (from instanceof HTMLTextAreaElement) to.textContent = from.value;
    else {
      const before = await pseudo(from, "::before");
      if (before) to.append(before);
      for (const child of from.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) to.append(child.cloneNode());
        else if (child instanceof Element && !/^(style|script)$/i.test(child.localName)) to.append(await scrolled(from, child));
      }
      const after = await pseudo(from, "::after");
      if (after) to.append(after);
    }
    if (from instanceof HTMLOptionElement) to.toggleAttribute("selected", from.selected);
    return to;
  };

  // A copy is never scrolled: its children are moved by as much instead.
  const scrolled = async (parent: Element, child: Element) => {
    const to = (await copy(child)) as HTMLElement;
    const { scrollLeft: x, scrollTop: y } = parent;
    if ((x || y) && parent instanceof HTMLElement) {
      const [tx = "0px", ty = "0px"] = getComputedStyle(child).translate.replace("none", "").split(" ").filter(Boolean);
      to.style.setProperty("translate", `calc(${tx} - ${x}px) calc(${ty} - ${y}px)`);
    }
    return to;
  };

  const pseudo = async (of: Element, which: "::before" | "::after") => {
    if (!(of instanceof HTMLElement)) return null;
    const s = getComputedStyle(of, which);
    if (!s.content || s.content === "none" || s.content === "normal") return null;
    const span = document.createElement("span");
    span.setAttribute("style", await css(s));
    span.style.removeProperty("content");
    span.textContent = /^(["'])([\s\S]*)\1$/.exec(s.content)?.[2] ?? "";
    return span;
  };

  return (await copy(scene)) as HTMLElement;
}

let flipsShadows: Promise<boolean> | undefined;

/** WebKit draws the shadows of an svg's boxes and texts upside down on a canvas: tried, not guessed. */
async function shadowsFlip(): Promise<boolean> {
  const box = `<div xmlns="http://www.w3.org/1999/xhtml" style="width:9px;height:9px;margin:10px;background:#fff;box-shadow:0 10px #f00"></div>`;
  const img = await load(
    `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"><foreignObject width="30" height="30">${box}</foreignObject></svg>`,
  );
  const c = document.createElement("canvas");
  c.width = c.height = 30;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0);
  return g.getImageData(14, 4, 1, 1).data[3] > 0;
}

/** "rgb(0, 0, 0) 0px 12px 32px 0px" with its second length, the way down, turned around. */
const flipShadow = (value: string) =>
  value.replace(/(-?[\d.]+px) (-?[\d.]+)px((?: -?[\d.]+px)*)/g, (_, x, y, rest) => `${x} ${-y}px${rest}`);

/** A style value with the files it points to written into it. A link inside the page (#id) stays one. */
async function embedded(value: string): Promise<string> {
  const page = location.href.split("#")[0];
  const parts = value.split(/url\((?:"(.*?)"|'(.*?)'|([^"')]*))\)/);
  let out = parts[0];
  for (let i = 1; i < parts.length; i += 4) {
    const address = (parts[i] ?? parts[i + 1] ?? parts[i + 2]).replace(`${page}#`, "#");
    out += `url("${address.startsWith("#") ? address : await embed(address)}")${parts[i + 3]}`;
  }
  return out;
}

const files = new Map<string, Promise<string>>();

/** A file as a data: address, read through an image: the built frame's policy allows no fetch. */
function embed(address: string): Promise<string> {
  if (!address || address.startsWith("data:")) return Promise.resolve(address);
  let made = files.get(address);
  if (!made) {
    made = (async () => {
      const img = new Image();
      img.src = address;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || 1024;
      c.height = img.naturalHeight || 1024;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL();
    })();
    files.set(address, made);
  }
  return made;
}
