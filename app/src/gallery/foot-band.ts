// The band at the bottom of the footer: the biogl 14 laid on its side and cut by the bottom edge.
// The 14 is a staggered grid of discs; two neighbours are either welded by a neck or kept apart by a
// near-constant gap. The visible edge is drawn pattern by pattern (1 to 4 discs, never two alike in a
// row, no triangle of welds), the hidden depth ties everything together. Idle: the discs drift
// together, 4 necks in 10 breathe on their own, and necks slide (one is born while its neighbour thins
// to a thread and breaks, over 9 s), so the band always stays in one piece.
// Rendered in WebGL2 as a signed distance field, in the colour of the field and with its fade at the
// bottom; redrawn only while on screen, drawn once with reduced motion.

type Node = [number, number, number];
type Link = [number, number, number, number];
type Pair = { i: number; j: number; w: number };
type State = { w0: number; w1: number; t0: number; dur: number };

const MAXN = 128;
const MAXL = 144;
const DEPTH = 13.3; // how much of the band shows below its top edge, in logo units
const TOP = 0.28; // where the top of the discs sits, as a share of the field's height

// The rules measured on the real 14 (from the logo SVG, IoU 0.950).
const RULE_NECKS = { a0: 0.783, a1: -1.635, free: 1.266 };
const RULE_SHAPE = { a: 0.799, b: 0.577, c: 0.013, wide: 1.4 };
const REAL_NECKS = [
  0.7594, 0.8041, 0.8091, 0.8272, 0.8956, 1.0175, 1.0917, 1.1074, 1.1074, 1.2371, 1.272, 1.3301, 1.4707, 1.5898, 1.7542, 1.9366, 1.969,
  2.2793, 2.2915, 2.6,
];

const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 res; uniform float dpr; uniform float px; uniform vec2 org;
uniform float fadeEnd; uniform vec3 ink;
uniform int nN; uniform int nL;
uniform vec4 nodes[${MAXN}];
uniform vec4 links[${MAXL}];
uniform vec4 shapeA[${MAXN}];
uniform vec4 shapeB[${MAXN}];
void main(){
  vec2 fc = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  float y = fc.y / dpr;
  float fade = clamp((fadeEnd - y) / (fadeEnd * 0.6), 0., 1.);
  if (fade <= 0.01) { o = vec4(0.); return; }
  vec2 q = (fc - org) / px;
  q = vec2(q.y, -q.x);
  float d = 1e9;
  for (int i = 0; i < ${MAXN}; i++) { if (i >= nN) break; d = min(d, length(q - nodes[i].xy) - nodes[i].z); }
  for (int l = 0; l < ${MAXL}; l++) {
    if (l >= nL) break;
    vec4 L = links[l];
    vec2 A = nodes[int(L.x)].xy, B = nodes[int(L.y)].xy;
    float Ll = length(B - A); vec2 u = (B - A) / Ll, v = vec2(-u.y, u.x);
    float sv = dot(q - A, v);
    vec2 p = vec2(dot(q - A, u), abs(sv));
    float r1 = nodes[int(L.x)].z, r2 = nodes[int(L.y)].z, rho = sv >= 0. ? L.z : L.w;
    float xc = (Ll * Ll + (r1 + rho) * (r1 + rho) - (r2 + rho) * (r2 + rho)) / (2. * Ll);
    float yc = sqrt(max((r1 + rho) * (r1 + rho) - xc * xc, 0.));
    vec2 C = vec2(xc, yc);
    float cA = -dot(p, vec2(yc, -xc)) / length(C);
    float cB = dot(p - vec2(Ll, 0.), vec2(yc, Ll - xc)) / length(C - vec2(Ll, 0.));
    float bridge = (cA > 0. || cB > 0.) ? 1e3 : rho - length(p - C);
    d = min(d, bridge);
  }
  float def = 0.;
  for (int i = 0; i < ${MAXN}; i++) {
    if (i >= nN) break;
    vec2 w = q - nodes[i].xy; float rr = length(w), r = nodes[i].z;
    if (rr > r + 1.) continue;
    float t = atan(w.y, w.x);
    vec4 fa = shapeA[i]; vec4 fb = shapeB[i];
    float dl = fa.x * cos(t) + fa.y * sin(t) + fa.z * cos(2. * t) + fa.w * sin(2. * t) + fb.x * cos(3. * t) + fb.y * sin(3. * t) + fb.z;
    def += dl * (1. - smoothstep(r + 0.15, r + 0.95, rr)) * smoothstep(0.3, 1.2, rr);
  }
  d -= def;
  float a = clamp(0.5 - d / max(fwidth(d), 1e-5), 0., 1.) * fade;
  o = vec4(ink * a, a);
}`;

type Scene = {
  nodes: Node[];
  rank: number[];
  links: Link[];
  shape: number[][];
  pairs: [number, number][];
  neckFor: (i: number, j: number) => [number, number];
  state: State[];
  next: number;
};

/** The band, drawn once from a fixed seed: the same band on every visit. */
function buildScene(seed: number): Scene {
  const nodes: Node[] = [];
  const meta: { edge: boolean; letter: string }[] = [];
  const rank: number[] = [];
  let g = seed;
  const rnd = () => ((g = (g * 16807) % 2147483647), g / 2147483647);
  const sym = (x: number) => (rnd() * 2 - 1) * x;
  const GA = [7.64, 1.11];
  const GB = [3.89, 7.61];
  // 1. the grid: even rows of 4, odd rows of 3, as in the 14
  for (let rg = -12; rg <= 12; rg++) {
    const nc = rg % 2 === 0 ? 4 : 3;
    const f = Math.floor(rg / 2);
    for (let c = 0; c < nc; c++) {
      nodes.push([c * GA[0] + rg * GB[0] - f * GA[0] + sym(0.2), c * GA[1] + rg * GB[1] - f * GA[1] + sym(0.2), 3.1]);
      rnd();
      rank.push((rg + 12) * 4 + c);
      rnd();
      meta.push({ edge: c === 0 || (rg % 2 === 0 && c === 1), letter: c === 0 ? (rg % 2 === 0 ? "a" : "b") : "c" });
    }
  }
  // 2. grid neighbours; along a row costs less than a diagonal
  const pairs: Pair[] = [];
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]);
      if (d < 9.6) {
        const ang = (Math.abs(Math.atan2(nodes[j][1] - nodes[i][1], nodes[j][0] - nodes[i][0])) * 180) / Math.PI;
        pairs.push({ i, j, w: rnd() + (ang < 30 || ang > 150 ? 0 : 0.75) });
      }
    }
  pairs.sort((p, q) => p.w - q.w);
  const parent = nodes.map((_, i) => i);
  const deg = nodes.map(() => 0);
  const root = (x: number): number => (parent[x] === x ? x : (parent[x] = root(parent[x])));
  const welded: Pair[] = [];
  const taken = new Set<string>();
  const add = (v: Pair) => {
    welded.push(v);
    taken.add(v.i + "-" + v.j);
    deg[v.i]++;
    deg[v.j]++;
    parent[root(v.i)] = root(v.j);
  };
  const other = (v: Pair, x: number) => (v.i === x ? v.j : v.i);
  const edge = (i: number) => meta[i].edge;
  // 3a. the visible edge, pattern by pattern
  const seq = nodes
    .map((_, i) => i)
    .filter(edge)
    .sort((p, q) => nodes[p][1] - nodes[q][1]);
  const near = (i: number, j: number) => pairs.find((v) => (v.i === i && v.j === j) || (v.i === j && v.j === i));
  const trees = (m: number[]) => {
    const E: Pair[] = [];
    for (let x = 0; x < m.length; x++)
      for (let y = x + 1; y < m.length; y++) {
        const v = near(m[x], m[y]);
        if (v) E.push(v);
      }
    const out: Pair[][] = [];
    const k = m.length - 1;
    const rec = (st: number, got: Pair[]) => {
      if (got.length === k) {
        const par: Record<number, number> = {};
        m.forEach((i) => (par[i] = i));
        const f = (x: number): number => (par[x] === x ? x : (par[x] = f(par[x])));
        let ok = true;
        got.forEach((v) => {
          if (f(v.i) === f(v.j)) ok = false;
          else par[f(v.i)] = f(v.j);
        });
        if (ok) out.push(got.slice());
        return;
      }
      for (let t = st; t < E.length; t++) {
        got.push(E[t]);
        rec(t + 1, got);
        got.pop();
      }
    };
    rec(0, []);
    return out;
  };
  const motifs: { m: number[]; sig: string }[] = [];
  const edgeWelds: Pair[] = [];
  const WEIGHT = [0, 0.15, 0.35, 0.3, 0.2];
  for (let p = 0; p < seq.length;) {
    const opts: { m: number[]; T: Pair[]; sig: string; w: number }[] = [];
    for (let L = 1; L <= 4 && p + L <= seq.length; L++) {
      const m = seq.slice(p, p + L);
      if (!m.some((i) => meta[i].letter !== "a")) continue;
      trees(m).forEach((T) => {
        const sig =
          m.map((i) => meta[i].letter).join("") +
          ":" +
          T.map((v) => [meta[v.i].letter, meta[v.j].letter].sort().join(""))
            .sort()
            .join(",");
        if (motifs.slice(-3).some((mo) => mo.sig === sig)) return;
        opts.push({ m, T, sig, w: WEIGHT[L] });
      });
    }
    if (!opts.length) {
      p++;
      continue;
    }
    const sw = opts.reduce((a, o) => a + o.w, 0);
    let r = rnd() * sw;
    let o = opts[0];
    for (const x of opts) {
      r -= x.w;
      if (r <= 0) {
        o = x;
        break;
      }
    }
    o.T.forEach((v) => edgeWelds.push(v));
    motifs.push({ m: o.m, sig: o.sig });
    p += o.m.length;
  }
  edgeWelds.forEach(add);
  // 3b. the depth: a path that winds through the hidden discs
  const adj: Pair[][] = nodes.map(() => []);
  pairs.forEach((v) => {
    if (!edge(v.i) && !edge(v.j)) {
      adj[v.i].push(v);
      adj[v.j].push(v);
    }
  });
  const seen = nodes.map((_, i) => edge(i));
  const free = (x: number) => adj[x].filter((v) => !seen[other(v, x)]).length;
  let cur = nodes.findIndex((_, i) => !edge(i));
  seen[cur] = true;
  for (;;) {
    const cand = adj[cur].filter((v) => !seen[other(v, cur)]);
    if (cand.length) {
      cand.sort((p, q) => (free(other(p, cur)) - free(other(q, cur))) * 2 + (p.w - q.w));
      const v = cand[0];
      add(v);
      cur = other(v, cur);
      seen[cur] = true;
      continue;
    }
    const rest = pairs.filter((v) => !edge(v.i) && !edge(v.j) && seen[v.i] !== seen[v.j]);
    if (!rest.length) break;
    const v = rest[Math.floor(rnd() * rest.length)];
    add(v);
    cur = seen[v.i] ? v.j : v.i;
    seen[cur] = true;
  }
  // 3c. each edge pattern holds to the depth by one weld
  motifs.forEach((mo) => {
    const c = pairs.filter((v) => (mo.m.includes(v.i) && !edge(v.j)) || (mo.m.includes(v.j) && !edge(v.i)));
    c.sort((p, q) => deg[p.i] + deg[p.j] - (deg[q.i] + deg[q.j]) + (p.w - q.w) * 0.5);
    if (c.length) add(c[0]);
  });
  // 3d. not too many loose ends in view (the real 14: 1 for 6 discs)
  const inView = (i: number) => nodes[i][0] < 9.5 && Math.abs(nodes[i][1]) < 40;
  const motifOf: Record<number, number> = {};
  motifs.forEach((mo, k) => mo.m.forEach((i) => (motifOf[i] = k)));
  const weldsOf = (x: number) => welded.filter((v) => v.i === x || v.j === x).map((v) => other(v, x));
  const ends = () => nodes.map((_, i) => i).filter((i) => inView(i) && deg[i] === 1);
  const allowed = Math.floor(nodes.filter((_, i) => inView(i)).length / 6);
  for (const x of ends()) {
    if (ends().length <= allowed) break;
    const vx = weldsOf(x);
    const c = pairs
      .filter((v) => (v.i === x || v.j === x) && !taken.has(v.i + "-" + v.j))
      .map((v) => ({ v, y: other(v, x) }))
      .filter(({ y }) => motifOf[y] !== motifOf[x] && !weldsOf(y).some((z) => vx.includes(z)) && deg[y] < 3)
      .sort((p, q) => Number(edge(p.y)) - Number(edge(q.y)) || deg[p.y] - deg[q.y]);
    if (c.length) add(c[0].v);
  }
  // necks by the rule of the real 14: the room on each side
  const room = (a: number, b: number, side: number) => {
    const A = nodes[a];
    const B = nodes[b];
    const Lg = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const vx = -(B[1] - A[1]) / Lg;
    const vy = (B[0] - A[0]) / Lg;
    const mx = (A[0] + B[0]) / 2;
    const my = (A[1] + B[1]) / 2;
    let m = 99;
    nodes.forEach((n, k) => {
      if (k === a || k === b) return;
      const wx = n[0] - mx;
      const wy = n[1] - my;
      if ((wx * vx + wy * vy) * side <= 0.5) return;
      m = Math.min(m, Math.hypot(wx, wy) - n[2]);
    });
    return m;
  };
  const neckOf = (pl: number) => (pl >= 6 ? RULE_NECKS.free : Math.min(2.6, Math.max(0.75, RULE_NECKS.a0 * pl + RULE_NECKS.a1)));
  const sides: { k: number; p: number; e: number }[] = [];
  welded.forEach((v, k) => {
    sides.push({ k, p: room(v.i, v.j, 1), e: 0 });
    sides.push({ k, p: room(v.i, v.j, -1), e: 0 });
  });
  const tight = sides.filter((c) => c.p < 6).sort((a, b) => a.p - b.p);
  tight.forEach((c, r) => {
    const q = (r / Math.max(1, tight.length - 1)) * (REAL_NECKS.length - 1);
    const lo = Math.floor(q);
    c.e = REAL_NECKS[lo] + (REAL_NECKS[Math.min(lo + 1, REAL_NECKS.length - 1)] - REAL_NECKS[lo]) * (q - lo);
  });
  sides
    .filter((c) => c.p >= 6)
    .forEach((c) => {
      const v = welded[c.k];
      c.e = deg[v.i] === 1 || deg[v.j] === 1 ? 1.9 : 1.1;
    });
  const links: Link[] = welded.map((v, k) => {
    rnd();
    rnd();
    return [v.i, v.j, sides[2 * k].e, sides[2 * k + 1].e];
  });
  // 4. each disc's shape, drawn from its unwelded neighbours, kept to Fourier terms k <= 3
  const NT = 96;
  const TT = [...Array(NT)].map((_, k) => -Math.PI + (2 * Math.PI * k) / NT);
  const lobe = (w: number) => (Math.abs(w) < RULE_SHAPE.wide ? Math.cos(((w / RULE_SHAPE.wide) * Math.PI) / 2) ** 2 : 0);
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const rad = nodes.map(() => new Array<number>(NT).fill(RULE_SHAPE.c));
  pairs.forEach((v) => {
    if (taken.has(v.i + "-" + v.j)) return;
    const A = nodes[v.i];
    const B = nodes[v.j];
    const g0 = Math.hypot(B[0] - A[0], B[1] - A[1]) - A[2] - B[2];
    const delta = (g0 - (RULE_SHAPE.a + RULE_SHAPE.b * g0)) / 2;
    const t = Math.atan2(B[1] - A[1], B[0] - A[0]);
    TT.forEach((th, k) => {
      rad[v.i][k] += delta * lobe(wrap(th - t));
      rad[v.j][k] += delta * lobe(wrap(th - t - Math.PI));
    });
  });
  const shape = rad.map((r) => {
    const c = [0, 0, 0, 0, 0, 0, 0];
    r.forEach((v, k) => {
      const th = TT[k];
      c[0] += v / NT;
      for (let m = 1; m <= 3; m++) {
        c[2 * m - 1] += (2 * v * Math.cos(m * th)) / NT;
        c[2 * m] += (2 * v * Math.sin(m * th)) / NT;
      }
    });
    return [c[1], c[2], c[3], c[4], c[5], c[6], c[0]];
  });
  return {
    nodes,
    rank,
    links,
    shape,
    pairs: pairs.map((v) => [v.i, v.j]),
    neckFor: (i, j) => [neckOf(room(i, j, 1)), neckOf(room(i, j, -1))],
    state: links.map(() => ({ w0: 1, w1: 1, t0: 0, dur: 1 })),
    next: 2,
  };
}

const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
const smooth = (x: number) => x * x * (3 - 2 * x);
const thin = (e: number) => (e > 1.5 ? 1.5 + (e - 1.5) * 0.5 : e); // thick necks keep half their surplus
const rhoFor = (Ld: number, rM: number, ee: number) => Math.max(0.03, ((Ld * Ld) / 4 + ee * ee - rM * rM) / (2 * (rM - ee)));

/** Necks slide: one is born next to a live one, which then thins to a thread and breaks. */
function slide(S: Scene, T: number): void {
  for (let l = S.links.length - 1; l >= 0; l--) {
    const e = S.state[l];
    if (e.w1 === 0 && T > e.t0 + e.dur) {
      S.links.splice(l, 1);
      S.state.splice(l, 1);
    }
  }
  const running = S.state.filter((e) => T < e.t0 + e.dur).length;
  if (T < S.next || running >= 6 || S.links.length >= MAXL - 2) return;
  S.next = T + 2.6 + 1.8 * Math.abs((Math.sin(T * 12.9898) * 43758.5453) % 1);
  const N = S.nodes;
  const live = S.links.map((l, k) => ({ l, k })).filter(({ k }) => S.state[k].w1 === 1 && T >= S.state[k].t0 + S.state[k].dur);
  const key = (i: number, j: number) => Math.min(i, j) + "-" + Math.max(i, j);
  const shown = (i: number) => N[i][0] < 12 && Math.abs(N[i][1]) < 38;
  const cands = live.filter(({ l }) => shown(l[0]) || shown(l[1]));
  if (!cands.length) return;
  const h = (x: number) => Math.abs(Math.sin(x * 78.233 + T * 3.1) * 43758.5453) % 1;
  const has = new Set(S.links.map(([i, j]) => key(i, j)));
  let out: { l: Link; k: number } | null = null;
  let o: { i: number; j: number } | null = null;
  for (let tries = 0; tries < 12 && !o; tries++) {
    out = cands[Math.floor(h(1 + tries) * cands.length)];
    const [a, b] = out.l;
    const k0 = out.k;
    const alive = S.links.filter((_, k) => k !== k0 && S.state[k].w1 === 1);
    const par = N.map((_, i) => i);
    const f = (x: number): number => (par[x] === x ? x : (par[x] = f(par[x])));
    alive.forEach(([i, j]) => (par[f(i)] = f(j)));
    const adj = N.map(() => new Set<number>());
    alive.forEach(([i, j]) => {
      adj[i].add(j);
      adj[j].add(i);
    });
    const mx = (N[a][0] + N[b][0]) / 2;
    const my = (N[a][1] + N[b][1]) / 2;
    const opts = S.pairs
      .filter(
        ([i, j]) => !has.has(key(i, j)) && f(i) !== f(j) && adj[i].size < 3 && adj[j].size < 3 && ![...adj[i]].some((z) => adj[j].has(z)),
      )
      .map(([i, j]) => ({ i, j, d: Math.hypot((N[i][0] + N[j][0]) / 2 - mx, (N[i][1] + N[j][1]) / 2 - my) }))
      .filter((x) => x.d < 9.5)
      .sort((p, q) => p.d - q.d);
    if (opts.length) o = opts[Math.floor(h(40 + tries) * Math.min(2, opts.length))];
  }
  if (!o || !out) return;
  const [e1, e2] = S.neckFor(o.i, o.j);
  S.links.push([o.i, o.j, e1, e2]);
  S.state.push({ w0: 0, w1: 1, t0: T, dur: 9 });
  S.state[out.k] = { w0: 1, w1: 0, t0: T + 4.5, dur: 9 };
}

export type BandOptions = {
  seed: number; // which band: 1414 is the footer's
  zoom: number; // 1 = the footer's size
  top: number; // where the top of the discs sits, as a share of the height
  fade: boolean; // fade out towards the bottom, as in the footer
  clear: number; // with fade: the px kept clear at the bottom
  ink: [number, number, number]; // 0-1
};

export const BAND_DEFAULTS: BandOptions = { seed: 1414, zoom: 1, top: TOP, fade: true, clear: 0, ink: [0.5, 0.5, 0.5] };

export type Band = {
  /** Sizes the canvas: css px and device pixel ratio. */
  layout(w: number, h: number, dpr: number): void;
  /** Draws the band at a time in seconds; with motion, necks slide as time goes on. */
  draw(time: number, motion?: boolean): void;
  set(o: Partial<BandOptions>): void;
  /** Starts the band again from its first state. */
  reset(): void;
};

/** The band on a canvas, driven from outside: the footer and the brand studio both use it. */
export function createBand(canvas: HTMLCanvasElement, options: Partial<BandOptions> = {}): Band | null {
  const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const o: BandOptions = { ...BAND_DEFAULTS, ...options };

  const shader = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = {
    res: U("res"),
    dpr: U("dpr"),
    px: U("px"),
    org: U("org"),
    fadeEnd: U("fadeEnd"),
    ink: U("ink"),
    nN: U("nN"),
    nL: U("nL"),
    nodes: U("nodes"),
    links: U("links"),
    shapeA: U("shapeA"),
    shapeB: U("shapeB"),
  };

  let S = buildScene(o.seed);
  const uN = new Float32Array(MAXN * 4);
  const uL = new Float32Array(MAXL * 4);
  const uA = new Float32Array(MAXN * 4);
  const uB = new Float32Array(MAXN * 4);
  let remap = new Int32Array(S.nodes.length);

  let w = 1;
  let h = 1;
  let dpr = 1;
  let unit = 1; // css px per logo unit

  const uniforms = () => {
    unit = ((h * (1 - o.top)) / DEPTH) * o.zoom;
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform1f(u.dpr, dpr);
    gl.uniform1f(u.px, unit * dpr);
    // the top of the discs (logo x = -3.1) sits at o.top of the height, the band is centred across
    gl.uniform2f(u.org, (w / 2) * dpr, (h * o.top + 3.3 * unit) * dpr);
    gl.uniform1f(u.fadeEnd, o.fade ? h - o.clear + 8 : 1e6);
    gl.uniform3f(u.ink, o.ink[0], o.ink[1], o.ink[2]);
  };

  const draw = (T: number, motion = true) => {
    if (motion) slide(S, T);
    // discs: the common drift (neighbours move together, so the gap holds)
    const P = S.nodes.map(
      ([x, y, r]) => [x + 0.48 * Math.sin(T * 0.23 + y * 0.05 + x * 0.025), y + 0.48 * Math.cos(T * 0.2 + y * 0.04 - x * 0.03), r] as Node,
    );
    // only the discs that can touch the canvas go to the shader
    const half = w / 2 / unit + 5;
    const deep = (h * (1 - o.top)) / unit + 5;
    let n = 0;
    P.forEach(([x, y, r], i) => {
      if (x > deep || Math.abs(y) > half || n >= MAXN) {
        remap[i] = -1;
        return;
      }
      remap[i] = n;
      uN[n * 4] = x;
      uN[n * 4 + 1] = y;
      uN[n * 4 + 2] = r;
      const f = S.shape[i];
      uA.set(f.slice(0, 4), n * 4);
      uB.set(f.slice(4, 7), n * 4);
      n++;
    });
    let nl = 0;
    S.links.forEach(([a, b, e1, e2], l) => {
      if (remap[a] < 0 || remap[b] < 0 || nl >= MAXL) return;
      const rg = (S.rank[a] + S.rank[b]) / 2;
      const k = 0.94 + 0.12 * smooth(0.5 + 0.5 * Math.sin(T * 0.4 - rg * 0.55));
      const A = P[a];
      const B = P[b];
      const Ld = Math.hypot(A[0] - B[0], A[1] - B[1]);
      const rM = (A[2] + B[2]) / 2;
      const st = S.state[l];
      const wt = st.w0 + (st.w1 - st.w0) * smoother(Math.min(1, Math.max(0, (T - st.t0) / st.dur)));
      const g2 = Math.max(0.03, (Ld - A[2] - B[2]) / 2 + 0.002);
      const hl = Math.abs(Math.sin((a * 131 + b * 17) * 12.9898) * 43758.5453) % 1;
      const kl = hl < 0.4 ? 1 + 0.07 * Math.sin(T * ((2 * Math.PI) / (5 + hl * 15)) + hl * 40) : 1;
      const FIL = 0.12;
      const ce = (e: number) => {
        const ee = Math.min(thin(e) * k * kl, rM * 0.92);
        if (wt >= 0.2) return rhoFor(Ld, rM, FIL + ((ee - FIL) * (wt - 0.2)) / 0.8);
        const rf = rhoFor(Ld, rM, FIL);
        return g2 + (rf - g2) * (wt / 0.2);
      };
      uL[nl * 4] = remap[a];
      uL[nl * 4 + 1] = remap[b];
      uL[nl * 4 + 2] = ce(e1);
      uL[nl * 4 + 3] = ce(e2);
      nl++;
    });
    gl.uniform1i(u.nN, n);
    gl.uniform1i(u.nL, nl);
    gl.uniform4fv(u.nodes, uN);
    gl.uniform4fv(u.links, uL);
    gl.uniform4fv(u.shapeA, uA);
    gl.uniform4fv(u.shapeB, uB);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const reset = () => {
    S = buildScene(o.seed);
    remap = new Int32Array(S.nodes.length);
  };

  return {
    layout(nw, nh, ndpr) {
      w = nw;
      h = nh;
      dpr = ndpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      uniforms();
    },
    draw,
    set(next) {
      const seed = next.seed !== undefined && next.seed !== o.seed;
      Object.assign(o, next);
      if (seed) reset();
      uniforms();
    },
    reset,
  };
}

/** "rgb(r g b)" in 0-255, or "color(srgb r g b)" in 0-1 once color-mix is resolved, to 0-1. */
function cssInk(el: Element): [number, number, number] {
  const css = getComputedStyle(el).color;
  const m = (css.match(/[\d.]+/g) ?? ["0.5", "0.5", "0.5"]).map(Number);
  const k = css.startsWith("color(") ? 1 : 255;
  return [m[0] / k, m[1] / k, m[2] / k];
}

export function startFootBand(host: HTMLElement, canvas: HTMLCanvasElement): () => void {
  const band = createBand(canvas);
  if (!band) return () => {};
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let w = 0;
  let h = 0;
  let time = 0;
  let prev = 0;
  let raf = 0;
  let visible = false;

  const layout = () => {
    w = host.clientWidth;
    h = host.clientHeight;
    const clear = parseFloat(getComputedStyle(host).getPropertyValue("--clear")) || 0;
    band.set({ clear, ink: cssInk(canvas) });
    band.layout(w, h, Math.min(2, window.devicePixelRatio || 1));
  };
  const draw = () => band.draw(time, !reduce);

  const frame = (now: number) => {
    time += prev ? Math.min(0.05, (now - prev) / 1000) : 0;
    prev = now;
    draw();
    raf = visible ? requestAnimationFrame(frame) : 0;
  };
  const start = () => {
    if (reduce || raf || !visible) return;
    prev = 0;
    raf = requestAnimationFrame(frame);
  };

  layout();
  draw();

  const resize = new ResizeObserver(() => {
    if (host.clientWidth !== w || host.clientHeight !== h) {
      layout();
      draw();
    }
  });
  resize.observe(host);
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
  });
  seen.observe(host);
  const onTheme = () => {
    band.set({ ink: cssInk(canvas) });
    draw();
  };
  window.addEventListener("biogl:theme", onTheme);

  return () => {
    cancelAnimationFrame(raf);
    resize.disconnect();
    seen.disconnect();
    window.removeEventListener("biogl:theme", onTheme);
  };
}
