// The nav's pills, painted as one field. Each pill is a capsule's distance field round its links;
// the pills are joined by a smooth union, so where they come close they melt into each other through
// a full neck, as in the footer's band. A WebGL canvas under the links paints that field: the fill
// and a one pixel edge. From 768 px up the whole nav is one pill; on phones the logo, the links and
// the menu each have their own. The current page's link makes its pill a little fuller.

const WELD = 24; // the smooth union's reach, in css px: fat necks, as in the footer's band
const ACTIVE = 2; // the pill holding the current page grows by this much, in css px
const SWELL_RATE = 0.06; // per ms, eased: the swell closes this share of its gap each ms
const MAXP = 8; // pills the shader takes

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec4 uP[${MAXP}]; // centre x, centre y, half-width, radius, in device px from the top left
uniform int uN;
uniform float uK; // the reach of the welds between pills, device px
uniform float uDpr, uH;
uniform vec4 uFill, uEdge; // straight rgba, 0-1
out vec4 o;
float capsule(vec2 q, vec4 b) {
  float dx = max(abs(q.x - b.x) - (b.z - b.w), 0.0);
  return length(vec2(dx, q.y - b.y)) - b.w;
}
float smin(float a, float b, float k) {
  if (k <= 0.0) return min(a, b);
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
void main() {
  vec2 q = vec2(gl_FragCoord.x, uH - gl_FragCoord.y);
  float d = capsule(q, uP[0]);
  for (int i = 1; i < ${MAXP}; i++) { if (i >= uN) break; d = smin(d, capsule(q, uP[i]), uK); }
  float cover = clamp(0.5 - d, 0.0, 1.0);
  float ring = clamp(1.0 - abs(d + 0.5 * uDpr) / uDpr, 0.0, 1.0) * uEdge.a;
  vec3 rgb = mix(uFill.rgb, uEdge.rgb, ring);
  float a = (ring + uFill.a * (1.0 - ring)) * cover;
  o = vec4(rgb * a, a);
}`;

type Rgba = [number, number, number, number];
/** One link of the nav, where it rests, and the pill it belongs to. */
type Link = { el: HTMLElement; cx: number; cy: number; hw: number; r: number; pill: number };

/** A css colour as straight rgba in 0–255, read through a 1×1 canvas. */
function rgba(ctx: CanvasRenderingContext2D, css: string): Rgba {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#0000";
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; // already straight, not premultiplied
  return [r, g, b, a];
}

/** Paints the nav's pills into canvas; returns the cleanup. */
export function startNavShape(nav: HTMLElement, canvas: HTMLCanvasElement): () => void {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!gl || !probe) return () => {};
  probe.canvas.width = probe.canvas.height = 1;
  const shader = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return () => {};
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle over all
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const U = { P: u("uP"), N: u("uN"), K: u("uK"), Dpr: u("uDpr"), H: u("uH"), Fill: u("uFill"), Edge: u("uEdge") };

  const wide = window.matchMedia("(min-width: 48em)");
  let links: Link[] = [];
  let pills = 0;
  let swell: number[] = []; // per link, eased towards target
  let target: number[] = [];
  let fill: Rgba = [0, 0, 0, 0];
  let edge: Rgba = [0, 0, 0, 0];
  let dpr = 1;
  let bleed = 0; // the canvas sticks out of the nav by this much on every side
  let raf = 0;
  let last = 0;

  const rest = (l: Link) => (l.el.getAttribute("aria-current") === "page" ? ACTIVE : 0);

  const colours = () => {
    const css = getComputedStyle(nav);
    fill = rgba(probe, css.getPropertyValue("--surface-2"));
    edge = rgba(probe, css.getPropertyValue("--nav-edge"));
  };

  // where each link rests, and which pill holds it
  const measure = () => {
    const els = [...nav.querySelectorAll<HTMLElement>(".pill")].filter((p) => p.offsetWidth > 0);
    const box = nav.getBoundingClientRect();
    bleed = canvas.getBoundingClientRect().left - box.left;
    let pill = -1;
    let parent: Element | null = null;
    links = els.map((el) => {
      const r = el.getBoundingClientRect();
      const shared = (wide.matches && pill >= 0) || (el.parentElement?.classList.contains("nav-links") && el.parentElement === parent);
      if (!shared) pill++;
      parent = el.parentElement;
      return { el, cx: r.left + r.width / 2 - box.left, cy: r.top + r.height / 2 - box.top, hw: r.width / 2, r: r.height / 2, pill };
    });
    pills = pill + 1;
    target = links.map(rest);
    swell = links.map((l, i) => swell[i] ?? target[i]);
  };

  const size = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = canvas.getBoundingClientRect();
    const w = Math.round(box.width * dpr);
    const h = Math.round(box.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
  };

  const draw = () => {
    if (!links.length || !canvas.width) return;
    const off = -bleed; // nav px to canvas px, before dpr
    const caps = new Float32Array(MAXP * 4);
    for (let p = 0; p < Math.min(pills, MAXP); p++) {
      const own = links.filter((l) => l.pill === p);
      const left = Math.min(...own.map((l) => l.cx - l.hw));
      const right = Math.max(...own.map((l) => l.cx + l.hw));
      const sw = Math.max(...own.map((l) => swell[links.indexOf(l)] ?? 0));
      caps.set([((left + right) / 2 + off) * dpr, (own[0].cy + off) * dpr, ((right - left) / 2 + sw) * dpr, (own[0].r + sw) * dpr], p * 4);
    }
    gl.uniform4fv(U.P, caps);
    gl.uniform1i(U.N, Math.min(pills, MAXP));
    gl.uniform1f(U.K, WELD * dpr);
    gl.uniform1f(U.Dpr, dpr);
    gl.uniform1f(U.H, canvas.height);
    gl.uniform4f(U.Fill, fill[0] / 255, fill[1] / 255, fill[2] / 255, fill[3] / 255);
    gl.uniform4f(U.Edge, edge[0] / 255, edge[1] / 255, edge[2] / 255, edge[3] / 255);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // the swell eases towards its target, then the loop stops
  const frame = (t: number) => {
    const dt = last ? Math.min(t - last, 40) : 16;
    last = t;
    let moving = false;
    swell = swell.map((s, i) => {
      const g = target[i] ?? 0;
      const next = s + (g - s) * Math.min(1, SWELL_RATE * dt);
      if (Math.abs(g - next) > 0.01) {
        moving = true;
        return next;
      }
      return g;
    });
    draw();
    raf = moving ? requestAnimationFrame(frame) : 0;
    if (!raf) last = 0;
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  // the page changes (aria-current): the swell moves to its pill
  const retarget = () => {
    target = links.map(rest);
    kick();
  };
  const mo = new MutationObserver(retarget);
  mo.observe(nav, { subtree: true, attributeFilter: ["aria-current"] });

  const all = () => {
    colours();
    measure();
    size();
    draw();
    kick();
  };
  const onTheme = () => {
    colours();
    draw();
  };

  const ro = new ResizeObserver(all);
  ro.observe(nav);
  nav.querySelectorAll(".pill").forEach((p) => ro.observe(p));
  wide.addEventListener("change", all);
  window.addEventListener("biogl:theme", onTheme);
  all();

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    mo.disconnect();
    wide.removeEventListener("change", all);
    window.removeEventListener("biogl:theme", onTheme);
  };
}
