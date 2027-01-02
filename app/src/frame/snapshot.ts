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
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = await fonts(scene);
    clone.prepend(style);
    return { image: await load(new XMLSerializer().serializeToString(clone)), width, height };
  }
  const { width, height } = size(scene);
  const copy = new XMLSerializer().serializeToString(await styled(scene, scale));
  // WebKit loses the shadows inside a box when it enlarges an image: the copy is laid out large instead.
  const zoom = (await flipsShadows) && /box-shadow:[^;]*inset/.test(copy) ? scale : 1;
  const inner = zoom === 1 ? copy : `<div xmlns="http://www.w3.org/1999/xhtml" style="zoom:${zoom}">${copy}</div>`;
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * zoom}" height="${height * zoom}"><style>${await fonts(scene)}</style><foreignObject width="100%" height="100%">${inner}</foreignObject></svg>`;
  return { image: await load(markup), width, height };
}

const size = (e: Element) => {
  const { width, height } = e.getBoundingClientRect();
  return { width, height };
};

const inter = {
  normal: () => import("./fonts/inter.woff2?inline"),
  italic: () => import("./fonts/inter-italic.woff2?inline"),
};

/** The preview's own Inter, for an svg read as an image: it sees none of the fonts of the page. */
async function fonts(scene: Element): Promise<string> {
  const used = new Set<keyof typeof inter>();
  for (const e of scene.querySelectorAll("*")) {
    if (!e.textContent?.trim()) continue;
    const { fontFamily, fontStyle } = getComputedStyle(e);
    if (/\bInter\b/.test(fontFamily)) used.add(fontStyle === "italic" ? "italic" : "normal");
  }
  return (await Promise.all([...used].map((style) => (faces[style] ??= face(style))))).join("");
}

const faces: Partial<Record<keyof typeof inter, Promise<string>>> = {};

/**
 * WebKit says that an image is ready before the font inside it is: the first picture would have no text.
 * A letter is drawn until it shows; the images that come next then have the font at once.
 */
async function face(style: keyof typeof inter): Promise<string> {
  const rule = `@font-face{font-family:Inter;font-weight:400 700;font-style:${style};src:url("${(await inter[style]()).default}") format("woff2")}`;
  const letter = await load(
    `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><style>${rule}</style><text y="18" font-family="Inter" font-size="20" font-style="${style}">H</text></svg>`,
  );
  const c = document.createElement("canvas");
  c.width = c.height = 20;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const turn = new MessageChannel(); // not a timer: the clock may be held
  for (const end = Date.now() + 1000; Date.now() < end;) {
    g.drawImage(letter, 0, 0);
    if (g.getImageData(0, 0, 20, 20).data.some((v) => v > 0)) break;
    await new Promise((next) => {
      turn.port1.onmessage = next;
      turn.port2.postMessage(null);
    });
  }
  turn.port1.close();
  return rule;
}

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

/** The canvas, when the scene is nothing but one: a style sheet, and wrappers that show nothing, do not count. */
function onlyCanvas(scene: Element): HTMLCanvasElement | null {
  const found = scene.querySelectorAll("canvas");
  if (found.length !== 1) return null;
  const [canvas] = found;
  for (const e of scene.querySelectorAll("*")) {
    if (e instanceof HTMLStyleElement) continue;
    if ([...e.childNodes].some((n) => n instanceof Text && n.data.trim())) return null;
    if (e !== canvas && !(e instanceof HTMLDivElement)) return null;
    if (paints(e) || drawn(e, "::before") || drawn(e, "::after")) return null;
  }
  return canvas;
}

/** Whether a style sheet adds a box before or after the content of an element. */
const drawn = (e: Element, pseudo: string) => !/^(none|normal)$/.test(getComputedStyle(e, pseudo).content);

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

/**
 * The properties that ever differed on an element. A computed style has four hundred, and a video reads
 * them for every element of every picture: after its first picture, an element is only asked for these
 * and for the ones the page can set.
 */
const worth = { "": new WeakMap<Element, Set<string>>(), "::before": new WeakMap(), "::after": new WeakMap() };
/** What scripts animate without naming it in a style sheet. */
const ANIMATED = ["opacity", "transform", "translate", "scale", "rotate", "filter", "clip-path", "color", "background-color"];

/** The rules for the parts of a native control (the thumb of a slider): no script can read their computed style. */
const PART = /::(-webkit-|-moz-|placeholder)/;
function controlParts(): { rules: string; variables: string[] } {
  let rules = "";
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) if (rule instanceof CSSStyleRule && PART.test(rule.selectorText)) rules += rule.cssText;
  }
  return { rules, variables: [...new Set(rules.match(/--[\w-]+/g))] };
}

/** Every property that the style sheets, the inline styles and the attributes of a scene set. */
function declared(scene: Element): Set<string> {
  const names = new Set(ANIMATED);
  const read = (rules: CSSRuleList) => {
    for (const rule of rules) {
      const { style, cssRules } = rule as CSSStyleRule;
      if (style) for (const p of style) names.add(p);
      if (cssRules) read(cssRules);
    }
  };
  for (const sheet of document.styleSheets) read(sheet.cssRules);
  for (const e of scene.querySelectorAll<HTMLElement>("*")) {
    for (const p of e.style ?? []) names.add(p);
    for (const p of e.getAttributeNames()) names.add(p);
  }
  return names;
}

async function styled(scene: HTMLElement, scale: number): Promise<HTMLElement> {
  const settable = declared(scene);
  const parts = controlParts();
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

  const css = async (s: CSSStyleDeclaration, of: Element, part: keyof typeof worth = "") => {
    const { start, text } = startOf(part ? undefined : of);
    const known = worth[part].get(of);
    const differ = known ?? new Set<string>();
    if (!known) worth[part].set(of, differ);
    let out = text;
    for (const p of known ? new Set([...known, ...settable]) : start.keys()) {
      const before = start.get(p);
      if (before === undefined) continue;
      let value = s.getPropertyValue(p);
      if (!value || value === before) continue;
      differ.add(p);
      // it repeats the color of the text: named, a placeholder would take it instead of its own
      if (p === "-webkit-text-fill-color" && value === s.color) continue;
      // the ring around what has the focus is for a hand, not for a picture
      if (p.startsWith("outline") && of === document.activeElement) continue;
      if (upsideDown && /^(box|text)-shadow$/.test(p)) value = flipShadow(turned.has(of) ? withoutInset(value) : value);
      out += `${p}:${value.includes("url(") ? await embedded(value) : value};`;
    }
    if (!part && of.matches("input, textarea, progress, meter")) {
      for (const name of parts.variables) out += `${name}:${s.getPropertyValue(name)};`;
    }
    // "0px 0px" is what an empty div gives too, but there it means its middle: an svg part turned around
    // the corner of its drawing would turn around its center.
    if (of instanceof SVGElement) out += `transform-origin:${s.transformOrigin};`;
    return out;
  };

  // boxes that are not upright, themselves or by a parent
  const turned = new WeakSet<Element>();

  const copy = async (from: Element): Promise<Element> => {
    const s = getComputedStyle(from);
    const { b, c } = new DOMMatrixReadOnly(s.transform);
    if (b || c || (from.parentElement && turned.has(from.parentElement))) turned.add(from);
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
    span.setAttribute("style", await css(s, of, which));
    span.style.removeProperty("content");
    span.textContent = /^(["'])([\s\S]*)\1$/.exec(s.content)?.[2] ?? "";
    return span;
  };

  const whole = (await copy(scene)) as HTMLElement;
  if (parts.rules) {
    const style = document.createElement("style");
    style.textContent = parts.rules;
    whole.prepend(style);
  }
  return whole;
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

/** WebKit also puts the shadows inside a turned box in the wrong place: better none than a stain. */
const withoutInset = (value: string) =>
  value
    .split(/,(?![^(]*\))/)
    .filter((shadow) => !shadow.includes("inset"))
    .join(",") || "none";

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
