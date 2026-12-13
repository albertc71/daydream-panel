// The small creatures and moving things that belong to a place: flocks over
// the sky and sparrows on the fence, crows on wires, an owl after dark, ducks
// and koi on the water, smoke from chimneys, a plane far up. Each kind lives
// on a depth layer in the place's own geometry, comes and goes on its own,
// and answers a tap in its own small way.

import { type RGB, TAU, css, hsl, mix, rgb } from "./color";
import type { BubbleKind } from "./figure-kit";
import { chance, int, pick, range, rand } from "./rng";
import type { BurstOptions, Layer } from "./stage";
import type { Lamp, LayerName, LifeKind, Scene, Spot } from "./world";

export type LifeHost = {
  readonly scene: Scene;
  /** A point on the screen in a depth layer's own coordinates, as parallax has moved that layer. */
  toLayer: (layer: LayerName, x: number, y: number) => [number, number];
  /** A point in a depth layer's own coordinates back on the screen. */
  fromLayer: (layer: LayerName, x: number, y: number) => [number, number];
  /** Sparkles or dots at a screen point. */
  burst: (x: number, y: number, count: number, options?: BurstOptions) => void;
  /** A short line in the caption, such as "The owl hoots". */
  moment: (text: string, seconds?: number) => void;
  /** The walkers turn to a screen x and react. */
  lookAt: (x: number, kind?: BubbleKind) => void;
  /** Optional sound callback when a creature is tapped. */
  sound?: (kind: LifeKind | "birds" | "perched", x: number) => void;
};

// --- what a creature is ---------------------------------------------------------------

/** Every kind a place may list, plus the flocks and perching songbirds a place with birds has. */
type Kind = LifeKind | "birds" | "perched";

/** Kind-specific contact shadows restricted strictly to grounded critters and non-airborne modes. */
const GROUND_SHADOW: Partial<Record<Kind, { rx: number; ry: number; modes: readonly Mode[] }>> = {
  cat: { rx: 2.8, ry: 0.85, modes: ["walk", "sit", "rest", "sleep", "look"] },
  deer: { rx: 4.2, ry: 1.1, modes: ["walk", "graze", "look", "rest", "sit", "sleep"] },
  crabs: { rx: 2.1, ry: 0.65, modes: ["walk", "rest", "sit"] },
  snail: { rx: 1.9, ry: 0.6, modes: ["walk", "rest", "sit"] },
  squirrel: { rx: 2.1, ry: 0.65, modes: ["walk", "sit", "rest"] },
  frogs: { rx: 1.9, ry: 0.65, modes: ["sit", "rest"] },
};

type Mode =
  | "sit"
  | "in"
  | "out"
  | "fly"
  | "walk"
  | "rest"
  | "hide"
  | "hop"
  | "run"
  | "climb"
  | "down"
  | "swim"
  | "jump"
  | "flee"
  | "sleep"
  | "soar"
  | "hover"
  | "dart"
  | "buzz"
  | "go"
  | "graze"
  | "look"
  | "gather"
  | "emit";

type Perch = { x: number; y: number; layer: LayerName; who: Critter | null; roof: boolean; tree: boolean; ground: boolean };

type Critter = {
  kind: Kind;
  /** A variety within the kind: a perched gull, a duckling, a fawn. */
  tag: string;
  layer: LayerName;
  /** Where it is, in its layer's own coordinates: its feet, or its middle for a flier. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where it is headed, sits or circles. */
  hx: number;
  hy: number;
  /** Where a flight set out from, or a kind's own spare numbers. */
  ax: number;
  ay: number;
  /** Size for depth and variety; drawings are in scene units times this. */
  k: number;
  dir: number;
  phase: number;
  age: number;
  mode: Mode;
  timer: number;
  /** A small gesture now playing, and its seconds left. */
  act: string;
  actT: number;
  /** Which look, 0 to 1 or an index. */
  v: number;
  /** Seconds it stays before it leaves on its own. */
  stay: number;
  group: number;
  lead: Critter | null;
  perch: Perch | null;
  fadeIn: boolean;
  gone: boolean;
};

type Wisp = { x: number; y: number; vx: number; vy: number; r: number; grow: number; age: number; life: number; peak: number; k: number; layer: LayerName; color: string; ring: boolean; sway: number };
type Ripple = { x: number; y: number; layer: LayerName; age: number; k: number };
type Pad = { x: number; y: number; k: number; turn: number; who: Critter | null; bloom: boolean };

type Def = {
  /** Whether it is about in this scene at all. */
  about: (h: Habitat) => boolean;
  /** How many arrive with the scene (calls to add). */
  start: (h: Habitat) => number;
  /** The most there may be at once; another arrives only below it. */
  most: (h: Habitat) => number;
  /** Seconds between arrivals. */
  every: [number, number];
  /** How far from its middle a tap still touches it, in scene units. */
  reach: number;
  /** How high its middle is above its feet, in scene units. */
  lift: number;
  /** One more, or one more group; fresh means the scene just began, so it is already settled in view. */
  add: (h: Habitat, fresh: boolean) => void;
  update: (h: Habitat, c: Critter, dt: number) => void;
  draw: (h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) => void;
  tap: (h: Habitat, c: Critter) => void;
  /** A loud moment at x in the critter's own layer. */
  startle?: (h: Habitat, c: Critter, x: number) => void;
};

/** How large a creature draws on each layer. */
const DEPTH: Record<LayerName, number> = { sky: 1, far: 0.55, mid: 0.75, near: 1, front: 1.15 };
/** Where its dots and sparkles draw so they are not hidden behind the layers in front of it. */
const BURST: Record<LayerName, Layer> = { sky: "sky", far: "far", mid: "ground", near: "ground", front: "front" };

const ease = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const coin = () => (rand() < 0.5 ? 1 : -1);
/** 0 to 1 and back over a gesture's seconds. */
const arc = (c: Critter, total: number) => Math.sin(clamp(1 - c.actT / total, 0, 1) * Math.PI);

// --- the place's life, as a whole ----------------------------------------------------------

class Habitat {
  readonly s: Scene;
  readonly u: number;
  all: Critter[] = [];
  wisps: Wisp[] = [];
  ripples: Ripple[] = [];
  pads: Pad[] = [];
  perches: Perch[];
  lamps: Lamp[];
  flowers: Spot[];
  trees: Spot[];
  kinds: Kind[] = [];
  next = new Map<Kind, number>();
  wind: number;
  private groups = 0;
  private inks = new Map<number, string>();

  constructor(readonly host: LifeHost) {
    const s = host.scene;
    this.s = s;
    this.u = s.u;
    this.wind = s.wind;
    this.perches = makePerches(s);
    this.lamps = litLamps(s);
    this.flowers = s.spots.filter((sp) => sp.kind === "flowers");
    this.trees = s.spots.filter((sp) => sp.kind === "tree" && (sp.layer ?? "near") === "near");
    const wanted = new Set<Kind>(s.life);
    if (s.birds) {
      wanted.add("birds");
      wanted.add("perched");
    }
    for (const kind of KINDS) {
      if (!wanted.has(kind)) continue;
      const def = DEFS[kind];
      if (!def.about(this)) continue;
      this.kinds.push(kind);
      const n = def.start(this);
      for (let i = 0; i < n; i++) def.add(this, true);
      this.next.set(kind, range(rand, def.every[0], def.every[1]) * 0.5);
    }
  }

  // --- the frame

  update(dt: number, gust: number) {
    this.wind = this.s.wind + gust * 0.6;
    for (const kind of this.kinds) {
      let left = (this.next.get(kind) ?? 0) - dt;
      if (left <= 0) {
        const def = DEFS[kind];
        if (this.count(kind) < def.most(this)) def.add(this, false);
        left = range(rand, def.every[0], def.every[1]);
      }
      this.next.set(kind, left);
    }
    for (const c of this.all) {
      c.age += dt;
      if (c.actT > 0) {
        c.actT -= dt;
        if (c.actT <= 0) {
          c.actT = 0;
          c.act = "";
        }
      }
      DEFS[c.kind].update(this, c, dt);
    }
    let n = 0;
    for (const c of this.all) {
      if (c.gone) {
        this.release(c);
        for (const p of this.pads) if (p.who === c) p.who = null;
      } else this.all[n++] = c;
    }
    this.all.length = n;
    // Ground creatures further back draw first.
    if (n > 1) this.all.sort((a, b) => a.y - b.y);
    this.updateWisps(dt);
    for (const r of this.ripples) r.age += dt;
    if (this.ripples.length) this.ripples = this.ripples.filter((r) => r.age < 1.1);
  }

  private updateWisps(dt: number) {
    const u = this.u;
    let n = 0;
    for (const w of this.wisps) {
      w.age += dt;
      if (w.age >= w.life) continue;
      const lean = this.wind * 0.32 * w.k * Math.min(1, w.age * 0.8);
      w.x += (w.vx + lean) * dt + Math.sin(w.age * 1.7 + w.sway) * 0.9 * u * w.k * dt;
      w.y += w.vy * dt;
      w.vy *= 1 - Math.min(1, dt * 0.25);
      w.r += w.grow * dt;
      this.wisps[n++] = w;
    }
    this.wisps.length = n;
  }

  draw(ctx: CanvasRenderingContext2D, layer: LayerName) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const u = this.u;
    if (this.pads.length && this.waterLayer() === layer) drawPads(this, ctx);
    for (const r of this.ripples) {
      if (r.layer !== layer) continue;
      const p = r.age / 1.1;
      ctx.strokeStyle = css([240, 248, 255], 0.65 * (1 - p));
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, (1.5 + p * 9) * u * r.k, (0.5 + p * 2.6) * u * r.k, 0, 0, TAU);
      ctx.stroke();
    }
    for (const w of this.wisps) {
      if (w.layer !== layer) continue;
      const a = w.peak * Math.min(1, w.age / 0.4) * Math.pow(1 - w.age / w.life, 1.3);
      if (a < 0.01) continue;
      ctx.globalAlpha = a;
      ctx.beginPath();
      if (w.ring) {
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 0.9 * u * w.k;
        ctx.ellipse(w.x, w.y, w.r, w.r * 0.38, 0, 0, TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = w.color;
        ctx.arc(w.x, w.y, w.r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const c of this.all) {
      if (c.layer !== layer) continue;
      const alpha = c.fadeIn && c.age < 1 ? c.age : 1;
      ctx.globalAlpha = alpha;
      const shadow = GROUND_SHADOW[c.kind];
      if (shadow && shadow.modes.includes(c.mode)) {
        ctx.fillStyle = css([12, 16, 36], 0.16 * alpha);
        ctx.beginPath();
        ctx.ellipse(c.x, c.y - 0.2, shadow.rx * u * c.k, shadow.ry * u * c.k, 0, 0, TAU);
        ctx.fill();
      }
      DEFS[c.kind].draw(this, ctx, c);
    }
    ctx.restore();
  }

  tap(x: number, y: number): boolean {
    const u = this.u;
    let best: Critter | null = null;
    let bestD = 1;
    for (const c of this.all) {
      if (c.gone) continue;
      const def = DEFS[c.kind];
      const [lx, ly] = this.host.toLayer(c.layer, x, y);
      const r = def.reach * u * Math.max(0.75, c.k);
      const d = Math.hypot(lx - c.x, ly - (c.y - def.lift * c.k * u)) / r;
      if (d < bestD) {
        best = c;
        bestD = d;
      }
    }
    if (best) {
      DEFS[best.kind].tap(this, best);
      this.host.sound?.(best.kind, x);
      return true;
    }
    // Koi come to a tap on their water, as if it were food; the water still splashes.
    const w = this.s.water;
    if (w && this.kinds.includes("koi")) {
      const [lx, ly] = this.host.toLayer(this.waterLayer(), x, y);
      if (lx >= w.left && lx <= w.right && ly >= w.top && ly <= w.bottom) {
        for (const c of this.all) if (c.kind === "koi") gatherKoi(c, lx, ly);
      }
    }
    return false;
  }

  startle(x: number) {
    for (const c of this.all) {
      const def = DEFS[c.kind];
      if (!def.startle || c.gone) continue;
      def.startle(this, c, this.host.toLayer(c.layer, x, 0)[0]);
    }
  }

  // --- helpers the kinds share

  group() {
    return ++this.groups;
  }

  count(kind: Kind) {
    let n = 0;
    for (const c of this.all) if (c.kind === kind && !c.gone) n++;
    return n;
  }

  spawn(kind: Kind, layer: LayerName, x: number, y: number, k: number): Critter {
    const c: Critter = {
      kind,
      tag: "",
      layer,
      x,
      y,
      vx: 0,
      vy: 0,
      hx: x,
      hy: y,
      ax: 0,
      ay: 0,
      k,
      dir: coin(),
      phase: rand() * TAU,
      age: 0,
      mode: "sit",
      timer: 0,
      act: "",
      actT: 0,
      v: rand(),
      stay: Infinity,
      group: 0,
      lead: null,
      perch: null,
      fadeIn: false,
      gone: false,
    };
    this.all.push(c);
    return c;
  }

  /** A raw color under the hour's light, as a CSS string; k 1 is the land's full tint. */
  ink(hex: number, k = 0.7): string {
    const key = hex + 16777216 * Math.round(k * 20);
    let v = this.inks.get(key);
    if (v === undefined) {
      v = css(this.s.tint(rgb(hex), k));
      this.inks.set(key, v);
    }
    return v;
  }

  /** A creature's point on the screen, lift units above its feet. */
  screen(c: Critter, lift = 0): [number, number] {
    return this.host.fromLayer(c.layer, c.x, c.y - lift * c.k * this.u);
  }

  burst(c: Critter, lift: number, n: number, o: BurstOptions) {
    const [x, y] = this.screen(c, lift);
    this.host.burst(x, y, n, { layer: BURST[c.layer], ...o });
  }

  say(c: Critter, line: string, bubble: BubbleKind) {
    const [x] = this.screen(c);
    this.host.moment(line, 4);
    this.host.lookAt(x, bubble);
  }

  /** Past the edges by m units: gone from view. */
  out(c: Critter, m = 16) {
    const u = this.u;
    return c.x < -m * u || c.x > this.s.W + m * u || c.y < -m * u * 1.5 || c.y > this.s.H + m * u;
  }

  /** A y on the strip of ground behind the walkers. */
  backY() {
    return range(rand, this.s.groundTop + 2 * this.u, this.s.bandTop - 0.5 * this.u);
  }

  /** A y on the strip of ground in front of the walkers' feet. */
  frontY() {
    return range(rand, this.s.bandBottom + 1.5 * this.u, this.s.H - 1.2 * this.u);
  }

  /** Just past the edge a creature moving in dir enters from. */
  edge(dir: number, m = 10) {
    return dir > 0 ? -m * this.u : this.s.W + m * this.u;
  }

  perch(test: (p: Perch) => boolean, order?: (a: Perch, b: Perch) => number): Perch | null {
    const free = this.perches.filter((p) => !p.who && test(p));
    if (!free.length) return null;
    return order ? free.sort(order)[0] : pick(rand, free);
  }

  release(c: Critter) {
    if (c.perch && c.perch.who === c) c.perch.who = null;
    c.perch = null;
  }

  waterLayer(): LayerName {
    return this.s.water?.layer ?? "near";
  }

  /** A point on the water between f0 and f1 of the way from its far edge to its near edge. */
  waterAt(f0: number, f1: number): [number, number] {
    const w = this.s.water;
    if (!w) return [this.s.W / 2, this.s.groundTop];
    const m = Math.min(5 * this.u, (w.right - w.left) * 0.2);
    return [range(rand, w.left + m, w.right - m), lerp(w.top, w.bottom, range(rand, f0, f1))];
  }

  /** How near a point on the water is: 0 at its far edge, 1 at its near edge. */
  waterNear(y: number) {
    const w = this.s.water;
    return w ? clamp((y - w.top) / Math.max(1, w.bottom - w.top), 0, 1) : 1;
  }

  /** The water runs off the side of the view a creature moving in dir is heading for. */
  waterOpen(dir: number) {
    const w = this.s.water;
    if (!w) return false;
    return dir > 0 ? w.right >= this.s.W - 2 : w.left <= 2;
  }

  splash(layer: LayerName, x: number, y: number, k: number) {
    this.ripples.push({ x, y, layer, age: 0, k });
    const [sx, sy] = this.host.fromLayer(layer, x, y);
    const u = this.u;
    this.host.burst(sx, sy, 4, { kind: "dot", speed: 8 * u * k, life: 0.5, color: [225, 240, 255], size: 0.6 * k, gravity: 50 * u, up: 10 * u * k, layer: BURST[layer] });
  }

  wisp(layer: LayerName, x: number, y: number, k: number, o: { vx?: number; vy: number; r: number; grow: number; life: number; peak: number; color: string; ring?: boolean }) {
    if (this.wisps.length > 90) return;
    this.wisps.push({ x, y, vx: o.vx ?? 0, vy: o.vy, r: o.r, grow: o.grow, age: 0, life: o.life, peak: o.peak, k, layer, color: o.color, ring: !!o.ring, sway: rand() * TAU });
  }
}

function makePerches(s: Scene): Perch[] {
  const list: Perch[] = s.perches.map((p) => ({ x: p.x, y: p.y, layer: p.layer, who: null, roof: false, tree: false, ground: false }));
  for (const sp of s.spots) {
    const layer = sp.layer ?? "near";
    if (layer === "far" || layer === "sky") continue;
    if (sp.kind === "house") {
      // The roof's ridge, as the house painter draws it above its box.
      list.push({ x: sp.x, y: sp.y - sp.h / 2 - Math.max(0, sp.w - 4) * 0.225, layer, who: null, roof: true, tree: false, ground: false });
    } else if (sp.kind === "tree" && !s.perches.some((p) => Math.abs(p.x - sp.x) < sp.w / 2 && Math.abs(p.y - sp.y) < sp.h)) {
      list.push({ x: sp.x + sp.w * 0.22 * coin(), y: sp.y + sp.h * 0.3, layer, who: null, roof: false, tree: true, ground: false });
    }
  }
  return list.filter((p) => p.x > 2 * s.u && p.x < s.W - 2 * s.u);
}

function litLamps(s: Scene): Lamp[] {
  const near = (l: Lamp) => {
    const L = l.layer ?? "near";
    return L === "near" || L === "front" ? 2 : L === "mid" ? 1 : 0;
  };
  return s.lamps
    .filter((l) => l.on && !l.blink && near(l) > 0)
    .sort((a, b) => near(b) - near(a) || b.size - a.size)
    .slice(0, 3);
}

// --- shared ways of moving ------------------------------------------------------------------

/** Flies in to a perch from off to one side, or is already sitting there in a fresh scene. */
function land(h: Habitat, c: Critter, p: Perch, fresh: boolean, speed: number) {
  const u = h.u;
  c.perch = p;
  p.who = c;
  c.hx = p.x;
  c.hy = p.y;
  c.layer = p.layer;
  if (fresh) {
    c.x = p.x;
    c.y = p.y;
    c.mode = "sit";
    c.timer = range(rand, 25, 80);
    return;
  }
  c.dir = coin();
  c.ax = h.edge(c.dir, 12);
  c.ay = p.y - range(rand, 16, 34) * u;
  c.x = c.ax;
  c.y = c.ay;
  c.mode = "in";
  c.timer = 0;
  c.vx = 1 / Math.max(1.2, Math.abs(p.x - c.ax) / (speed * u * c.k));
}

/** Sits on its perch doing small things now and then, until it flies off. */
function percher(h: Habitat, c: Critter, dt: number, acts: readonly string[], beat: number, leaves = true) {
  const u = h.u;
  if (c.mode === "in") {
    c.timer = Math.min(1, c.timer + c.vx * dt);
    const p = c.timer;
    c.x = lerp(c.ax, c.hx, p);
    c.y = lerp(c.ay, c.hy, ease(p)) - Math.sin(p * Math.PI) * 3 * u * c.k;
    c.phase += dt * beat;
    if (p >= 1) {
      c.mode = "sit";
      c.timer = range(rand, 25, 80);
      c.ax = 0;
      c.ay = 0;
      c.act = "";
      c.actT = 0;
    }
    return;
  }
  if (c.mode === "sit") {
    c.timer -= dt;
    if (!c.act && chance(rand, dt * 0.6)) {
      const a = pick(rand, acts);
      if (a === "turn") c.dir = -c.dir;
      else {
        c.act = a;
        c.actT = ACT_TIME[a] ?? 0.5;
      }
    }
    if (c.act === "walk" && c.perch?.ground) {
      c.x = clamp(c.x + c.dir * 3 * u * c.k * dt, 6 * u, h.s.W - 6 * u);
      c.perch.x = c.x;
    }
    if (leaves && c.timer <= 0) takeOff(h, c, coin());
    return;
  }
  // Flying off.
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.vy += (-3 * u - c.vy) * Math.min(1, dt * 0.7);
  c.phase += dt * beat;
  if (h.out(c, 20)) c.gone = true;
}

function takeOff(h: Habitat, c: Critter, dir: number) {
  h.release(c);
  c.mode = "out";
  c.dir = dir;
  c.act = "";
  c.actT = 0;
  c.vx = dir * range(rand, 26, 36) * h.u * c.k;
  c.vy = -range(rand, 14, 22) * h.u * c.k;
}

const ACT_TIME: Record<string, number> = { peck: 0.5, hop: 0.35, caw: 0.6, preen: 1.2, walk: 1.6, cry: 0.7, look: 1.2 };

/** Beats its wings for a while, then glides with them held up a little. */
function wingbeat(c: Critter, dt: number, speed: number) {
  c.timer -= dt;
  if (c.timer <= 0) {
    c.act = c.act === "glide" ? "" : "glide";
    c.timer = c.act ? range(rand, 0.8, 2) : range(rand, 1.2, 3.2);
  }
  if (c.act !== "glide") c.phase += dt * speed;
}

/** A point a butterfly might flutter to: over the grass or down on it. */
function flutterPoint(h: Habitat): [number, number] {
  const { s, u } = h;
  if (h.flowers.length && chance(rand, 0.5)) {
    const [, x, y] = flowerPoint(h, "near");
    return [x, y];
  }
  return [range(rand, 8 * u, s.W - 8 * u), chance(rand, 0.5) ? h.backY() : range(rand, s.groundTop - 20 * u, s.groundTop - 2 * u)];
}

/** A flower to visit: one of the place's flower beds, or somewhere on the grass. */
function flowerPoint(h: Habitat, layer?: LayerName): [LayerName, number, number] {
  const beds = layer ? h.flowers.filter((f) => (f.layer ?? "near") === layer) : h.flowers;
  if (beds.length) {
    const f = pick(rand, beds);
    return [f.layer ?? "near", f.x + range(rand, -0.45, 0.45) * f.w, f.y + range(rand, -0.4, 0.4) * f.h];
  }
  return ["near", range(rand, 8 * h.u, h.s.W - 8 * h.u), chance(rand, 0.5) ? h.backY() : h.frontY()];
}

function gatherKoi(c: Critter, x: number, y: number) {
  c.mode = "gather";
  c.hx = x + range(rand, -2, 2);
  c.hy = y + range(rand, -1, 1);
  c.timer = range(rand, 3.5, 5);
}

/** Into a layer's coordinates at a creature's feet, scaled to its size and facing its way. */
function pose(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter, dy = 0, flip = true) {
  const k = c.k * h.u;
  ctx.save();
  ctx.translate(c.x, c.y - dy * k);
  ctx.scale(flip ? c.dir * k : k, k);
}

// --- the kinds -----------------------------------------------------------------------------

const SPARROW_ACTS = ["peck", "hop", "turn", "preen", "", ""] as const;
const CROW_ACTS = ["caw", "peck", "turn", "hop", "", ""] as const;
const GROUND_CROW_ACTS = ["caw", "peck", "peck", "turn", "walk", "walk"] as const;
const GULL_ACTS = ["cry", "turn", "preen", "", ""] as const;

const birds: Def = {
  about: (h) => h.s.wx.precip !== "storm",
  start: () => (chance(rand, 0.6) ? 1 : 0),
  most: () => 1,
  every: [18, 45],
  reach: 6,
  lift: 0,
  add(h, fresh) {
    const { s, u } = h;
    const dir = coin();
    const k = chance(rand, 0.4) ? range(rand, 0.55, 0.7) : range(rand, 0.85, 1.1);
    const n = int(rand, 3, 6);
    const x0 = fresh ? range(rand, s.W * 0.2, s.W * 0.8) : h.edge(dir, 8);
    const y0 = s.horizon * range(rand, 0.15, 0.6);
    const vx = dir * range(rand, 16, 24) * u * k;
    const g = h.group();
    for (let i = 0; i < n; i++) {
      const rank = Math.ceil(i / 2);
      const side = i % 2 ? 1 : -1;
      const c = h.spawn("birds", "sky", x0 - dir * rank * 6 * u * k + range(rand, -1, 1) * u, y0 + side * rank * 2.4 * u * k + range(rand, -0.8, 0.8) * u, k);
      c.vx = vx * range(rand, 0.97, 1.03);
      c.dir = dir;
      c.group = g;
      c.mode = "fly";
      c.timer = range(rand, 0.3, 3);
    }
  },
  update(h, c, dt) {
    const u = h.u;
    c.x += c.vx * dt;
    c.y += c.vy * dt + Math.sin(c.age * 1.3 + c.v * TAU) * 0.8 * u * dt;
    if (c.mode === "flee") c.vy += (-3 * u - c.vy) * Math.min(1, dt * 0.6);
    wingbeat(c, dt, c.mode === "flee" ? 16 : 10);
    if (h.out(c, 30)) c.gone = true;
  },
  draw(h, ctx, c) {
    flyer(h, ctx, c, h.ink(0x2a3040, 0.6), 5.2, 0.7);
  },
  tap(h, c) {
    for (const b of h.all) if (b.kind === "birds" && b.group === c.group) scare(h, b, b.dir);
    h.say(c, "The birds wheel away", "music");
  },
  startle(h, c) {
    scare(h, c, c.dir);
  },
};

/** A flock bird hurries off, climbing. */
function scare(h: Habitat, c: Critter, dir: number) {
  if (c.mode === "flee") return;
  c.mode = "flee";
  c.dir = dir;
  c.vx = dir * Math.abs(c.vx) * 1.9;
  c.vy = -range(rand, 14, 22) * h.u * c.k;
  c.act = "";
}

const perched: Def = {
  about: (h) => h.perches.length > 0 && h.s.wx.precip !== "storm",
  start: (h) => Math.min(int(rand, 1, 2), h.perches.length),
  most: (h) => Math.min(3, Math.ceil(h.perches.length / 2)),
  every: [10, 24],
  reach: 5,
  lift: 1.6,
  add(h, fresh) {
    const p = h.perch((p) => !p.ground);
    if (!p) return;
    const c = h.spawn("perched", p.layer, p.x, p.y, DEPTH[p.layer] * range(rand, 0.9, 1.1));
    land(h, c, p, fresh, 24);
  },
  update(h, c, dt) {
    percher(h, c, dt, SPARROW_ACTS, 22);
  },
  draw(h, ctx, c) {
    if (c.mode === "sit") songbird(h, ctx, c);
    else flyer(h, ctx, c, h.ink(SONGBIRDS[songbirdOf(c)].back, 0.6), 4.6, 0.75);
  },
  tap(h, c) {
    const [x] = h.screen(c);
    h.burst(c, 1.5, 3, { kind: "dot", speed: 10 * h.u, life: 0.8, gravity: 16 * h.u, size: 0.6, color: h.s.tint(rgb(SONGBIRDS[songbirdOf(c)].back), 0.5) });
    takeOff(h, c, x < h.s.W / 2 ? 1 : -1);
    h.say(c, SONGBIRDS[songbirdOf(c)].line, "note");
  },
  startle(h, c, x) {
    if (c.mode === "sit" || c.mode === "in") takeOff(h, c, c.x < x ? -1 : 1);
  },
};

const SONGBIRDS = [
  { back: 0x9a7048, belly: 0xeadcc4, head: 0x7a5236, line: "A sparrow takes off" },
  { back: 0x8aae4a, belly: 0xe8eccc, head: 0x7a9e3a, line: "A white-eye flits away" },
  { back: 0x4a7ad0, belly: 0xf0a060, head: 0x3a68c0, line: "A bluebird flies off" },
];
const songbirdOf = (c: Critter) => (c.v < 0.5 ? 0 : c.v < 0.78 ? 1 : 2);

const crows: Def = {
  about: (h) => !h.s.light.dark,
  start: () => int(rand, 2, 3),
  most: (h) => (h.perches.length >= 4 ? 4 : 3),
  every: [12, 28],
  reach: 6,
  lift: 2,
  add(h, fresh) {
    const { s, u } = h;
    let p = chance(rand, 0.75) ? h.perch((p) => !p.ground) : null;
    // No perch free: down on the ground, pecking.
    if (!p) {
      p = { x: range(rand, s.W * 0.08, s.W * 0.92), y: h.backY(), layer: "near", who: null, roof: false, tree: false, ground: true };
    }
    const c = h.spawn("crows", p.layer, p.x, p.y, DEPTH[p.layer] * range(rand, 0.92, 1.08));
    land(h, c, p, fresh, 20);
    c.dir = fresh ? coin() : c.dir;
    if (p.ground) c.y = c.y + 0 * u;
  },
  update(h, c, dt) {
    percher(h, c, dt, c.perch?.ground ? GROUND_CROW_ACTS : CROW_ACTS, 8);
  },
  draw(h, ctx, c) {
    if (c.mode === "sit") crow(h, ctx, c);
    else flyer(h, ctx, c, h.ink(0x1c1e26, 0.5), 7.4, 1.05);
  },
  tap(h, c) {
    h.burst(c, 2, 5, { kind: "dot", speed: 14 * h.u, life: 0.9, gravity: 14 * h.u, size: 0.7, color: h.s.tint(rgb(0x1c1e26), 0.4) });
    const [x] = h.screen(c);
    for (const o of h.all) if (o.kind === "crows" && (o.mode === "sit" || o.mode === "in")) takeOff(h, o, h.screen(o)[0] < x ? -1 : 1);
    h.say(c, "The crows scatter with a caw", "alert");
  },
  startle(h, c, x) {
    if (c.mode === "sit" || c.mode === "in") takeOff(h, c, c.x < x ? -1 : 1);
  },
};

const owl: Def = {
  about: (h) => h.s.light.dark && owlPerch(h) !== null,
  start: () => 1,
  most: () => 1,
  every: [30, 60],
  reach: 6,
  lift: 2.8,
  add(h, fresh) {
    const p = owlPerch(h);
    if (!p) return;
    const c = h.spawn("owl", p.layer, p.x, p.y, DEPTH[p.layer]);
    land(h, c, p, fresh, 16);
    c.ax = 0;
    c.ay = fresh ? 0 : c.ay;
  },
  update(h, c, dt) {
    if (c.mode !== "sit") {
      percher(h, c, dt, [], 7, false);
      return;
    }
    // Head turns to look about, eases there; blinks now and then.
    c.ax += (c.ay - c.ax) * Math.min(1, dt * 5);
    if (chance(rand, dt * 0.22)) c.ay = pick(rand, [-0.55, 0, 0, 0.55]);
    if (!c.act && chance(rand, dt * 0.3)) {
      c.act = "blink";
      c.actT = 0.22;
    }
  },
  draw(h, ctx, c) {
    if (c.mode === "sit") drawOwl(h, ctx, c);
    else flyer(h, ctx, c, h.ink(0x6a523e, 0.5), 8, 1.2);
  },
  tap(h, c) {
    c.act = "hoot";
    c.actT = 1;
    c.ay = 0;
    h.burst(c, 4.5, 2, { kind: "note", speed: 8 * h.u, life: 1.3, up: 10 * h.u, layer: "front" });
    h.say(c, "The owl hoots", "note");
  },
  startle(h, c) {
    if (c.mode === "sit") {
      c.act = "puff";
      c.actT = 1.2;
    }
  },
};

function owlPerch(h: Habitat): Perch | null {
  const score = (p: Perch) => (p.layer === "near" ? 0 : 10000) + (p.tree ? -40 * h.u : 0) + p.y;
  return h.perch((p) => !p.ground, (a, b) => score(a) - score(b));
}

const cat: Def = {
  about: (h) => h.s.wx.precip === "none",
  start: () => 1,
  most: () => 1,
  every: [30, 60],
  reach: 7,
  lift: 2.6,
  add(h, fresh) {
    const { s, u } = h;
    const p = fresh && chance(rand, 0.65) ? h.perch((p) => !p.tree && !p.ground && (p.layer === "near" || p.roof) && p.y > s.horizon - 6 * u) : null;
    if (p) {
      const c = h.spawn("cat", p.layer, p.x, p.y, DEPTH[p.layer]);
      c.perch = p;
      p.who = c;
      c.mode = chance(rand, 0.3) ? "sleep" : "sit";
      c.timer = range(rand, 10, 30);
      return;
    }
    const dir = coin();
    const c = h.spawn("cat", "near", fresh ? range(rand, s.W * 0.1, s.W * 0.9) : h.edge(dir, 8), h.backY(), 1);
    c.dir = dir;
    c.mode = fresh ? pick(rand, ["sit", "sit", "sleep"] as const) : "walk";
    c.timer = fresh ? range(rand, 6, 20) : range(rand, 4, 8);
  },
  update(h, c, dt) {
    const { s, u } = h;
    c.phase += dt * (c.mode === "sleep" ? 0.8 : c.mode === "walk" ? 7 : 1.6);
    c.timer -= dt;
    if (c.mode === "walk") {
      c.x += c.dir * 5 * u * c.k * dt;
      if (c.age > 3 && ((c.x < 8 * u && c.dir < 0) || (c.x > s.W - 8 * u && c.dir > 0))) c.dir = -c.dir;
      if (c.timer <= 0) {
        c.mode = "sit";
        c.timer = range(rand, 8, 20);
      }
    } else if (c.mode === "sit") {
      if (!c.act && chance(rand, dt * 0.15)) {
        c.act = chance(rand, 0.5) ? "groom" : "look";
        c.actT = c.act === "groom" ? 2.4 : 1.6;
      }
      if (c.timer <= 0 && !c.act) {
        if (c.perch || chance(rand, 0.35)) {
          c.mode = "sleep";
          c.timer = range(rand, 12, 30);
        } else {
          c.mode = "walk";
          c.dir = c.x < s.W * 0.3 ? 1 : c.x > s.W * 0.7 ? -1 : coin();
          c.timer = range(rand, 3, 7);
        }
      }
    } else if (c.mode === "sleep" && c.timer <= 0) {
      c.mode = "sit";
      c.act = "stretch";
      c.actT = 1.5;
      c.timer = range(rand, 8, 16);
    }
  },
  draw: drawCat,
  tap(h, c) {
    const asleep = c.mode === "sleep";
    c.mode = "sit";
    c.act = "stretch";
    c.actT = 1.6;
    c.timer = range(rand, 8, 16);
    h.burst(c, 4, 3, { kind: "sparkle", speed: 8 * h.u, life: 0.8, hue: 0.95, layer: "front" });
    h.say(c, asleep ? "The cat wakes and stretches" : "The cat stretches", "heart");
  },
  startle(h, c) {
    if (c.mode !== "sleep") {
      c.act = "arch";
      c.actT = 1.1;
    }
  },
};

const bats: Def = {
  about: (h) => h.s.light.dark && (h.s.wx.precip === "none" || h.s.wx.precip === "drizzle"),
  start: () => int(rand, 2, 3),
  most: () => 3,
  every: [10, 24],
  reach: 6,
  lift: 0,
  add(h, fresh) {
    const { s, u } = h;
    const dir = coin();
    const c = h.spawn("bats", "sky", 0, 0, range(rand, 0.8, 1.1));
    c.dir = dir;
    c.hx = fresh ? range(rand, s.W * 0.1, s.W * 0.9) : h.edge(dir, 14);
    c.hy = s.horizon * range(rand, 0.42, 0.86);
    c.vx = dir * range(rand, 3, 7) * u;
    c.ax = range(rand, 5, 12) * u;
    c.ay = range(rand, 2.5, 6) * u;
    c.mode = "fly";
    batPlace(h, c);
  },
  update(h, c, dt) {
    c.hx += c.vx * dt;
    c.hy += c.vy * dt;
    batPlace(h, c);
    c.phase += dt * 24;
    const m = 30 * h.u;
    if (c.hx < -m || c.hx > h.s.W + m || c.hy < -m) c.gone = true;
  },
  draw: drawBat,
  tap(h, c) {
    const [x] = h.screen(c);
    batFlee(h, c, x < h.s.W / 2 ? 1 : -1);
    h.say(c, "A bat flits away", "alert");
  },
  startle(h, c, x) {
    batFlee(h, c, c.x < x ? -1 : 1);
  },
};

function batPlace(h: Habitat, c: Critter) {
  const u = h.u;
  const t = c.age + c.v * 20;
  const px = c.x;
  c.x = c.hx + Math.sin(t * 1.9) * c.ax + Math.sin(t * 5.3) * 1.4 * u;
  c.y = c.hy + Math.sin(t * 2.7) * c.ay + Math.sin(t * 7.1) * 0.9 * u;
  if (Math.abs(c.x - px) > 0.01) c.dir = c.x > px ? 1 : -1;
}

function batFlee(h: Habitat, c: Critter, dir: number) {
  c.mode = "flee";
  c.vx = dir * range(rand, 32, 42) * h.u;
  c.vy = -range(rand, 6, 12) * h.u;
}

const BUTTERFLY = [
  { fore: 0xfbf8ec, hind: 0xf2ecd8, edge: 0x3a3a40 },
  { fore: 0xffe066, hind: 0xffcf3a, edge: 0x5a4a20 },
  { fore: 0x7ab8ff, hind: 0x5a98ee, edge: 0x24305a },
  { fore: 0xff9a3c, hind: 0xf07a2a, edge: 0x3a2418 },
  { fore: 0xf7a8d0, hind: 0xf090c0, edge: 0x5a3048 },
];

const butterflies: Def = {
  about: (h) => !h.s.light.dark && h.s.wx.precip === "none",
  start: () => int(rand, 2, 3),
  most: () => 3,
  every: [8, 20],
  reach: 6,
  lift: 0,
  add(h, fresh) {
    const dir = coin();
    const [x, y] = flutterPoint(h);
    const c = h.spawn("butterflies", "near", fresh ? x : h.edge(dir, 6), fresh ? y : Math.min(y, h.s.groundTop - 4 * h.u), range(rand, 0.85, 1.1));
    c.v = int(rand, 0, BUTTERFLY.length - 1);
    c.mode = "fly";
    c.stay = range(rand, 30, 90);
    [c.hx, c.hy] = flutterPoint(h);
  },
  update(h, c, dt) {
    const { s, u } = h;
    if (c.mode === "rest") {
      c.phase += dt * 2.4;
      c.timer -= dt;
      if (c.timer <= 0) {
        c.mode = "fly";
        [c.hx, c.hy] = flutterPoint(h);
      }
      return;
    }
    c.phase += dt * 15;
    if (c.age > c.stay && c.mode === "fly") {
      c.mode = "out";
      c.hx = h.edge(coin(), 14);
      c.hy = c.y - range(rand, 10, 30) * u;
    }
    const dx = c.hx - c.x;
    const dy = c.hy - c.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = (c.mode === "out" ? 16 : 9) * u * c.k;
    c.x += (dx / d) * sp * dt + Math.sin(c.age * 2.3 + c.v) * 3 * u * dt + h.wind * 0.08 * dt;
    c.y += (dy / d) * sp * dt + Math.sin(c.age * 9 + c.v * 3) * 9 * u * dt;
    if (Math.abs(dx) > u) c.dir = dx > 0 ? 1 : -1;
    if (c.mode === "out") {
      if (h.out(c, 10)) c.gone = true;
      return;
    }
    if (d < 2 * u) {
      if (c.hy >= s.groundTop && chance(rand, 0.6)) {
        c.mode = "rest";
        c.timer = range(rand, 2, 6);
        c.y = c.hy;
      } else [c.hx, c.hy] = flutterPoint(h);
    }
  },
  draw: drawButterfly,
  tap(h, c) {
    c.mode = "out";
    c.stay = 0;
    c.hx = c.x + coin() * range(rand, 30, 60) * h.u;
    c.hy = -20 * h.u;
    h.burst(c, 0, 5, { kind: "sparkle", speed: 10 * h.u, life: 0.8, hue: [0.14, 0.14, 0.6, 0.08, 0.92][c.v] ?? 0.14, layer: "front" });
    h.say(c, "A butterfly flutters up and away", "flower");
  },
};

const dragonflies: Def = {
  about: (h) => !h.s.light.dark && (h.s.wx.precip === "none" || h.s.wx.precip === "drizzle"),
  start: () => int(rand, 1, 2),
  most: () => 2,
  every: [10, 25],
  reach: 6,
  lift: 0,
  add(h, fresh) {
    const [x, y] = dragonPoint(h);
    const dir = coin();
    const c = h.spawn("dragonflies", "near", fresh ? x : h.edge(dir, 6), y, range(rand, 0.9, 1.1));
    const s = h.s;
    const red = s.hour === "golden" || s.hour === "sunset" || s.hour === "afternoon" || s.kind === "autumn" || s.climate === "dry";
    c.v = red ? 0 : chance(rand, 0.5) ? 1 : 2;
    c.dir = dir;
    c.stay = range(rand, 25, 70);
    c.hx = x;
    c.hy = y;
    if (fresh) {
      c.mode = "hover";
      c.timer = range(rand, 0.5, 2);
    } else dart(h, c, false);
  },
  update(h, c, dt) {
    c.phase += dt * 40;
    if (c.mode === "hover" || c.mode === "rest") {
      c.timer -= dt;
      if (c.mode === "hover") c.y = c.hy + Math.sin(c.age * 7) * 0.4 * h.u;
      if (c.timer <= 0) dart(h, c, c.age > c.stay);
      return;
    }
    c.timer = Math.min(1, c.timer + c.vx * dt);
    const p = ease(c.timer);
    c.x = lerp(c.ax, c.hx, p);
    c.y = lerp(c.ay, c.hy, p);
    if (c.timer >= 1) {
      if (c.mode === "out") c.gone = true;
      else if (c.act === "land") {
        c.mode = "rest";
        c.act = "";
        c.timer = range(rand, 2, 6);
      } else {
        c.mode = "hover";
        c.timer = range(rand, 0.6, 2.2);
      }
    }
  },
  draw: drawDragonfly,
  tap(h, c) {
    dart(h, c, true);
    h.burst(c, 0, 3, { kind: "sparkle", speed: 8 * h.u, life: 0.6, hue: c.v === 0 ? 0.02 : 0.55, layer: "front" });
    h.say(c, "A dragonfly darts off", "sparkle");
  },
};

/** Where a dragonfly hovers: over water when the place has some near by, else over the grass. */
function dragonPoint(h: Habitat): [number, number] {
  const { s, u } = h;
  const w = s.water;
  const L = s.water?.layer ?? "near";
  if (w && (L === "near" || L === "mid") && chance(rand, 0.6)) {
    const [x, y] = h.waterAt(0.2, 0.9);
    return [x, y - range(rand, 2, 6) * u];
  }
  return [range(rand, 6 * u, s.W - 6 * u), range(rand, s.horizon - 4 * u, s.bandTop - 4 * u)];
}

function dart(h: Habitat, c: Critter, leave: boolean) {
  const u = h.u;
  c.ax = c.x;
  c.ay = c.y;
  c.act = "";
  if (leave) {
    c.mode = "out";
    c.hx = h.edge(c.x < h.s.W / 2 ? -1 : 1, 10);
    c.hy = c.y - range(rand, 4, 16) * u;
  } else {
    c.mode = "dart";
    const p = chance(rand, 0.25) ? h.perch((p) => p.layer === "near" && !p.ground && !p.tree) : null;
    if (p) {
      c.hx = p.x + range(rand, -0.5, 0.5) * u;
      c.hy = p.y - 0.6 * u;
      c.act = "land";
    } else {
      const [x, y] = dragonPoint(h);
      // Mostly short hops from where it is.
      c.hx = chance(rand, 0.7) ? clamp(c.x + range(rand, -30, 30) * u, 6 * u, h.s.W - 6 * u) : x;
      c.hy = chance(rand, 0.7) ? clamp(c.y + range(rand, -8, 8) * u, h.s.horizon - 4 * u, h.s.bandTop - 4 * u) : y;
    }
  }
  const d = Math.hypot(c.hx - c.ax, c.hy - c.ay);
  c.timer = 0;
  c.vx = 1 / clamp(d / (70 * u), 0.22, 0.8);
  if (Math.abs(c.hx - c.ax) > 0.5) c.dir = c.hx > c.ax ? 1 : -1;
}

const bees: Def = {
  about: (h) => !h.s.light.dark && h.s.wx.precip === "none",
  start: () => int(rand, 2, 3),
  most: () => 3,
  every: [8, 18],
  reach: 6,
  lift: 2.5,
  add(h, fresh) {
    const [layer, x, y] = flowerPoint(h);
    const c = h.spawn("bees", layer, fresh ? x : h.edge(coin(), 6), fresh ? y : y - 10 * h.u, DEPTH[layer] * range(rand, 0.9, 1.1));
    c.hx = x;
    c.hy = y;
    c.mode = fresh ? "buzz" : "go";
    c.timer = range(rand, 3, 8);
    c.stay = range(rand, 25, 60);
    c.v = rand() * 10;
  },
  update(h, c, dt) {
    const u = h.u * c.k;
    c.phase += dt * 50;
    if (c.mode === "buzz") {
      const t = c.age + c.v;
      const tx = c.hx + Math.cos(t * 5.2) * 2.4 * u + Math.sin(t * 13) * 0.5 * u;
      const ty = c.hy - 2.5 * u + Math.sin(t * 7.7) * 1.5 * u;
      if (Math.abs(tx - c.x) > 0.05) c.dir = tx > c.x ? 1 : -1;
      c.x += (tx - c.x) * Math.min(1, dt * 8);
      c.y += (ty - c.y) * Math.min(1, dt * 8);
      c.timer -= dt;
      if (c.timer <= 0) {
        if (c.age > c.stay) {
          c.mode = "out";
          c.hx = h.edge(coin(), 10);
          c.hy = c.y - 14 * h.u;
        } else {
          const [, x, y] = flowerPoint(h, c.layer);
          c.hx = x;
          c.hy = y;
          c.mode = "go";
        }
      }
      return;
    }
    const dx = c.hx - c.x;
    const dy = c.hy - 2.5 * u - c.y;
    const d = Math.hypot(dx, dy) || 1;
    if (c.mode === "go" && d < 1.5 * u) {
      c.mode = "buzz";
      c.timer = range(rand, 3, 8);
      return;
    }
    const sp = (c.mode === "out" || c.mode === "flee" ? 24 : 14) * u;
    c.x += (dx / d) * sp * dt;
    c.y += (dy / d) * sp * dt + Math.sin(c.age * 18) * 4 * u * dt;
    c.dir = dx > 0 ? 1 : -1;
    if ((c.mode === "out" || c.mode === "flee") && h.out(c, 8)) c.gone = true;
  },
  draw: drawBee,
  tap(h, c) {
    c.mode = "flee";
    c.hx = h.edge(c.x < h.s.W / 2 ? 1 : -1, 12);
    c.hy = c.y - range(rand, 10, 20) * h.u;
    h.say(c, "A bee buzzes off", "sweat");
  },
};

const fish: Def = {
  about: (h) => !!h.s.water,
  start: () => int(rand, 2, 3),
  most: () => 3,
  every: [10, 22],
  reach: 7,
  lift: 0,
  add(h, fresh) {
    const layer = h.waterLayer();
    const [x, y] = h.waterAt(0.3, 0.95);
    const c = h.spawn("fish", layer, x, y, DEPTH[layer] * lerp(0.75, 1.15, h.waterNear(y)) * range(rand, 0.85, 1.1));
    c.vx = c.dir * range(rand, 2, 4) * h.u * c.k;
    c.mode = "swim";
    c.timer = range(rand, 3, 14);
    c.fadeIn = !fresh;
  },
  update(h, c, dt) {
    const w = h.s.water;
    if (!w) return;
    const u = h.u;
    c.phase += dt * 6;
    if (c.mode === "jump") {
      c.timer = Math.min(1, c.timer + dt / 0.85);
      c.x = lerp(c.ax, c.hx, c.timer);
      c.y = c.ay - Math.sin(c.timer * Math.PI) * c.k * 9 * u;
      if (c.timer >= 1) {
        c.y = c.ay;
        c.mode = "swim";
        c.timer = range(rand, 8, 20);
        h.splash(c.layer, c.x, c.y, c.k);
      }
      return;
    }
    c.x += c.vx * dt;
    c.y = clamp(c.y + Math.sin(c.age * 0.5 + c.v * 6) * 0.6 * u * c.k * dt, lerp(w.top, w.bottom, 0.2), w.bottom - u);
    const m = 3 * u;
    if ((c.x < w.left + m && c.vx < 0) || (c.x > w.right - m && c.vx > 0)) {
      c.vx = -c.vx;
      c.dir = -c.dir;
    }
    c.timer -= dt;
    if (c.timer <= 0) leap(h, c);
  },
  draw: drawFish,
  tap(h, c) {
    if (c.mode !== "jump") leap(h, c);
    h.say(c, "A fish leaps", "sparkle");
  },
};

function leap(h: Habitat, c: Critter) {
  const w = h.s.water;
  c.mode = "jump";
  c.timer = 0;
  c.ax = c.x;
  c.ay = c.y;
  c.hx = c.x + c.dir * range(rand, 7, 12) * h.u * c.k;
  if (w) c.hx = clamp(c.hx, w.left + h.u, w.right - h.u);
  h.splash(c.layer, c.x, c.y, c.k * 0.6);
}

const ducks: Def = {
  about: (h) => !!h.s.water && !h.s.light.dark,
  start: () => 1,
  most: () => 1,
  every: [25, 50],
  reach: 7,
  lift: 1.4,
  add(h, fresh) {
    const { s, u } = h;
    const w = s.water;
    if (!w) return;
    const layer = h.waterLayer();
    const [x0, y] = h.waterAt(0.55, 0.92);
    const dir = coin();
    const x = fresh ? x0 : dir > 0 ? (w.left <= 2 ? -10 * u : w.left + 3 * u) : w.right >= s.W - 2 ? s.W + 10 * u : w.right - 3 * u;
    const k = DEPTH[layer] * lerp(0.8, 1.1, h.waterNear(y));
    const g = h.group();
    const mom = h.spawn("ducks", layer, x, y, k);
    mom.tag = chance(rand, 0.5) ? "drake" : "hen";
    mom.dir = dir;
    mom.group = g;
    mom.mode = "swim";
    mom.timer = range(rand, 4, 10);
    mom.fadeIn = !fresh && !h.waterOpen(-dir);
    let lead = mom;
    const babies = chance(rand, 0.7) ? int(rand, 2, 4) : 0;
    const followers = babies || (chance(rand, 0.6) ? 1 : 0);
    for (let i = 0; i < followers; i++) {
      const baby = babies > 0;
      const d = h.spawn("ducks", layer, lead.x - dir * (baby ? 3 : 5) * u * k, y + range(rand, -0.4, 0.4) * u * k, baby ? k * 0.6 : k);
      d.tag = baby ? "duckling" : mom.tag === "drake" ? "hen" : "drake";
      d.lead = lead;
      d.group = g;
      d.dir = dir;
      d.mode = "swim";
      d.fadeIn = mom.fadeIn;
      lead = d;
    }
  },
  update(h, c, dt) {
    const w = h.s.water;
    if (!w) return;
    const u = h.u;
    c.phase += dt * 2;
    if (c.lead) {
      const L = c.lead;
      const gap = (c.tag === "duckling" ? 3 : 5) * u * L.k;
      const tx = L.x - L.dir * gap;
      const ty = L.y + Math.sin(c.v * 9) * 0.4 * u;
      if (Math.abs(tx - c.x) > 0.2 * u) c.dir = tx > c.x ? 1 : -1;
      c.x += (tx - c.x) * Math.min(1, dt * (L.mode === "flee" ? 4 : 1.6));
      c.y += (ty - c.y) * Math.min(1, dt * 1.6);
      if (L.gone) {
        c.lead = null;
        c.mode = L.mode;
        c.timer = L.timer;
      }
      if (h.out(c, 14)) c.gone = true;
      return;
    }
    const sp = (c.mode === "flee" ? 15 : 3) * u * c.k;
    c.x += c.dir * sp * dt;
    c.timer -= dt;
    if (c.mode === "flee" && c.timer <= 0) c.mode = "swim";
    if (c.mode === "swim" && !c.act && c.timer <= 0) {
      c.act = "dip";
      c.actT = 1.4;
      c.timer = range(rand, 6, 14);
    }
    const m = 3 * u;
    const atEdge = (c.dir < 0 && c.x < w.left + m) || (c.dir > 0 && c.x > w.right - m);
    if (atEdge && !h.waterOpen(c.dir)) c.dir = -c.dir;
    if (h.out(c, 14)) c.gone = true;
  },
  draw: drawDuck,
  tap(h, c) {
    const [x] = h.screen(c);
    for (const d of h.all) {
      if (d.kind !== "ducks" || d.group !== c.group) continue;
      if (!d.lead) {
        d.mode = "flee";
        d.timer = 3;
        d.act = "";
        d.actT = 0;
        if (!h.waterOpen(d.dir) && h.waterOpen(-d.dir)) d.dir = -d.dir;
      }
    }
    h.burst(c, 2.5, 3, { kind: "note", speed: 8 * h.u, life: 1.1, up: 8 * h.u, layer: "front" });
    void x;
    h.say(c, "The ducks quack and paddle off", "note");
  },
};

const KOI = [
  { body: 0xf8f4ec, patch: 0xe0402a, dots: false },
  { body: 0xf08a30, patch: 0xf8f0e0, dots: false },
  { body: 0xf2c84a, patch: 0xf8e8a0, dots: false },
  { body: 0xf8f4ec, patch: 0xe0402a, dots: true },
];

const koi: Def = {
  about: (h) => !!h.s.water,
  start: () => int(rand, 3, 4),
  most: () => 4,
  every: [15, 30],
  reach: 6,
  lift: 0,
  add(h, fresh) {
    const layer = h.waterLayer();
    const [x, y] = h.waterAt(0.25, 0.95);
    const c = h.spawn("koi", layer, x, y, DEPTH[layer] * lerp(0.8, 1.1, h.waterNear(y)) * range(rand, 0.85, 1.15));
    c.vx = range(rand, 2.5, 4.5) * h.u;
    c.v = int(rand, 0, KOI.length - 1);
    c.mode = "swim";
    c.fadeIn = !fresh;
  },
  update(h, c, dt) {
    const w = h.s.water;
    if (!w) return;
    const u = h.u;
    let want = c.phase;
    let sp = c.vx * c.k;
    if (c.mode === "gather") {
      const d = Math.hypot(c.hx - c.x, (c.hy - c.y) * 2);
      want = Math.atan2((c.hy - c.y) * 2, c.hx - c.x);
      sp *= d > 3 * u ? 2 : 0.3;
      c.timer -= dt;
      if (d < 4 * u && chance(rand, dt * 1.4)) {
        const [sx, sy] = h.host.fromLayer(c.layer, c.x + Math.cos(c.phase) * 2 * u * c.k, c.y);
        h.host.burst(sx, sy, 1, { kind: "dot", speed: 2 * u, life: 1, color: [235, 245, 255], size: 0.5, up: 6 * u, layer: BURST[c.layer] });
      }
      if (c.timer <= 0) c.mode = "swim";
    } else {
      c.vy = clamp(c.vy + range(rand, -1, 1) * dt * 3, -0.7, 0.7);
      want = c.phase + c.vy;
    }
    const m = 4 * u * c.k;
    if (c.x < w.left + m || c.x > w.right - m || c.y < lerp(w.top, w.bottom, 0.15) || c.y > w.bottom - 1.5 * u) {
      want = Math.atan2(((w.top + w.bottom) / 2 - c.y) * 2, (w.left + w.right) / 2 - c.x);
    }
    let da = want - c.phase;
    da = ((((da + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
    c.phase += clamp(da, -1.8 * dt, 1.8 * dt);
    c.x += Math.cos(c.phase) * sp * dt;
    c.y += Math.sin(c.phase) * sp * dt * 0.5;
    c.ax += dt * (4 + sp / u);
  },
  draw: drawKoi,
  tap(h, c) {
    for (const o of h.all) if (o.kind === "koi") gatherKoi(o, c.x, c.y);
    h.burst(c, 0, 6, { kind: "dot", speed: 4 * h.u, life: 1.3, color: [235, 245, 255], size: 0.55, up: 8 * h.u });
    h.say(c, "The koi gather and blow bubbles", "heart");
  },
};

const frogs: Def = {
  about: (h) => !!h.s.water,
  start: () => int(rand, 1, 2),
  most: (h) => (h.s.wx.precip === "rain" || h.s.wx.precip === "drizzle" || h.s.light.dark ? 3 : 2),
  every: [12, 25],
  reach: 6,
  lift: 1,
  add(h, fresh) {
    if (!h.pads.length) makePads(h);
    const free = h.pads.filter((p) => !p.who);
    if (!free.length) return;
    const pad = pick(rand, free);
    const c = h.spawn("frogs", h.waterLayer(), pad.x, pad.y - 0.2 * h.u * pad.k, pad.k);
    pad.who = c;
    c.mode = fresh ? "sit" : "climb";
    c.timer = fresh ? range(rand, 15, 50) : 0;
  },
  update(h, c, dt) {
    const u = h.u;
    if (c.mode === "climb") {
      c.timer = Math.min(1, c.timer + dt / 0.9);
      if (c.timer >= 1) {
        c.mode = "sit";
        c.timer = range(rand, 15, 50);
      }
      return;
    }
    if (c.mode === "hop") {
      c.timer = Math.min(1, c.timer + dt / 0.55);
      const p = c.timer;
      c.x = lerp(c.ax, c.hx, p);
      c.y = lerp(c.ay, c.hy, p) - Math.sin(p * Math.PI) * 4 * u * c.k;
      if (p >= 1) {
        if (c.act === "plop") {
          h.splash(c.layer, c.x, c.y, c.k);
          c.gone = true;
        } else {
          c.mode = "sit";
          c.timer = range(rand, 15, 40);
        }
      }
      return;
    }
    c.timer -= dt;
    const loud = h.s.light.dark || h.s.wx.precip !== "none";
    if (!c.act && chance(rand, dt * (loud ? 0.5 : 0.18))) {
      c.act = chance(rand, 0.8) ? "croak" : "blink";
      c.actT = c.act === "croak" ? 1.3 : 0.2;
    }
    if (c.timer <= 0) {
      const free = h.pads.filter((p) => !p.who);
      frogHop(h, c, free.length && chance(rand, 0.6) ? pick(rand, free) : null);
    }
  },
  draw: drawFrog,
  tap(h, c) {
    if (c.mode === "hop" && c.act === "plop") return;
    frogHop(h, c, null);
    h.say(c, "A frog hops away", "alert");
  },
  startle(h, c) {
    if (c.mode === "sit" && chance(rand, 0.7)) frogHop(h, c, null);
  },
};

function makePads(h: Habitat) {
  const n = int(rand, 2, 4);
  const layer = h.waterLayer();
  for (let i = 0; i < n; i++) {
    const [x, y] = h.waterAt(0.45, 0.95);
    h.pads.push({ x, y, k: DEPTH[layer] * lerp(0.8, 1.1, h.waterNear(y)) * range(rand, 0.85, 1.15), turn: rand() * TAU, who: null, bloom: i === 0 && chance(rand, 0.6) });
  }
}

function frogHop(h: Habitat, c: Critter, pad: Pad | null) {
  for (const p of h.pads) if (p.who === c) p.who = null;
  c.ax = c.x;
  c.ay = c.y;
  c.mode = "hop";
  c.timer = 0;
  c.act = "";
  c.actT = 0;
  if (pad) {
    pad.who = c;
    c.hx = pad.x;
    c.hy = pad.y - 0.2 * h.u * pad.k;
  } else {
    c.act = "plop";
    const w = h.s.water;
    c.hx = c.x + c.dir * range(rand, 5, 8) * h.u * c.k;
    if (w) c.hx = clamp(c.hx, w.left + h.u, w.right - h.u);
    c.hy = c.y + 0.6 * h.u * c.k;
  }
  if (Math.abs(c.hx - c.ax) > 0.3) c.dir = c.hx > c.ax ? 1 : -1;
}

const crabs: Def = {
  about: (h) => h.s.wx.precip !== "snow",
  start: () => int(rand, 1, 2),
  most: () => 2,
  every: [12, 30],
  reach: 6,
  lift: 1,
  add(h, fresh) {
    const { s } = h;
    const dir = coin();
    const c = h.spawn("crabs", "near", fresh ? range(rand, s.W * 0.1, s.W * 0.9) : h.edge(dir, 4), chance(rand, 0.6) ? h.frontY() : h.backY(), range(rand, 0.9, 1.1));
    c.dir = dir;
    c.mode = fresh ? "rest" : "walk";
    c.timer = fresh ? range(rand, 1, 4) : range(rand, 1, 2);
    c.stay = range(rand, 25, 70);
  },
  update(h, c, dt) {
    const { s, u } = h;
    c.timer -= dt;
    if (c.mode === "walk" || c.mode === "out") {
      c.x += c.dir * (c.mode === "out" ? 24 : 11) * u * c.k * dt;
      c.phase += dt * 30;
      if (c.mode === "out") {
        if (h.out(c, 6)) c.gone = true;
        return;
      }
      if (c.timer <= 0) {
        c.mode = "rest";
        c.timer = range(rand, 1.5, 5);
      }
      if (c.age > 2 && ((c.x < 6 * u && c.dir < 0) || (c.x > s.W - 6 * u && c.dir > 0))) c.dir = -c.dir;
      return;
    }
    if (c.act === "wave") return;
    if (c.act === "" && c.mode === "rest" && chance(rand, dt * 0.3)) {
      c.act = "claws";
      c.actT = 0.8;
    }
    if (c.mode === "flee") {
      if (c.timer <= 0) {
        c.mode = "out";
      }
      return;
    }
    if (c.timer <= 0) {
      if (c.age > c.stay) {
        c.mode = "out";
        c.dir = c.x < s.W / 2 ? -1 : 1;
      } else {
        c.mode = "walk";
        c.dir = coin();
        c.timer = range(rand, 0.5, 1.6);
      }
    }
  },
  draw: drawCrab,
  tap(h, c) {
    c.mode = "flee";
    c.act = "wave";
    c.actT = 1;
    c.timer = 1;
    c.dir = c.x < h.s.W / 2 ? -1 : 1;
    h.say(c, "A crab waves its claws and scuttles off", "question");
  },
};

const gulls: Def = {
  about: (h) => !h.s.light.dark && h.s.wx.precip !== "storm",
  start: () => int(rand, 2, 3),
  most: () => 3,
  every: [12, 30],
  reach: 7,
  lift: 1.2,
  add(h, fresh) {
    const { s, u } = h;
    const p = chance(rand, 0.35) ? h.perch((p) => !p.ground && !p.tree) : null;
    if (p) {
      const c = h.spawn("gulls", p.layer, p.x, p.y, DEPTH[p.layer] * range(rand, 0.92, 1.05));
      c.tag = "perch";
      land(h, c, p, fresh, 26);
      return;
    }
    const dir = coin();
    const c = h.spawn("gulls", "sky", 0, 0, range(rand, 0.7, 1.1));
    c.mode = "soar";
    c.hx = fresh ? range(rand, s.W * 0.15, s.W * 0.85) : h.edge(dir, 24);
    c.hy = s.horizon * range(rand, 0.3, 0.82);
    c.vx = dir * range(rand, 2, 5) * u;
    c.ax = range(rand, 8, 18) * u;
    c.vy = coin() * range(rand, 0.4, 0.7);
    c.ay = rand() * TAU;
    gullPlace(c);
  },
  update(h, c, dt) {
    if (c.tag === "perch") {
      percher(h, c, dt, GULL_ACTS, 9);
      return;
    }
    const u = h.u;
    c.hx += (c.vx + h.wind * 0.2) * dt;
    if (c.mode === "flee") c.hy -= 8 * u * dt;
    c.ay += c.vy * dt;
    gullPlace(c);
    if (!c.act && chance(rand, dt * 0.2)) {
      c.act = "flap";
      c.actT = 1.2;
    }
    if (c.act === "flap") c.phase += dt * 9;
    const m = (c.ax / u + 20) * u;
    if (c.hx < -m || c.hx > h.s.W + m || c.hy < -20 * u) c.gone = true;
  },
  draw(h, ctx, c) {
    if (c.mode === "sit") drawGullSitting(h, ctx, c);
    else drawGullFlying(h, ctx, c);
  },
  tap(h, c) {
    if (c.tag === "perch") {
      if (c.mode === "sit" || c.mode === "in") takeOff(h, c, c.x < h.s.W / 2 ? 1 : -1);
      h.say(c, "A gull takes off with a cry", "note");
      return;
    }
    c.mode = "flee";
    c.act = "flap";
    c.actT = 2;
    c.vx = (c.vx >= 0 ? 1 : -1) * 18 * h.u;
    h.say(c, "A gull cries overhead", "note");
  },
  startle(h, c, x) {
    if (c.tag === "perch" && (c.mode === "sit" || c.mode === "in")) takeOff(h, c, c.x < x ? -1 : 1);
  },
};

function gullPlace(c: Critter) {
  const px = c.x;
  c.x = c.hx + Math.cos(c.ay) * c.ax;
  c.y = c.hy + Math.sin(c.ay) * c.ax * 0.3;
  if (Math.abs(c.x - px) > 0.01) c.dir = c.x > px ? 1 : -1;
}

const SAILS = [
  { sail: 0xf8f4ea, jib: 0xf2ece0, hull: 0xf0ece4, stripe: 0 },
  { sail: 0xf8f4ea, jib: 0xe8483a, hull: 0x3a4a6a, stripe: 0 },
  { sail: 0xfaf0d8, jib: 0xf8f4ea, hull: 0x8a5a3a, stripe: 0x3a7ad0 },
  { sail: 0xf8f4ea, jib: 0xf2c040, hull: 0xf0ece4, stripe: 0xe8483a },
];

const sails: Def = {
  about: (h) => !!h.s.water && h.s.wx.precip !== "storm",
  start: () => int(rand, 1, 2),
  most: () => 2,
  every: [30, 60],
  reach: 7,
  lift: 4,
  add(h, fresh) {
    const { s, u } = h;
    const w = s.water;
    if (!w) return;
    const layer = h.waterLayer();
    const f = range(rand, 0.06, 0.5);
    const y = Math.max(w.top + 1.5 * u, lerp(w.top, w.bottom, f));
    const k = DEPTH[layer] * lerp(0.75, 1.3, h.waterNear(y));
    const dir = coin();
    const x = fresh ? range(rand, w.left + 8 * u, w.right - 8 * u) : h.waterOpen(-dir) ? h.edge(dir, 10) : dir > 0 ? w.left + 4 * u : w.right - 4 * u;
    const c = h.spawn("sails", layer, x, y, k);
    c.dir = dir;
    c.vx = range(rand, 1.2, 2.6) * u;
    c.v = int(rand, 0, SAILS.length - 1);
    c.mode = "swim";
    c.fadeIn = !fresh && !h.waterOpen(-dir);
  },
  update(h, c, dt) {
    const w = h.s.water;
    if (!w) return;
    const u = h.u;
    c.x += c.dir * c.vx * c.k * dt * (c.act === "tack" ? 0.3 : 1);
    c.phase += dt;
    const nearEdge = c.dir > 0 ? c.x > w.right - 6 * u : c.x < w.left + 6 * u;
    if (nearEdge && !h.waterOpen(c.dir) && c.act !== "tack") tack(c);
    if (h.out(c, 16)) c.gone = true;
  },
  draw: drawSail,
  tap(h, c) {
    if (c.act !== "tack") tack(c);
    h.say(c, "A sailboat turns into the wind", "star");
  },
};

function tack(c: Critter) {
  c.act = "tack";
  c.actT = 1.4;
  c.dir = -c.dir;
}

const BALLOON = [
  [0xe8483a, 0xfaf0e0],
  [0x3a7ae0, 0xf6d040],
  [0x3aa87a, 0xf29a3a],
  [0x9a5ad0, 0xf7a8d0],
  [0xf2c040, 0xe8603a],
] as const;

const balloons: Def = {
  about: (h) => h.s.wx.precip === "none" && Math.abs(h.s.wind) < 12 * h.u && h.s.weather !== "fog",
  start: () => int(rand, 1, 2),
  most: () => 2,
  every: [30, 70],
  reach: 7,
  lift: 0,
  add(h, fresh) {
    const { s, u } = h;
    const dir = Math.sign(s.wind) || coin();
    const k = range(rand, 0.45, 1);
    const c = h.spawn("balloons", "sky", fresh ? range(rand, s.W * 0.12, s.W * 0.88) : h.edge(dir, 14), s.horizon * range(rand, 0.2, 0.6), k);
    c.hy = c.y;
    c.dir = dir;
    c.vx = dir * range(rand, 2, 3.5) * u * k;
    c.v = int(rand, 0, BALLOON.length - 1);
    c.timer = range(rand, 3, 12);
  },
  update(h, c, dt) {
    const { s, u } = h;
    c.x += (c.vx + h.wind * 0.12 * c.k) * dt;
    c.timer -= dt;
    if (c.timer <= 0 && !c.act) {
      c.act = "burn";
      c.actT = 1.2;
      c.timer = range(rand, 8, 18);
    }
    c.hy = clamp(c.hy + (c.act === "burn" ? -2.6 : 0.35) * u * c.k * dt, s.horizon * 0.12, s.horizon * 0.7);
    c.y = c.hy + Math.sin(c.age * 0.6 + c.v) * 1.2 * u * c.k;
    if (h.out(c, 20)) c.gone = true;
  },
  draw: drawBalloon,
  tap(h, c) {
    c.act = "burn";
    c.actT = 1.8;
    h.burst(c, -8, 4, { kind: "sparkle", speed: 6 * h.u, life: 0.7, hue: 0.08, layer: "sky" });
    h.say(c, "The balloon's burner roars", "star");
  },
};

const smoke: Def = {
  about: () => true,
  start: () => 1,
  most: () => 0,
  every: [999, 999],
  reach: 7,
  lift: 6,
  add(h) {
    const { s, u } = h;
    if (s.chimneys.length) {
      for (const ch of s.chimneys.slice(0, 6)) {
        const layer = ch.layer ?? "near";
        const c = h.spawn("smoke", layer, ch.x, ch.y, DEPTH[layer]);
        c.mode = "emit";
        c.timer = rand() * 0.5;
      }
      return;
    }
    // No chimney in view: a thin curl from a fire somewhere beyond the hills.
    const c = h.spawn("smoke", "far", range(rand, s.W * 0.15, s.W * 0.85), s.horizon + u, 0.5);
    c.mode = "emit";
    c.tag = "far";
  },
  update(h, c, dt) {
    c.timer -= dt;
    if (c.timer > 0) return;
    const u = h.u;
    const far = c.tag === "far";
    c.timer = range(rand, 0.32, 0.5) * (far ? 1.4 : 1);
    h.wisp(c.layer, c.x + range(rand, -0.3, 0.3) * u * c.k, c.y - 0.5 * u * c.k, c.k, {
      vy: -range(rand, 4, 6) * u * c.k,
      r: 0.9 * u * c.k,
      grow: 0.9 * u * c.k,
      life: range(rand, 2.8, 3.8) * (far ? 1.7 : 1),
      peak: far ? 0.32 : 0.42,
      color: smokeInk(h),
    });
  },
  draw() {},
  tap(h, c) {
    const u = h.u;
    h.wisp(c.layer, c.x, c.y - 1.5 * u * c.k, c.k, { vy: -9 * u * c.k, r: 1.2 * u * c.k, grow: 1.1 * u * c.k, life: 3, peak: 0.7, color: smokeInk(h), ring: true });
    c.timer = 0.9;
    h.say(c, "A smoke ring floats up", "swirl");
  },
};

const smokeInk = (h: Habitat) => h.ink(h.s.light.dark ? 0xa0a2b0 : 0xe8e8ec, 0.85);

const steam: Def = {
  about: (h) => !!h.s.water || h.s.chimneys.length > 0,
  start: () => 1,
  most: () => 0,
  every: [999, 999],
  reach: 6,
  lift: 3,
  add(h) {
    const { s, u } = h;
    const w = s.water;
    if (w) {
      const layer = h.waterLayer();
      const n = clamp(Math.round((w.right - w.left) / (50 * u)), 2, 4);
      for (let i = 0; i < n; i++) {
        const x = lerp(w.left, w.right, (i + range(rand, 0.25, 0.75)) / n);
        const y = lerp(w.top, w.bottom, range(rand, 0.35, 0.9));
        const c = h.spawn("steam", layer, x, y, DEPTH[layer] * lerp(0.8, 1.1, h.waterNear(y)));
        c.mode = "emit";
        c.timer = rand();
      }
      return;
    }
    for (const ch of s.chimneys.slice(0, 6)) {
      const layer = ch.layer ?? "near";
      const c = h.spawn("steam", layer, ch.x, ch.y, DEPTH[layer]);
      c.mode = "emit";
      c.timer = rand();
    }
  },
  update(h, c, dt) {
    c.timer -= dt;
    if (c.timer > 0) return;
    c.timer = range(rand, 0.4, 0.7);
    steamPuff(h, c, 0.22);
  },
  draw() {},
  tap(h, c) {
    for (let i = 0; i < 6; i++) steamPuff(h, c, 0.45);
    c.timer = 0.8;
    h.say(c, "Steam curls up", "tea");
  },
};

function steamPuff(h: Habitat, c: Critter, peak: number) {
  const u = h.u;
  h.wisp(c.layer, c.x + range(rand, -2.5, 2.5) * u * c.k, c.y - 0.3 * u * c.k, c.k, {
    vx: range(rand, -0.8, 0.8) * u,
    vy: -range(rand, 2.5, 4) * u * c.k,
    r: 1.1 * u * c.k,
    grow: 1.3 * u * c.k,
    life: range(rand, 2, 2.8),
    peak,
    color: h.ink(0xf6f8ff, 0.35),
  });
}

const plane: Def = {
  about: (h) => h.s.wx.precip !== "storm",
  start: () => (chance(rand, 0.5) ? 1 : 0),
  most: () => 1,
  every: [40, 90],
  reach: 10,
  lift: 0,
  add(h, fresh) {
    const { s, u } = h;
    const dir = coin();
    const c = h.spawn("plane", "sky", fresh ? range(rand, s.W * 0.15, s.W * 0.85) : h.edge(dir, 6), Math.max(8 * u, s.horizon * range(rand, 0.08, 0.32)), range(rand, 0.8, 1));
    c.dir = dir;
    c.vx = dir * range(rand, 9, 14) * u;
    c.vy = range(rand, -0.6, 0.3) * u;
    c.ax = fresh ? range(rand, 20, 60) * u : 0;
  },
  update(h, c, dt) {
    const { s, u } = h;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.ax = Math.min(c.ax + Math.abs(c.vx) * dt, 70 * u);
    c.phase += dt;
    if ((c.dir > 0 && c.x - c.ax > s.W + 4 * u) || (c.dir < 0 && c.x + c.ax < -4 * u)) c.gone = true;
  },
  draw: drawPlane,
  tap(h, c) {
    c.act = "flash";
    c.actT = 0.9;
    h.say(c, "A plane hums far overhead", "question");
  },
};

const satellite: Def = {
  about: (h) => h.s.light.dark && h.s.light.stars > 0.35 && h.s.wx.veil < 0.3,
  start: () => (chance(rand, 0.6) ? 1 : 0),
  most: () => 1,
  every: [25, 60],
  reach: 9,
  lift: 0,
  add(h, fresh) {
    const { s, u } = h;
    const dir = coin();
    const c = h.spawn("satellite", "sky", fresh ? range(rand, s.W * 0.1, s.W * 0.9) : h.edge(dir, 2), s.horizon * range(rand, 0.08, 0.5), 1);
    c.dir = dir;
    c.vx = dir * range(rand, 5, 8) * u;
    c.vy = range(rand, -1.2, 1.2) * u;
    c.timer = range(rand, 3, 15);
  },
  update(h, c, dt) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.timer -= dt;
    if (c.timer <= 0 && !c.act) {
      c.act = "flare";
      c.actT = 1.8;
      c.timer = range(rand, 15, 40);
    }
    if (h.out(c, 4)) c.gone = true;
  },
  draw: drawSatellite,
  tap(h, c) {
    c.act = "flare";
    c.actT = 1.8;
    h.say(c, "A satellite glints overhead", "star");
  },
};

const moths: Def = {
  about: (h) => (h.s.light.dark || h.s.light.lamps) && h.lamps.length > 0 && (h.s.wx.precip === "none" || h.s.wx.precip === "drizzle"),
  start: (h) => Math.min(5, h.lamps.length * 2),
  most: (h) => Math.min(6, h.lamps.length * 2),
  every: [6, 14],
  reach: 6,
  lift: 0,
  add(h, fresh) {
    const u = h.u;
    const per = h.lamps.map((_, i) => h.all.filter((c) => c.kind === "moths" && c.group === i).length);
    const i = per.indexOf(Math.min(...per));
    const lamp = h.lamps[i];
    if (!lamp) return;
    const layer = lamp.layer ?? "near";
    const c = h.spawn("moths", layer, lamp.x, lamp.y, DEPTH[layer] * range(rand, 0.85, 1.1));
    c.group = i;
    c.hx = lamp.x;
    c.hy = lamp.y;
    c.ax = range(rand, 2.5, 5) * u * DEPTH[layer];
    c.vy = coin() * range(rand, 2, 4);
    c.ay = rand() * TAU;
    c.tag = fresh ? "" : "new";
    mothPlace(h, c);
  },
  update(h, c, dt) {
    c.ay += c.vy * dt * (1 + Math.sin(c.age * 3 + c.v * 9) * 0.4);
    c.phase += dt * 34;
    mothPlace(h, c);
  },
  draw: drawMoth,
  tap(h, c) {
    for (const m of h.all) {
      if (m.kind === "moths" && m.group === c.group) {
        m.act = "scatter";
        m.actT = 1.8;
      }
    }
    h.say(c, "The moths scatter from the light", "sparkle");
  },
};

function mothPlace(h: Habitat, c: Critter) {
  let r = c.ax * (1 + Math.sin(c.age * 2.1 + c.v * 5) * 0.35);
  if (c.act === "scatter") r *= 1 + 3 * arc(c, 1.8);
  if (c.tag === "new" && c.age < 2.5) r *= 1 + (2.5 - c.age) * 2.5;
  const px = c.x;
  c.x = c.hx + Math.cos(c.ay) * r;
  c.y = c.hy + Math.sin(c.ay) * r * 0.75 + Math.sin(c.age * 8 + c.v) * 0.4 * h.u;
  if (Math.abs(c.x - px) > 0.01) c.dir = c.x > px ? 1 : -1;
}

const snail: Def = {
  about: (h) => h.s.wx.precip !== "snow",
  start: () => 1,
  most: (h) => (h.s.wx.precip === "none" ? 1 : 2),
  every: [30, 60],
  reach: 6,
  lift: 1.3,
  add(h, fresh) {
    const { s } = h;
    const dir = coin();
    const c = h.spawn("snail", "near", fresh ? range(rand, s.W * 0.1, s.W * 0.9) : h.edge(dir, 3), chance(rand, 0.6) ? h.frontY() : h.backY(), range(rand, 0.9, 1.1));
    c.dir = dir;
    c.mode = "walk";
    c.ax = fresh ? 1 : 0.6;
    c.ay = fresh ? range(rand, 4, 12) * h.u : 0;
    c.v = int(rand, 0, 2);
  },
  update(h, c, dt) {
    const u = h.u;
    c.phase += dt;
    if (c.mode === "hide") {
      c.timer -= dt;
      if (c.timer <= 0) c.mode = "walk";
      return;
    }
    c.ax = Math.min(1, c.ax + dt * 0.45);
    if (c.ax >= 1) {
      c.x += c.dir * 0.6 * u * c.k * dt;
      c.ay = Math.min(c.ay + 0.6 * u * c.k * dt, 14 * u);
    }
    if (h.out(c, 4)) c.gone = true;
  },
  draw: drawSnail,
  tap(h, c) {
    c.mode = "hide";
    c.timer = range(rand, 4, 6);
    c.ax = 0;
    h.say(c, "The snail hides in its shell", "dots");
  },
};

const squirrel: Def = {
  about: (h) => !h.s.light.dark && h.s.wx.precip !== "rain" && h.s.wx.precip !== "storm",
  start: () => 1,
  most: () => 1,
  every: [20, 45],
  reach: 6,
  lift: 1.6,
  add(h, fresh) {
    const { s, u } = h;
    const ti = h.trees.length ? int(rand, 0, h.trees.length - 1) : -1;
    const tree = h.trees[ti];
    if (tree && !fresh && chance(rand, 0.7)) {
      // Climbs down out of the leaves.
      const c = h.spawn("squirrel", "near", tree.x, tree.y + tree.h * 0.3, 1);
      c.group = ti;
      c.mode = "down";
      c.ay = h.backY();
      c.dir = coin();
      return;
    }
    const dir = coin();
    const x = fresh ? (tree ? clamp(tree.x + coin() * range(rand, 5, 16) * u, 6 * u, s.W - 6 * u) : range(rand, s.W * 0.1, s.W * 0.9)) : h.edge(dir, 6);
    const c = h.spawn("squirrel", "near", x, h.backY(), 1);
    c.group = ti;
    c.ay = c.y;
    c.dir = dir;
    if (fresh) {
      c.mode = "sit";
      c.timer = range(rand, 2, 6);
    } else squirrelHop(h, c, clamp(x + dir * range(rand, 20, 60) * u, 8 * u, s.W - 8 * u));
  },
  update(h, c, dt) {
    const { s, u } = h;
    const tree = c.group >= 0 ? h.trees[c.group] : undefined;
    c.timer -= dt;
    if (c.mode === "sit") {
      if (!c.act && chance(rand, dt * 0.4)) {
        c.act = chance(rand, 0.6) ? "nibble" : "flick";
        c.actT = c.act === "nibble" ? 1.6 : 0.5;
      }
      if (c.timer <= 0 && !c.act) {
        if (tree && chance(rand, 0.25)) squirrelRun(c, tree);
        else squirrelHop(h, c, clamp(c.x + coin() * range(rand, 8, 30) * u, 8 * u, s.W - 8 * u));
      }
      return;
    }
    if (c.mode === "hop" || c.mode === "run" || c.mode === "out") {
      const fast = c.mode !== "hop";
      c.phase += dt * (fast ? 20 : 13);
      c.x += c.dir * (fast ? 30 : 13) * u * dt;
      c.y = c.ay - Math.abs(Math.sin(c.phase)) * (fast ? 0.8 : 1.6) * u;
      if (c.mode === "out") {
        if (h.out(c, 6)) c.gone = true;
        return;
      }
      if ((c.dir > 0 && c.x >= c.hx) || (c.dir < 0 && c.x <= c.hx)) {
        c.x = c.hx;
        c.y = c.ay;
        if (c.mode === "run") {
          c.mode = "climb";
        } else {
          c.mode = "sit";
          c.timer = range(rand, 2, 7);
          if (chance(rand, 0.4)) c.dir = -c.dir;
        }
      }
      return;
    }
    if (c.mode === "climb") {
      c.y -= 18 * u * dt;
      c.phase += dt * 16;
      if (tree && c.y < tree.y + tree.h * 0.2) c.gone = true;
      if (!tree) c.gone = true;
      return;
    }
    if (c.mode === "down") {
      c.y += 12 * u * dt;
      c.phase += dt * 14;
      if (c.y >= c.ay) {
        c.y = c.ay;
        c.mode = "sit";
        c.timer = range(rand, 2, 5);
      }
    }
  },
  draw: drawSquirrel,
  tap(h, c) {
    if (c.mode === "climb" || c.mode === "out") return;
    const tree = c.group >= 0 ? h.trees[c.group] : undefined;
    if (tree && c.mode !== "down") {
      squirrelRun(c, tree);
      h.say(c, "A squirrel runs up the tree", "alert");
    } else {
      c.mode = "out";
      c.dir = c.x < h.s.W / 2 ? -1 : 1;
      c.ay = c.mode === "out" && c.y < h.s.groundTop ? h.backY() : c.y;
      h.say(c, "A squirrel scampers away", "alert");
    }
  },
};

function squirrelHop(h: Habitat, c: Critter, to: number) {
  c.mode = "hop";
  c.hx = to;
  c.dir = to >= c.x ? 1 : -1;
  c.ay = c.ay || h.backY();
}

function squirrelRun(c: Critter, tree: Spot) {
  c.mode = "run";
  c.hx = tree.x;
  c.dir = tree.x >= c.x ? 1 : -1;
  c.act = "";
  c.actT = 0;
}

const deer: Def = {
  about: (h) => h.s.hour !== "night" && h.s.hour !== "midnight" && h.s.wx.precip !== "storm",
  start: () => 1,
  most: () => 1,
  every: [40, 80],
  reach: 7,
  lift: 3,
  add(h, fresh) {
    const { s, u } = h;
    const f = range(rand, 0.78, 0.96);
    const y = Math.min(s.groundTop - u, lerp(s.horizon, s.groundTop, f));
    const k = DEPTH.mid * lerp(0.85, 1.05, (f - 0.78) / 0.18);
    const dir = coin();
    const x = fresh ? range(rand, s.W * 0.15, s.W * 0.85) : h.edge(dir, 10);
    const g = h.group();
    const doe = h.spawn("deer", "mid", x, y, k);
    doe.dir = dir;
    doe.group = g;
    doe.mode = fresh ? "graze" : "walk";
    doe.timer = fresh ? range(rand, 2, 6) : range(rand, 5, 9);
    if (chance(rand, 0.55)) {
      const fawn = h.spawn("deer", "mid", x - dir * range(rand, 5, 9) * u * k, y + range(rand, -0.4, 0.6) * u, k * 0.68);
      fawn.tag = "fawn";
      fawn.lead = doe;
      fawn.group = g;
      fawn.dir = dir;
      fawn.mode = doe.mode;
      fawn.timer = range(rand, 1, 4);
    }
  },
  update(h, c, dt) {
    const { s, u } = h;
    if (c.mode === "flee") {
      c.phase += dt * 10;
      c.x += c.dir * 30 * u * c.k * dt;
      c.ay = Math.abs(Math.sin(c.phase * 0.5)) * 3 * u * c.k;
      if (h.out(c, 12)) c.gone = true;
      return;
    }
    if (c.lead) {
      const L = c.lead;
      if (L.gone || L.mode === "flee") {
        c.mode = "flee";
        c.dir = L.dir;
        c.lead = null;
        return;
      }
      const tx = L.x - L.dir * 7 * u * L.k;
      if (Math.abs(tx - c.x) > 2.5 * u) {
        c.mode = "walk";
        c.dir = tx > c.x ? 1 : -1;
        c.x += c.dir * 4 * u * c.k * dt;
        c.phase += dt * 6;
      } else if (c.mode === "walk") c.mode = L.mode === "walk" ? "graze" : L.mode;
      else {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.mode = c.mode === "graze" ? "look" : "graze";
          c.timer = range(rand, 1.5, 4);
        }
      }
      return;
    }
    c.timer -= dt;
    if (c.mode === "walk") {
      c.x += c.dir * 3 * u * c.k * dt;
      c.phase += dt * 5;
      if (c.age > 4 && ((c.x < 10 * u && c.dir < 0) || (c.x > s.W - 10 * u && c.dir > 0))) c.dir = -c.dir;
    }
    if (c.timer <= 0) {
      if (c.tag === "spooked") {
        deerFlee(h, c, c.dir);
        return;
      }
      const r = rand();
      c.mode = c.mode !== "graze" ? "graze" : r < 0.4 ? "look" : "walk";
      c.timer = c.mode === "graze" ? range(rand, 3, 8) : range(rand, 2, 4);
      if (c.mode === "walk" && chance(rand, 0.3)) c.dir = -c.dir;
    }
    if (!c.act && chance(rand, dt * 0.25)) {
      c.act = chance(rand, 0.5) ? "ear" : "tail";
      c.actT = 0.35;
    }
  },
  draw: drawDeer,
  tap(h, c) {
    const lead = c.lead ?? c;
    if (lead.mode === "flee" || lead.tag === "spooked") return;
    lead.mode = "look";
    lead.tag = "spooked";
    lead.timer = 0.7;
    lead.dir = lead.x < h.s.W / 2 ? -1 : 1;
    h.say(c, "The deer looks up and bounds away", "heart");
  },
  startle(h, c, x) {
    if (!c.lead) deerFlee(h, c, c.x < x ? -1 : 1);
  },
};

function deerFlee(h: Habitat, c: Critter, dir: number) {
  if (c.mode === "flee") return;
  c.mode = "flee";
  c.dir = dir;
  c.phase = 0;
  c.act = "";
  void h;
}

const jellies: Def = {
  about: () => true,
  start: () => int(rand, 2, 3),
  most: () => 3,
  every: [8, 18],
  reach: 7,
  lift: 0,
  add(h, fresh) {
    const { s, u } = h;
    const k = range(rand, 0.6, 1.1);
    const c = h.spawn("jellies", "sky", range(rand, s.W * 0.08, s.W * 0.92), fresh ? s.horizon * range(rand, 0.25, 0.9) : s.horizon + 6 * u * k, k);
    c.v = pick(rand, [0.92, 0.55, 0.75, 0.1]);
  },
  update(h, c, dt) {
    const u = h.u;
    c.phase += dt * 1.5 * (c.act === "glow" ? 2.2 : 1);
    const push = Math.max(0, Math.sin(c.phase));
    c.y -= (0.6 + push * 2.6) * u * c.k * dt;
    c.x += (h.wind * 0.08 + Math.sin(c.age * 0.4 + c.v * 9) * 1.2 * u) * c.k * dt;
    if (c.y < -12 * u) c.gone = true;
  },
  draw: drawJelly,
  tap(h, c) {
    c.act = "glow";
    c.actT = 2;
    h.burst(c, 0, 6, { kind: "sparkle", speed: 10 * h.u, life: 0.9, hue: c.v, layer: "sky" });
    h.say(c, "A sky jelly glows", "sparkle");
  },
};

const tumbleweed: Def = {
  about: (h) => h.s.wx.precip === "none",
  start: () => (chance(rand, 0.35) ? 1 : 0),
  most: () => 1,
  every: [12, 30],
  reach: 6,
  lift: 2.4,
  add(h, fresh) {
    const { s, u } = h;
    const dir = Math.sign(s.wind) || coin();
    const y = range(rand, s.groundTop + 3 * u, s.bandTop + (s.bandBottom - s.bandTop) * 0.25);
    const c = h.spawn("tumbleweed", "near", fresh ? range(rand, s.W * 0.1, s.W * 0.9) : h.edge(dir, 6), y, range(rand, 0.85, 1.15));
    c.dir = dir;
    c.hy = y;
    c.vx = range(rand, 9, 14) * u + Math.abs(s.wind) * 0.6;
    c.ax = 1;
  },
  update(h, c, dt) {
    const u = h.u;
    const sp = Math.max(4 * u, c.vx + clamp(h.wind * c.dir * 0.5, -6 * u, 12 * u));
    c.x += c.dir * sp * dt;
    c.phase += (dt * sp) / (2.4 * u * c.k);
    c.ay += (dt * sp) / (7 * u);
    c.ax += (1 - c.ax) * Math.min(1, dt * 0.7);
    c.y = c.hy - Math.abs(Math.sin(c.ay)) * 2.2 * u * c.k * c.ax;
    if (h.out(c, 10)) c.gone = true;
  },
  draw: drawTumbleweed,
  tap(h, c) {
    c.ax = 2.8;
    c.vx += 5 * h.u;
    h.burst(c, 0, 5, { kind: "dot", speed: 8 * h.u, life: 0.7, gravity: 20 * h.u, size: 0.7, color: h.s.tint(rgb(0xc8a878), 0.6) });
    h.say(c, "The tumbleweed bounces along", "swirl");
  },
};

const ladybugs: Def = {
  about: (h) => !h.s.light.dark && h.s.wx.precip === "none",
  start: () => 2,
  most: () => 2,
  every: [10, 25],
  reach: 6,
  lift: 0.6,
  add(h, fresh) {
    const { s, u } = h;
    const [layer, x, y] = h.flowers.length && chance(rand, 0.5) ? flowerPoint(h) : (["near", range(rand, s.W * 0.06, s.W * 0.94), h.frontY()] as [LayerName, number, number]);
    const c = h.spawn("ladybugs", layer, x, y, DEPTH[layer] * range(rand, 1, 1.15));
    c.ay = y;
    c.hx = x;
    c.hy = y;
    if (fresh) {
      c.mode = "walk";
      c.timer = range(rand, 1, 4);
    } else {
      c.mode = "fly";
      c.ax = x + coin() * range(rand, 20, 40) * u;
      c.ay = y - range(rand, 20, 35) * u;
      c.x = c.ax;
      c.y = c.ay;
      c.timer = 0;
      c.vx = 1 / 1.6;
      c.dir = c.hx > c.ax ? 1 : -1;
    }
  },
  update(h, c, dt) {
    const { s, u } = h;
    if (c.mode === "fly" || c.mode === "out") {
      c.phase += dt * 40;
      c.timer = Math.min(1, c.timer + c.vx * dt);
      const p = c.timer;
      c.x = lerp(c.ax, c.hx, p);
      c.y = lerp(c.ay, c.hy, c.mode === "out" ? p * p : ease(p)) - Math.sin(p * Math.PI) * 5 * u;
      if (p >= 1) {
        if (c.mode === "out") c.gone = true;
        else {
          c.mode = "walk";
          c.timer = range(rand, 1, 3);
        }
      }
      return;
    }
    c.timer -= dt;
    if (c.mode === "walk") {
      c.x += c.dir * 1.4 * u * c.k * dt;
      c.phase += dt * 12;
      if ((c.x < 4 * u && c.dir < 0) || (c.x > s.W - 4 * u && c.dir > 0)) c.dir = -c.dir;
      if (c.timer <= 0) {
        c.mode = "rest";
        c.timer = range(rand, 1, 4);
      }
    } else if (c.timer <= 0) {
      if (chance(rand, 0.2)) {
        // A short flight to somewhere near.
        c.mode = "fly";
        c.ax = c.x;
        c.ay = c.y;
        c.hx = clamp(c.x + coin() * range(rand, 10, 30) * u, 6 * u, s.W - 6 * u);
        c.hy = c.layer === "near" ? h.frontY() : c.y;
        c.timer = 0;
        c.vx = 1 / 1.2;
        c.dir = c.hx > c.x ? 1 : -1;
      } else {
        c.mode = "walk";
        c.dir = coin();
        c.timer = range(rand, 1.5, 4);
      }
    }
  },
  draw: drawLadybug,
  tap(h, c) {
    if (c.mode === "out") return;
    c.mode = "out";
    c.ax = c.x;
    c.ay = c.y;
    c.hx = c.x + coin() * range(rand, 14, 30) * h.u;
    c.hy = c.y - range(rand, 40, 60) * h.u;
    c.timer = 0;
    c.vx = 1 / 1.4;
    c.dir = c.hx > c.x ? 1 : -1;
    h.burst(c, 1, 3, { kind: "sparkle", speed: 6 * h.u, life: 0.6, hue: 0.0, layer: "front" });
    h.say(c, "A ladybug flies off", "heart");
  },
};

/** Every kind, in the order they settle in. */
const KINDS: readonly Kind[] = [
  "smoke",
  "steam",
  "birds",
  "perched",
  "crows",
  "gulls",
  "owl",
  "cat",
  "bats",
  "butterflies",
  "dragonflies",
  "bees",
  "fish",
  "ducks",
  "koi",
  "frogs",
  "crabs",
  "sails",
  "balloons",
  "plane",
  "satellite",
  "moths",
  "snail",
  "squirrel",
  "deer",
  "jellies",
  "tumbleweed",
  "ladybugs",
];

const DEFS: Record<Kind, Def> = {
  birds,
  perched,
  butterflies,
  dragonflies,
  bees,
  bats,
  owl,
  cat,
  crows,
  fish,
  ducks,
  koi,
  frogs,
  crabs,
  gulls,
  sails,
  balloons,
  smoke,
  steam,
  plane,
  satellite,
  moths,
  snail,
  squirrel,
  deer,
  jellies,
  tumbleweed,
  ladybugs,
};

// --- drawings ----------------------------------------------------------------------------
// Each is in scene units at the creature's size, its feet at 0, 0, facing +x.

/** A bird seen from afar: two curved wings. */
function flyer(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter, color: string, span: number, width: number) {
  const f = c.act === "glide" ? 0.3 : Math.sin(c.phase);
  const a = span / 2;
  pose(h, ctx, c, 0, false);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(-a, -f * a * 0.62);
  ctx.quadraticCurveTo(-a * 0.45, -0.35, 0, 0);
  ctx.quadraticCurveTo(a * 0.45, -0.35, a, -f * a * 0.62);
  ctx.stroke();
  ctx.restore();
}

function songbird(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const look = SONGBIRDS[songbirdOf(c)];
  const peck = c.act === "peck" ? arc(c, 0.5) : 0;
  const hop = c.act === "hop" ? arc(c, 0.35) * 1.2 : 0;
  const preen = c.act === "preen" ? Math.sin(c.age * 14) * 0.3 : 0;
  pose(h, ctx, c, hop);
  ctx.strokeStyle = h.ink(look.head, 0.6);
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(-1.1, -1.2);
  ctx.lineTo(-2.3, -1.8 + preen * 0.5);
  ctx.stroke();
  ctx.fillStyle = h.ink(look.back, 0.6);
  ctx.beginPath();
  ctx.ellipse(0, -1.3, 1.5, 1.05, -0.25, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(look.belly, 0.6);
  ctx.beginPath();
  ctx.ellipse(0.35, -0.95, 0.9, 0.6, -0.2, 0, TAU);
  ctx.fill();
  const hx = 1 + peck * 0.5;
  const hy = -2.35 + peck * 1.1 + preen;
  ctx.fillStyle = h.ink(look.head, 0.6);
  ctx.beginPath();
  ctx.arc(hx, hy, 0.78, 0, TAU);
  ctx.fill();
  if (songbirdOf(c) === 1) {
    ctx.fillStyle = h.ink(0xffffff, 0.5);
    ctx.beginPath();
    ctx.arc(hx + 0.25, hy - 0.15, 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = h.ink(0x2a2420, 0.5);
  ctx.beginPath();
  ctx.moveTo(hx + 0.62, hy - 0.2);
  ctx.lineTo(hx + 1.3, hy + 0.08);
  ctx.lineTo(hx + 0.6, hy + 0.3);
  ctx.closePath();
  ctx.arc(hx + 0.25, hy - 0.15, 0.17, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function crow(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const peck = c.act === "peck" ? arc(c, 0.5) : 0;
  const caw = c.act === "caw" ? arc(c, 0.6) : 0;
  const hop = c.act === "hop" ? arc(c, 0.35) * 1.4 : c.act === "walk" ? Math.abs(Math.sin(c.age * 10)) * 0.4 : 0;
  pose(h, ctx, c, hop);
  const black = h.ink(0x1c1e26, 0.5);
  ctx.strokeStyle = h.ink(0x30323a, 0.5);
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(-0.1, -0.8);
  ctx.lineTo(-0.2, 0);
  ctx.moveTo(0.5, -0.8);
  ctx.lineTo(0.6, 0);
  ctx.stroke();
  ctx.fillStyle = black;
  ctx.beginPath();
  ctx.moveTo(-1.6, -1.7);
  ctx.lineTo(-3.8, -1.1);
  ctx.lineTo(-3.6, -0.5);
  ctx.lineTo(-1.5, -1.0);
  ctx.closePath();
  ctx.ellipse(-0.2, -2.0, 2.2, 1.4, -0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = h.ink(0x4a5a88, 0.5);
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.ellipse(-0.4, -2.0, 1.4, 0.75, -0.3, Math.PI * 1.1, Math.PI * 1.7);
  ctx.stroke();
  const hx = 1.5 + peck * 0.6;
  const hy = -3.3 + peck * 1.9 - caw * 0.3;
  ctx.fillStyle = black;
  ctx.beginPath();
  ctx.arc(hx, hy, 1.05, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(0x30323a, 0.5);
  ctx.beginPath();
  if (caw > 0.2) {
    ctx.moveTo(hx + 0.8, hy - 0.35);
    ctx.lineTo(hx + 2.0, hy - 0.75 - caw * 0.4);
    ctx.lineTo(hx + 0.9, hy + 0.05);
    ctx.moveTo(hx + 0.9, hy + 0.15);
    ctx.lineTo(hx + 1.9, hy + 0.5 + caw * 0.4);
    ctx.lineTo(hx + 0.8, hy + 0.45);
  } else {
    ctx.moveTo(hx + 0.8, hy - 0.3);
    ctx.lineTo(hx + 2.1, hy + 0.1);
    ctx.lineTo(hx + 0.8, hy + 0.45);
  }
  ctx.fill();
  ctx.fillStyle = h.ink(0xb0b8c8, 0.5);
  ctx.beginPath();
  ctx.arc(hx + 0.3, hy - 0.2, 0.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawOwl(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const puff = c.act === "puff" ? 1 + 0.16 * arc(c, 1.2) : 1;
  const hoot = c.act === "hoot";
  const bob = hoot ? Math.sin(clamp(1 - c.actT, 0, 1) * Math.PI * 3) * 0.3 : 0;
  const shut = hoot || c.act === "blink";
  pose(h, ctx, c, 0, false);
  ctx.scale(puff, puff);
  const fx = c.ax;
  ctx.fillStyle = h.ink(0x8a6c52, 0.5);
  ctx.beginPath();
  ctx.ellipse(0, -2.1, 1.75, 2.15, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(0x6a523e, 0.5);
  ctx.beginPath();
  ctx.ellipse(-1.35, -2.0, 0.55, 1.5, 0.15, 0, TAU);
  ctx.ellipse(1.35, -2.0, 0.55, 1.5, -0.15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(0xd8c29c, 0.5);
  ctx.beginPath();
  ctx.ellipse(0, -1.5, 1.0, 1.35, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = h.ink(0x8a6c52, 0.5);
  ctx.lineWidth = 0.2;
  ctx.beginPath();
  for (const [x, y] of [
    [-0.4, -2.0],
    [0.4, -2.0],
    [0, -1.3],
    [-0.45, -0.8],
    [0.45, -0.8],
  ]) {
    ctx.moveTo(x - 0.22, y - 0.12);
    ctx.lineTo(x, y + 0.06);
    ctx.lineTo(x + 0.22, y - 0.12);
  }
  ctx.stroke();
  const hx = fx * 0.4;
  const hy = -4 + bob;
  ctx.fillStyle = h.ink(0x8a6c52, 0.5);
  ctx.beginPath();
  ctx.ellipse(hx, hy, 1.6, 1.3, 0, 0, TAU);
  ctx.moveTo(hx - 1.35, hy - 0.6);
  ctx.lineTo(hx - 1.55, hy - 1.75);
  ctx.lineTo(hx - 0.6, hy - 1.0);
  ctx.moveTo(hx + 1.35, hy - 0.6);
  ctx.lineTo(hx + 1.55, hy - 1.75);
  ctx.lineTo(hx + 0.6, hy - 1.0);
  ctx.fill();
  ctx.fillStyle = h.ink(0xe6d6b4, 0.5);
  ctx.beginPath();
  ctx.ellipse(fx, hy + 0.05, 1.25, 0.95, 0, 0, TAU);
  ctx.fill();
  if (shut) {
    ctx.strokeStyle = h.ink(0x4a3a2e, 0.4);
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    ctx.arc(fx - 0.55, hy - 0.15, 0.32, 0.2, Math.PI - 0.2);
    ctx.moveTo(fx + 0.87, hy - 0.05);
    ctx.arc(fx + 0.55, hy - 0.15, 0.32, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else {
    ctx.fillStyle = css(h.s.tint(rgb(0xffd24a), 0.15));
    ctx.beginPath();
    ctx.arc(fx - 0.55, hy - 0.1, 0.42, 0, TAU);
    ctx.arc(fx + 0.55, hy - 0.1, 0.42, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1a140e";
    ctx.beginPath();
    ctx.arc(fx - 0.55 + fx * 0.15, hy - 0.1, 0.2, 0, TAU);
    ctx.arc(fx + 0.55 + fx * 0.15, hy - 0.1, 0.2, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = h.ink(0xc8a050, 0.4);
  ctx.beginPath();
  ctx.moveTo(fx - 0.18, hy + 0.25);
  ctx.lineTo(fx + 0.18, hy + 0.25);
  ctx.lineTo(fx, hy + 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const CATS = [
  { fur: 0xe8a050, chest: 0xfaf0e0, ear: 0xc07830 },
  { fur: 0x8a8e98, chest: 0xe8e8ee, ear: 0x6a6e78 },
  { fur: 0x2a2a32, chest: 0x2a2a32, ear: 0x1a1a20 },
  { fur: 0xf4f0e8, chest: 0xffffff, ear: 0xe8b0a8 },
];

function drawCat(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const look = CATS[Math.floor(c.v * CATS.length) % CATS.length];
  const fur = h.ink(look.fur, 0.6);
  const night = h.s.light.dark;
  pose(h, ctx, c);
  ctx.fillStyle = fur;
  ctx.strokeStyle = fur;
  if (c.mode === "sleep") {
    const breathe = 1 + Math.sin(c.phase * 2.5) * 0.04;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-2.0, -0.4);
    ctx.quadraticCurveTo(-1.2, 0.3, 1.0, -0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -1.1 * breathe, 2.2, 1.15 * breathe, 0, 0, TAU);
    ctx.arc(1.6, -1.3, 0.95, 0, TAU);
    ctx.moveTo(1.0, -1.9);
    ctx.lineTo(1.2, -2.7);
    ctx.lineTo(1.65, -2.1);
    ctx.moveTo(1.8, -2.15);
    ctx.lineTo(2.25, -2.75);
    ctx.lineTo(2.4, -1.85);
    ctx.fill();
    ctx.strokeStyle = h.ink(0x2a2420, 0.5);
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.arc(1.95, -1.4, 0.25, 0.3, Math.PI - 0.3);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (c.mode === "walk" || c.act === "arch") {
    const arch = c.act === "arch" ? arc(c, 1.1) : 0;
    const g = c.mode === "walk" ? Math.sin(c.phase) * 0.45 : 0;
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(-1.4, -1.6);
    ctx.lineTo(-1.4 + g, 0);
    ctx.moveTo(-0.9, -1.6);
    ctx.lineTo(-0.9 - g, 0);
    ctx.moveTo(1.0, -1.6);
    ctx.lineTo(1.0 - g, 0);
    ctx.moveTo(1.5, -1.6);
    ctx.lineTo(1.5 + g, 0);
    ctx.stroke();
    ctx.lineWidth = 0.7 + arch * 0.7;
    ctx.beginPath();
    ctx.moveTo(-1.9, -2.2 - arch);
    ctx.quadraticCurveTo(-3.2, -3.0 - arch, -2.9 + Math.sin(c.phase * 0.5) * 0.3, -4.6 - arch);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -2.0 - arch * 0.8, 2.1, 0.95 + arch * 0.3, 0, 0, TAU);
    ctx.arc(2.0, -2.8 - arch * 0.3, 1.1, 0, TAU);
    ctx.moveTo(1.3, -3.5);
    ctx.lineTo(1.4, -4.5);
    ctx.lineTo(2.0, -3.8);
    ctx.moveTo(2.2, -3.85);
    ctx.lineTo(2.75, -4.5);
    ctx.lineTo(2.95, -3.3);
    ctx.fill();
    catEye(h, ctx, 2.55, -2.9, night, false);
    ctx.restore();
    return;
  }
  if (c.act === "stretch") {
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(-2.1, -2.5);
    ctx.quadraticCurveTo(-2.7, -4.6, -1.7, -5.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2.1, 0);
    ctx.lineTo(-2.3, -2.6);
    ctx.quadraticCurveTo(-1.0, -3.3, 0.6, -1.7);
    ctx.lineTo(3.0, -0.5);
    ctx.lineTo(3.0, 0);
    ctx.lineTo(0.5, 0);
    ctx.quadraticCurveTo(-0.6, -1.2, -1.3, 0);
    ctx.closePath();
    ctx.arc(1.4, -1.9, 1.05, 0, TAU);
    ctx.moveTo(0.75, -2.5);
    ctx.lineTo(0.8, -3.5);
    ctx.lineTo(1.4, -2.85);
    ctx.moveTo(1.6, -2.9);
    ctx.lineTo(2.2, -3.5);
    ctx.lineTo(2.35, -2.3);
    ctx.fill();
    ctx.strokeStyle = h.ink(0x2a2420, 0.5);
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.arc(1.9, -2.0, 0.22, 0.3, Math.PI - 0.3);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Sitting up, tail swishing.
  const swish = Math.sin(c.phase) * 0.6;
  const groom = c.act === "groom";
  const look2 = c.act === "look";
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-1.4, -0.3);
  ctx.quadraticCurveTo(-3.4, -0.2 + swish * 0.3, -2.8 + swish, -2.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1.7, 0);
  ctx.bezierCurveTo(-2.1, -2.6, -0.9, -3.6, 0.4, -3.3);
  ctx.quadraticCurveTo(1.5, -2.2, 1.3, 0);
  ctx.closePath();
  const hx = groom ? 1.05 : 0.75;
  const hy = groom ? -3.5 : -4.0;
  ctx.arc(hx, hy, 1.25, 0, TAU);
  ctx.moveTo(hx - 0.95, hy - 0.6);
  ctx.lineTo(hx - 0.8, hy - 1.9);
  ctx.lineTo(hx - 0.05, hy - 1.0);
  ctx.moveTo(hx + 0.15, hy - 1.15);
  ctx.lineTo(hx + 0.85, hy - 1.9);
  ctx.lineTo(hx + 1.15, hy - 0.5);
  ctx.fill();
  if (look.chest !== look.fur) {
    ctx.fillStyle = h.ink(look.chest, 0.6);
    ctx.beginPath();
    ctx.ellipse(0.75, -1.9, 0.45, 1.05, 0.1, 0, TAU);
    ctx.fill();
  }
  if (groom) {
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(1.7, -2.9 + Math.sin(c.age * 12) * 0.2, 0.35, 0.55, 0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = h.ink(0x2a2420, 0.5);
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.arc(hx + 0.55, hy - 0.05, 0.22, 0.3, Math.PI - 0.3);
    ctx.stroke();
  } else if (look2) {
    catEye(h, ctx, hx - 0.4, hy - 0.05, night, true);
    catEye(h, ctx, hx + 0.45, hy - 0.05, night, true);
  } else catEye(h, ctx, hx + 0.6, hy - 0.1, night, false);
  ctx.restore();
}

function catEye(h: Habitat, ctx: CanvasRenderingContext2D, x: number, y: number, night: boolean, front: boolean) {
  ctx.fillStyle = night ? css(rgb(0xd8ff70), 0.95) : h.ink(0x2a2a20, 0.4);
  ctx.beginPath();
  ctx.arc(x, y, night ? 0.26 : front ? 0.2 : 0.17, 0, TAU);
  ctx.fill();
}

function drawBat(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const f = Math.sin(c.phase);
  pose(h, ctx, c, 0, false);
  ctx.fillStyle = h.ink(0x16121e, 0.3);
  ctx.beginPath();
  ctx.moveTo(0, -0.2);
  ctx.lineTo(-1.2, -1.3 * f - 0.2);
  ctx.lineTo(-2.7, -0.9 * f - 0.1);
  ctx.lineTo(-2.1, 0.25);
  ctx.lineTo(-1.6, 0);
  ctx.lineTo(-1.05, 0.5);
  ctx.lineTo(-0.4, 0.3);
  ctx.lineTo(0.4, 0.3);
  ctx.lineTo(1.05, 0.5);
  ctx.lineTo(1.6, 0);
  ctx.lineTo(2.1, 0.25);
  ctx.lineTo(2.7, -0.9 * f - 0.1);
  ctx.lineTo(1.2, -1.3 * f - 0.2);
  ctx.closePath();
  ctx.ellipse(0, 0.05, 0.5, 0.72, 0, 0, TAU);
  ctx.moveTo(-0.4, -0.45);
  ctx.lineTo(-0.3, -1.0);
  ctx.lineTo(-0.05, -0.55);
  ctx.moveTo(0.4, -0.45);
  ctx.lineTo(0.3, -1.0);
  ctx.lineTo(0.05, -0.55);
  ctx.fill();
  ctx.restore();
}

function drawButterfly(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const look = BUTTERFLY[c.v] ?? BUTTERFLY[0];
  const w = c.mode === "rest" ? 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(c.phase)) : 0.12 + 0.88 * Math.abs(Math.sin(c.phase));
  pose(h, ctx, c, 0, false);
  ctx.rotate(c.dir * 0.3);
  ctx.fillStyle = h.ink(look.fore, 0.55);
  ctx.beginPath();
  ctx.ellipse(-1.05 * w, -0.55, 1.1 * w + 0.12, 0.85, 0.5, 0, TAU);
  ctx.ellipse(1.05 * w, -0.55, 1.1 * w + 0.12, 0.85, -0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(look.hind, 0.55);
  ctx.beginPath();
  ctx.ellipse(-0.75 * w, 0.5, 0.75 * w + 0.1, 0.6, -0.4, 0, TAU);
  ctx.ellipse(0.75 * w, 0.5, 0.75 * w + 0.1, 0.6, 0.4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = h.ink(look.edge, 0.5);
  ctx.lineWidth = 0.38;
  ctx.beginPath();
  ctx.moveTo(0, -0.9);
  ctx.lineTo(0, 1.0);
  ctx.moveTo(0, -0.9);
  ctx.lineTo(-0.5, -1.8);
  ctx.moveTo(0, -0.9);
  ctx.lineTo(0.5, -1.8);
  ctx.stroke();
  ctx.restore();
}

const DRAGON = [0xe0452e, 0x3a7ad8, 0x3aa88a];

function drawDragonfly(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const body = h.ink(DRAGON[c.v] ?? DRAGON[1], 0.45);
  pose(h, ctx, c);
  const sh = c.mode === "rest" ? 0 : Math.sin(c.phase);
  ctx.fillStyle = h.ink(0xe8f4ff, 0.35);
  ctx.globalAlpha *= 0.6;
  ctx.beginPath();
  if (c.mode === "rest") {
    ctx.ellipse(0.4, -0.25, 2.4, 0.4, -0.08, 0, TAU);
    ctx.ellipse(0.2, 0.15, 2.2, 0.35, 0.1, 0, TAU);
  } else {
    ctx.ellipse(0.4, -1.2 - sh * 0.3, 0.4, 1.6, 0.35 * sh, 0, TAU);
    ctx.ellipse(1.0, -1.05 + sh * 0.3, 0.32, 1.35, -0.25 * sh, 0, TAU);
  }
  ctx.fill();
  ctx.globalAlpha /= 0.6;
  ctx.strokeStyle = body;
  ctx.lineWidth = 0.42;
  ctx.beginPath();
  ctx.moveTo(-3.4, 0.25);
  ctx.lineTo(0.4, 0);
  ctx.stroke();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0.7, 0, 0.75, 0.45, 0, 0, TAU);
  ctx.arc(1.55, -0.05, 0.42, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawBee(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  pose(h, ctx, c);
  const flick = 0.5 + 0.5 * Math.abs(Math.sin(c.phase));
  ctx.fillStyle = h.ink(0xf4f8ff, 0.3);
  ctx.globalAlpha *= 0.7;
  ctx.beginPath();
  ctx.ellipse(-0.2, -1.0, 0.5, 0.85 * flick, -0.3, 0, TAU);
  ctx.ellipse(0.35, -0.95, 0.42, 0.75 * flick, 0.2, 0, TAU);
  ctx.fill();
  ctx.globalAlpha /= 0.7;
  ctx.fillStyle = h.ink(0xf6c02a, 0.5);
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.25, 0.85, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = h.ink(0x2a2218, 0.4);
  ctx.lineWidth = 0.36;
  ctx.beginPath();
  ctx.moveTo(-0.3, -0.75);
  ctx.lineTo(-0.3, 0.75);
  ctx.moveTo(0.35, -0.72);
  ctx.lineTo(0.35, 0.72);
  ctx.moveTo(-1.2, 0.05);
  ctx.lineTo(-1.6, 0.15);
  ctx.stroke();
  ctx.fillStyle = h.ink(0x2a2218, 0.4);
  ctx.beginPath();
  ctx.arc(1.15, -0.05, 0.48, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFish(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  if (c.mode === "jump") {
    pose(h, ctx, c);
    ctx.rotate((c.timer - 0.5) * 1.7);
    ctx.fillStyle = h.ink(0xc8d8e8, 0.45);
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.2, 0.8, 0, 0, TAU);
    ctx.moveTo(-1.9, 0);
    ctx.lineTo(-3.1, -0.95);
    ctx.lineTo(-3.1, 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = h.ink(0x6a8aa8, 0.45);
    ctx.beginPath();
    ctx.ellipse(0.1, -0.35, 1.7, 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1a2030";
    ctx.beginPath();
    ctx.arc(1.4, -0.15, 0.16, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }
  const wig = Math.sin(c.phase) * 0.5;
  pose(h, ctx, c);
  ctx.globalAlpha *= 0.26;
  ctx.fillStyle = h.ink(0x0c2030, 0.3);
  ctx.beginPath();
  ctx.ellipse(0, 0, 2.2, 0.6, 0, 0, TAU);
  ctx.moveTo(-1.9, 0);
  ctx.lineTo(-3.0, -0.8 + wig);
  ctx.lineTo(-3.0, 0.8 + wig);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDuck(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const bob = Math.sin(c.phase + c.v * 6) * 0.25;
  const moving = c.lead ? c.lead.mode !== "sit" : true;
  pose(h, ctx, c, bob);
  if (moving) {
    ctx.strokeStyle = css([235, 245, 255], 0.35);
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(-1.8, 0.15);
    ctx.lineTo(-4.4, -0.25);
    ctx.moveTo(-1.8, 0.3);
    ctx.lineTo(-4.2, 0.85);
    ctx.stroke();
  }
  if (c.tag === "duckling") {
    ctx.fillStyle = h.ink(0xf4d860, 0.55);
    ctx.beginPath();
    ctx.ellipse(0, -0.55, 1.1, 0.62, 0, 0, TAU);
    ctx.arc(0.8, -1.3, 0.52, 0, TAU);
    ctx.fill();
    ctx.fillStyle = h.ink(0xf09a30, 0.5);
    ctx.beginPath();
    ctx.moveTo(1.2, -1.4);
    ctx.lineTo(1.75, -1.22);
    ctx.lineTo(1.2, -1.05);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#1a1a1e";
    ctx.beginPath();
    ctx.arc(0.95, -1.42, 0.12, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }
  const drake = c.tag === "drake";
  const dip = c.act === "dip" ? arc(c, 1.4) : 0;
  ctx.fillStyle = h.ink(drake ? 0xc8c0b4 : 0xa08060, 0.55);
  ctx.beginPath();
  ctx.moveTo(-1.6, -1.0);
  ctx.lineTo(-2.7, -1.7 - dip * 0.6);
  ctx.lineTo(-1.9, -0.35);
  ctx.closePath();
  ctx.ellipse(-0.1, -0.75, 2.1, 0.95, 0.05, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(drake ? 0x8a8a90 : 0x705038, 0.55);
  ctx.beginPath();
  ctx.ellipse(-0.35, -1.0, 1.2, 0.5, 0.1, 0, TAU);
  ctx.fill();
  const hx = 1.55 + dip * 0.5;
  const hy = -2.35 + dip * 1.6;
  ctx.fillStyle = h.ink(drake ? 0x2a7a50 : 0x8a6a48, 0.55);
  ctx.beginPath();
  ctx.ellipse(1.3, (hy - 0.75) / 2, 0.45, 0.75, 0, 0, TAU);
  ctx.arc(hx, hy, 0.72, 0, TAU);
  ctx.fill();
  if (drake) {
    ctx.strokeStyle = h.ink(0xffffff, 0.5);
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    ctx.moveTo(1.0, hy + 0.75);
    ctx.lineTo(1.7, hy + 0.75);
    ctx.stroke();
  }
  ctx.fillStyle = h.ink(0xf0a030, 0.5);
  ctx.beginPath();
  ctx.moveTo(hx + 0.6, hy - 0.05);
  ctx.lineTo(hx + 1.5, hy + 0.2);
  ctx.lineTo(hx + 0.55, hy + 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#1a1a1e";
  ctx.beginPath();
  ctx.arc(hx + 0.2, hy - 0.15, 0.14, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css([235, 245, 255], 0.3);
  ctx.fillRect(-2.0, -0.1, 4.0, 0.28);
  ctx.restore();
}

function drawKoi(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const look = KOI[c.v] ?? KOI[0];
  const k = c.k * h.u;
  const wig = Math.sin(c.ax) * 0.45;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(k, k * 0.55);
  ctx.rotate(c.phase);
  ctx.globalAlpha *= 0.88;
  ctx.fillStyle = h.ink(look.body, 0.45);
  ctx.beginPath();
  ctx.ellipse(0, 0, 2.5, 0.85, 0, 0, TAU);
  ctx.moveTo(-2.1, 0);
  ctx.lineTo(-3.5, -1.0 + wig);
  ctx.lineTo(-3.3, wig * 0.5);
  ctx.lineTo(-3.5, 1.0 + wig);
  ctx.closePath();
  ctx.ellipse(0.8, -0.95, 0.5, 0.25, -0.4, 0, TAU);
  ctx.ellipse(0.8, 0.95, 0.5, 0.25, 0.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(look.patch, 0.45);
  ctx.beginPath();
  ctx.ellipse(0.7, 0, 0.9, 0.58, 0, 0, TAU);
  ctx.ellipse(-0.9, 0.08, 0.55, 0.42, 0, 0, TAU);
  ctx.fill();
  if (look.dots) {
    ctx.fillStyle = h.ink(0x22222a, 0.45);
    ctx.beginPath();
    ctx.arc(-0.2, -0.3, 0.25, 0, TAU);
    ctx.arc(-1.4, 0.2, 0.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawPads(h: Habitat, ctx: CanvasRenderingContext2D) {
  const u = h.u;
  for (const p of h.pads) {
    const rx = 2.8 * u * p.k;
    const ry = 1 * u * p.k;
    ctx.fillStyle = h.ink(0x4a9a48, 0.6);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.ellipse(p.x, p.y, rx, ry, 0, p.turn + 0.35, p.turn + TAU);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = h.ink(0x6ab85a, 0.6);
    ctx.beginPath();
    ctx.ellipse(p.x - rx * 0.2, p.y - ry * 0.25, rx * 0.5, ry * 0.4, 0, 0, TAU);
    ctx.fill();
    if (p.bloom && !p.who) {
      ctx.fillStyle = h.ink(0xf7b8d0, 0.5);
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = Math.PI + (i / 4) * Math.PI;
        ctx.ellipse(p.x + Math.cos(a) * 0.7 * u * p.k, p.y - 0.6 * u * p.k + Math.sin(a) * 0.7 * u * p.k, 0.55 * u * p.k, 0.3 * u * p.k, a, 0, TAU);
      }
      ctx.fill();
    }
  }
}

function drawFrog(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const climbing = c.mode === "climb";
  if (climbing) ctx.globalAlpha *= c.timer;
  pose(h, ctx, c, climbing ? -(1 - c.timer) * 1.2 : 0);
  const green = h.ink(0x5aaa4c, 0.55);
  if (c.mode === "hop") {
    const p = c.timer;
    ctx.rotate((p - 0.5) * 0.9);
    ctx.strokeStyle = h.ink(0x3f7a3a, 0.55);
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(-0.8, -0.9);
    ctx.lineTo(-2.4, -0.4);
    ctx.lineTo(-3.0, -0.9);
    ctx.stroke();
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.ellipse(0, -1.0, 1.7, 0.65, -0.2, 0, TAU);
    ctx.arc(0.9, -1.55, 0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }
  const croak = c.act === "croak" ? Math.max(0, Math.sin((1 - c.actT / 1.3) * Math.PI * 3)) : 0;
  if (croak > 0) {
    ctx.fillStyle = h.ink(0xf0f4c8, 0.5);
    ctx.beginPath();
    ctx.ellipse(1.15, -0.5, 0.45 + 0.45 * croak, 0.35 + 0.35 * croak, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = h.ink(0x3f7a3a, 0.55);
  ctx.beginPath();
  ctx.ellipse(-0.8, -0.4, 0.95, 0.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = green;
  ctx.beginPath();
  ctx.ellipse(0.1, -0.85, 1.35, 0.85, -0.2, 0, TAU);
  ctx.arc(0.9, -1.7, 0.42, 0, TAU);
  ctx.arc(0.2, -1.78, 0.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#16201a";
  ctx.beginPath();
  if (c.act === "blink") {
    ctx.fillRect(0.75, -1.8, 0.4, 0.12);
    ctx.fillRect(0.05, -1.86, 0.36, 0.12);
  } else {
    ctx.arc(1.0, -1.78, 0.19, 0, TAU);
    ctx.arc(0.3, -1.84, 0.17, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawCrab(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const walk = c.mode === "walk" || c.mode === "out" ? Math.sin(c.phase) * 0.35 : 0;
  const wave = c.act === "wave" ? 0.5 + Math.sin(c.age * 18) * 0.5 : c.act === "claws" ? arc(c, 0.8) * 0.7 : 0;
  pose(h, ctx, c, 0, false);
  const red = h.ink(0xe0603a, 0.55);
  ctx.strokeStyle = h.ink(0xc84a30, 0.55);
  ctx.lineWidth = 0.32;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lift = (i % 2 ? walk : -walk) * side;
      ctx.moveTo(side * 0.9, -0.6 + i * 0.12);
      ctx.lineTo(side * (1.55 + i * 0.3), -0.9 + i * 0.15 + lift);
      ctx.lineTo(side * (1.8 + i * 0.35), 0);
    }
    ctx.moveTo(side * 1.0, -0.95);
    ctx.lineTo(side * 1.55, -1.75 - wave);
  }
  ctx.moveTo(-0.35, -1.4);
  ctx.lineTo(-0.45, -2.0);
  ctx.moveTo(0.35, -1.4);
  ctx.lineTo(0.45, -2.0);
  ctx.stroke();
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.ellipse(0, -0.9, 1.35, 0.78, 0, 0, TAU);
  ctx.arc(-1.7, -2.0 - wave, 0.5, 0, TAU);
  ctx.arc(1.7, -2.0 - wave, 0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1a1418";
  ctx.beginPath();
  ctx.arc(-0.45, -2.05, 0.18, 0, TAU);
  ctx.arc(0.45, -2.05, 0.18, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawGullFlying(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const flapping = c.act === "flap" || c.mode === "in" || c.mode === "out";
  const f = flapping ? Math.sin(c.phase) : 0.25;
  pose(h, ctx, c, 0, false);
  ctx.beginPath();
  ctx.moveTo(-4.2, -f * 1.8 + 0.4);
  ctx.quadraticCurveTo(-2.1, -1.4 - f * 0.6, -0.5, 0);
  ctx.lineTo(0.5, 0);
  ctx.quadraticCurveTo(2.1, -1.4 - f * 0.6, 4.2, -f * 1.8 + 0.4);
  ctx.strokeStyle = h.ink(0x5a6270, 0.5);
  ctx.lineWidth = 1.35;
  ctx.stroke();
  ctx.strokeStyle = h.ink(0xfafcff, 0.45);
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.fillStyle = h.ink(0xfafcff, 0.45);
  ctx.beginPath();
  ctx.ellipse(0, 0.15, 0.95, 0.4, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawGullSitting(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const cry = c.act === "cry" ? arc(c, 0.7) : 0;
  const preen = c.act === "preen" ? Math.sin(c.age * 12) * 0.3 : 0;
  pose(h, ctx, c);
  ctx.strokeStyle = h.ink(0xe8a080, 0.5);
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(0, -0.9);
  ctx.lineTo(0, 0);
  ctx.moveTo(0.5, -0.9);
  ctx.lineTo(0.5, 0);
  ctx.stroke();
  ctx.fillStyle = h.ink(0xf6f8fa, 0.5);
  ctx.beginPath();
  ctx.ellipse(-0.1, -1.9, 2.0, 1.15, -0.15, 0, TAU);
  const hx = 1.3;
  const hy = -3.25 - cry * 0.4 + preen;
  ctx.arc(hx, hy, 0.85, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(0x9aa4b4, 0.5);
  ctx.beginPath();
  ctx.ellipse(-0.5, -2.2, 1.55, 0.6, -0.15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(0x2a2a30, 0.5);
  ctx.beginPath();
  ctx.moveTo(-1.6, -2.3);
  ctx.lineTo(-2.7, -1.75);
  ctx.lineTo(-1.6, -1.8);
  ctx.closePath();
  ctx.arc(hx + 0.3, hy - 0.15, 0.13, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(0xf2c030, 0.5);
  ctx.beginPath();
  ctx.moveTo(hx + 0.7, hy - 0.1);
  ctx.lineTo(hx + 1.75, hy + 0.05 - cry * 0.4);
  ctx.lineTo(hx + 0.7, hy + 0.35 + cry * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSail(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const look = SAILS[c.v] ?? SAILS[0];
  const rock = Math.sin(c.phase * 1.3 + c.v) * 0.05;
  const sw = c.act === "tack" ? -Math.cos(clamp(1 - c.actT / 1.4, 0, 1) * Math.PI) : 1;
  pose(h, ctx, c);
  ctx.fillStyle = css([255, 255, 255], 0.16);
  ctx.fillRect(-2.4, 0.25, 4.8, 0.35);
  ctx.rotate(rock);
  ctx.fillStyle = h.ink(look.hull, 0.55);
  ctx.beginPath();
  ctx.moveTo(-3.0, -1.1);
  ctx.lineTo(3.2, -1.1);
  ctx.lineTo(2.2, 0);
  ctx.lineTo(-2.3, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = h.ink(0x4a3a30, 0.5);
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(0.2, -1.1);
  ctx.lineTo(0.2, -9.6);
  ctx.stroke();
  ctx.fillStyle = h.ink(look.sail, 0.5);
  ctx.beginPath();
  ctx.moveTo(0.05, -9.3);
  ctx.lineTo(0.05 - 3.8 * sw, -1.6);
  ctx.lineTo(0.05, -1.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = h.ink(look.jib, 0.5);
  ctx.beginPath();
  ctx.moveTo(0.4, -8.8);
  ctx.lineTo(0.4 + 2.8 * sw, -1.5);
  ctx.lineTo(0.4, -1.5);
  ctx.closePath();
  ctx.fill();
  if (look.stripe) {
    ctx.strokeStyle = h.ink(look.stripe, 0.5);
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(0.05, -4.2);
    ctx.lineTo(0.05 - 2.45 * sw, -4.2);
    ctx.stroke();
  }
  if (h.s.light.lamps) {
    ctx.fillStyle = css(rgb(0xffd890), 0.95);
    ctx.beginPath();
    ctx.arc(0.2, -9.8, 0.35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(rgb(0xffd890), 0.18);
    ctx.beginPath();
    ctx.arc(0.2, -9.8, 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawBalloon(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const [a, b] = BALLOON[c.v] ?? BALLOON[0];
  const burn = c.act === "burn" ? Math.min(1, arc(c, c.actT > 1.2 ? 1.8 : 1.2) * 1.5) : 0;
  pose(h, ctx, c, 0, false);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 5, Math.PI * 0.8, Math.PI * 2.2);
  ctx.quadraticCurveTo(2.6, 5.5, 1.3, 7.2);
  ctx.lineTo(-1.3, 7.2);
  ctx.quadraticCurveTo(-2.6, 5.5, -4.05, 2.94);
  ctx.closePath();
  ctx.fillStyle = h.ink(a, 0.55);
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = h.ink(b, 0.55);
  ctx.beginPath();
  ctx.ellipse(0, 0.9, 1.6, 6.4, 0, 0, TAU);
  ctx.ellipse(-3.6, 0.6, 0.9, 6, 0.1, 0, TAU);
  ctx.ellipse(3.6, 0.6, 0.9, 6, -0.1, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css([255, 255, 255], 0.22);
  ctx.beginPath();
  ctx.ellipse(-1.7, -2.4, 1.3, 1.9, -0.4, 0, TAU);
  ctx.fill();
  if (burn > 0 || h.s.light.dark) {
    const g = ctx.createRadialGradient(0, 7, 0, 0, 5, 7);
    const glow = 0.15 * (h.s.light.dark ? 1 : 0) + 0.45 * burn;
    g.addColorStop(0, css(rgb(0xffb050), glow));
    g.addColorStop(1, css(rgb(0xffb050), 0));
    ctx.fillStyle = g;
    ctx.fillRect(-5, -5, 10, 13);
  }
  ctx.restore();
  ctx.strokeStyle = h.ink(0x5a4a3a, 0.5);
  ctx.lineWidth = 0.22;
  ctx.beginPath();
  ctx.moveTo(-1.2, 7.2);
  ctx.lineTo(-0.9, 8.8);
  ctx.moveTo(1.2, 7.2);
  ctx.lineTo(0.9, 8.8);
  ctx.stroke();
  if (burn > 0) {
    ctx.fillStyle = css(rgb(0xffc040), 0.9 * burn);
    ctx.beginPath();
    ctx.ellipse(0, 7.6, 0.4, 0.9 * burn + 0.2, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = h.ink(0x8a5a32, 0.55);
  ctx.fillRect(-1.0, 8.8, 2.0, 1.4);
  ctx.restore();
}

function drawPlane(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const { s, u } = h;
  const k = c.k * u;
  const dark = s.light.dark;
  const flash = c.act === "flash" ? arc(c, 0.9) : 0;
  if (!dark && c.ax > 2 * u) {
    const tx = c.x - c.dir * c.ax;
    const ty = c.y - (c.vy / Math.abs(c.vx)) * c.ax;
    const x0 = c.x - c.dir * 2.2 * k;
    const white = s.tint([255, 255, 255], 0.5);
    const g = ctx.createLinearGradient(x0, c.y, tx, ty);
    g.addColorStop(0, css(white, 0.7));
    g.addColorStop(1, css(white, 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = 0.55 * k;
    ctx.beginPath();
    ctx.moveTo(x0, c.y - 0.3 * k);
    ctx.lineTo(tx, ty - 0.9 * k);
    ctx.moveTo(x0, c.y + 0.3 * k);
    ctx.lineTo(tx, ty + 0.9 * k);
    ctx.stroke();
  }
  pose(h, ctx, c);
  ctx.strokeStyle = dark ? h.ink(0x3a3e4a, 0.4) : h.ink(0xf6f8fc, 0.35);
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-1.9, 0);
  ctx.lineTo(1.9, 0);
  ctx.moveTo(0.4, 0);
  ctx.lineTo(-0.5, 1.1);
  ctx.moveTo(0.4, 0);
  ctx.lineTo(-0.2, -0.7);
  ctx.moveTo(-1.7, 0);
  ctx.lineTo(-2.1, -0.9);
  ctx.stroke();
  if (dark || flash > 0) {
    const blink = Math.sin(c.phase * 6) > 0.5 ? 1 : 0;
    const strobe = (c.phase % 1.4 < 0.1 ? 1 : 0) + flash;
    ctx.fillStyle = css(rgb(0xff4a3a), 0.9 * blink);
    ctx.beginPath();
    ctx.arc(-0.5, 1.1, 0.35, 0, TAU);
    ctx.fill();
    if (strobe > 0) {
      ctx.fillStyle = css([255, 255, 255], Math.min(1, strobe));
      ctx.beginPath();
      ctx.arc(1.9, 0, 0.45 + flash * 0.6, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSatellite(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const u = h.u;
  const flare = c.act === "flare" ? arc(c, 1.8) : 0;
  const a = 0.75 + Math.sin(c.age * 3) * 0.1;
  if (flare > 0) {
    const r = (1.5 + flare * 4) * u;
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    g.addColorStop(0, css([255, 255, 245], 0.8 * flare));
    g.addColorStop(1, css([255, 255, 245], 0));
    ctx.fillStyle = g;
    ctx.fillRect(c.x - r, c.y - r, r * 2, r * 2);
  }
  ctx.fillStyle = css([255, 255, 240], Math.min(1, a + flare));
  ctx.beginPath();
  ctx.arc(c.x, c.y, (0.5 + flare * 0.4) * u, 0, TAU);
  ctx.fill();
}

function drawMoth(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const lamp = h.lamps[c.group];
  const color: RGB = lamp ? mix(lamp.color, [255, 255, 255], 0.6) : [240, 232, 210];
  const w = 0.25 + 0.75 * Math.abs(Math.sin(c.phase));
  pose(h, ctx, c, 0, false);
  ctx.fillStyle = css(color, 0.92);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-1.3 * w - 0.2, -0.8);
  ctx.lineTo(-0.9 * w, 0.5);
  ctx.closePath();
  ctx.moveTo(0, 0);
  ctx.lineTo(1.3 * w + 0.2, -0.8);
  ctx.lineTo(0.9 * w, 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const SHELLS = [0xb87a46, 0xd8a058, 0xc88a8a];

function drawSnail(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const u = h.u;
  if (c.ay > u) {
    ctx.strokeStyle = css(h.s.tint([235, 242, 255], 0.3), 0.28);
    ctx.lineWidth = 0.5 * u * c.k;
    ctx.beginPath();
    ctx.moveTo(c.x - c.dir * 1.6 * u * c.k, c.y - 0.1 * u);
    ctx.lineTo(c.x - c.dir * (1.6 * u * c.k + c.ay), c.y - 0.1 * u);
    ctx.stroke();
  }
  const out = c.mode === "hide" ? 0 : ease(c.ax);
  pose(h, ctx, c);
  if (out > 0.05) {
    const sway = Math.sin(c.phase * 1.3) * 0.25;
    ctx.fillStyle = h.ink(0xcdbb9a, 0.55);
    ctx.beginPath();
    ctx.ellipse(0.2 * out, -0.35, 1.5 + 0.7 * out, 0.4, 0, 0, TAU);
    ctx.ellipse(0.3 + 1.6 * out, -0.75, 0.5, 0.55, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = h.ink(0xb8a688, 0.55);
    ctx.lineWidth = 0.22;
    const ex = 0.3 + 1.6 * out;
    ctx.beginPath();
    ctx.moveTo(ex + 0.1, -1.1);
    ctx.lineTo(ex + 0.4 + sway, -1.1 - 1.3 * out);
    ctx.moveTo(ex - 0.2, -1.1);
    ctx.lineTo(ex - 0.15 + sway * 0.7, -1.0 - 1.1 * out);
    ctx.stroke();
    ctx.fillStyle = h.ink(0x3a3028, 0.5);
    ctx.beginPath();
    ctx.arc(ex + 0.4 + sway, -1.1 - 1.3 * out, 0.16, 0, TAU);
    ctx.arc(ex - 0.15 + sway * 0.7, -1.0 - 1.1 * out, 0.14, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = h.ink(SHELLS[c.v] ?? SHELLS[0], 0.55);
  ctx.beginPath();
  ctx.arc(-0.2, -1.35, 1.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = h.ink(0xf0d8a8, 0.55);
  ctx.lineWidth = 0.25;
  ctx.beginPath();
  ctx.arc(-0.15, -1.35, 0.8, 0.4, 4.4);
  ctx.moveTo(-0.05 + 0.35, -1.4);
  ctx.arc(-0.05, -1.4, 0.35, 0, 3.6);
  ctx.stroke();
  ctx.restore();
}

function drawSquirrel(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const fur = h.ink(0xa85a2e, 0.55);
  const tail = h.ink(0xc0703a, 0.55);
  const upright = c.mode === "sit";
  if (c.mode === "climb" || c.mode === "down") {
    const tree = h.trees[c.group];
    const top = tree ? tree.y + tree.h * 0.2 : c.y;
    ctx.globalAlpha *= clamp((c.y - top) / (4 * h.u), 0, 1);
  }
  pose(h, ctx, c);
  if (c.mode === "climb") ctx.rotate(-Math.PI / 2);
  if (c.mode === "down") ctx.rotate(Math.PI / 2);
  if (upright) {
    const flick = c.act === "flick" ? arc(c, 0.5) * 0.6 : 0;
    const nib = c.act === "nibble" ? Math.sin(c.age * 20) * 0.12 : 0;
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(-0.6, -0.5);
    ctx.bezierCurveTo(-3.4, -0.6, -3.6 - flick, -4.8, -1.6, -4.6 - flick);
    ctx.quadraticCurveTo(-0.6, -4.4, -1.0, -3.6);
    ctx.quadraticCurveTo(-2.2, -3.0, -0.4, -1.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(0.2, -1.3, 1.05, 1.35, 0.25, 0, TAU);
    ctx.arc(0.95, -2.85 + nib, 0.78, 0, TAU);
    ctx.moveTo(0.55, -3.45);
    ctx.lineTo(0.7, -4.3);
    ctx.lineTo(1.1, -3.5);
    ctx.fill();
    ctx.fillStyle = h.ink(0xf0dcc0, 0.55);
    ctx.beginPath();
    ctx.ellipse(0.65, -1.15, 0.45, 0.85, 0.25, 0, TAU);
    ctx.fill();
    if (c.act === "nibble") {
      ctx.fillStyle = h.ink(0x7a4a22, 0.55);
      ctx.beginPath();
      ctx.arc(1.55, -2.15 + nib, 0.38, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "#1a1210";
    ctx.beginPath();
    ctx.arc(1.25, -3.0 + nib, 0.15, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(-1.2, -1.0);
  ctx.quadraticCurveTo(-3.6, -1.2, -3.4, -3.6);
  ctx.quadraticCurveTo(-2.2, -2.4, -1.0, -1.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, -1.0, 1.6, 0.8, -0.1, 0, TAU);
  ctx.ellipse(-0.8, -0.55, 0.65, 0.45, 0, 0, TAU);
  ctx.arc(1.5, -1.55, 0.7, 0, TAU);
  ctx.moveTo(1.15, -2.05);
  ctx.lineTo(1.25, -2.8);
  ctx.lineTo(1.6, -2.15);
  ctx.fill();
  ctx.fillStyle = "#1a1210";
  ctx.beginPath();
  ctx.arc(1.75, -1.7, 0.14, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawDeer(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const fawn = c.tag === "fawn";
  const flee = c.mode === "flee";
  const graze = c.mode === "graze";
  const ear = c.act === "ear" ? arc(c, 0.35) * 0.5 : 0;
  const tailUp = flee || c.act === "tail" ? 1 : 0;
  pose(h, ctx, c, flee ? c.ay / (c.k * h.u) : 0);
  if (flee) ctx.rotate(-Math.cos(c.phase * 0.5) * 0.12);
  const coat = h.ink(fawn ? 0xc08a58 : 0xb47a4a, 0.6);
  const g = c.mode === "walk" ? Math.sin(c.phase) * 0.5 : 0;
  ctx.strokeStyle = h.ink(0x8a5a36, 0.6);
  ctx.lineWidth = 0.42;
  ctx.beginPath();
  if (flee) {
    ctx.moveTo(1.4, -2.4);
    ctx.lineTo(2.7, -1.3);
    ctx.moveTo(1.7, -2.4);
    ctx.lineTo(3.0, -1.6);
    ctx.moveTo(-1.4, -2.4);
    ctx.lineTo(-2.8, -1.3);
    ctx.moveTo(-1.7, -2.5);
    ctx.lineTo(-3.1, -1.7);
  } else {
    ctx.moveTo(-1.6, -2.4);
    ctx.lineTo(-1.6 + g, 0);
    ctx.moveTo(-1.2, -2.4);
    ctx.lineTo(-1.2 - g, 0);
    ctx.moveTo(1.3, -2.4);
    ctx.lineTo(1.3 - g, 0);
    ctx.moveTo(1.7, -2.4);
    ctx.lineTo(1.7 + g, 0);
  }
  ctx.stroke();
  const hx = graze ? 3.0 : 2.7;
  const hy = graze ? -1.2 : -5.3;
  ctx.strokeStyle = coat;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(1.6, -3.2);
  ctx.lineTo(hx - 0.35, hy + (graze ? -0.2 : 0.4));
  ctx.stroke();
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.ellipse(0, -3.0, 2.3, 1.05, 0, 0, TAU);
  ctx.ellipse(hx, hy, 0.85, 0.48, graze ? 1.0 : 0.25, 0, TAU);
  ctx.ellipse(hx - 0.45, hy - 0.6, 0.22, 0.55, -0.6 - ear, 0, TAU);
  ctx.ellipse(hx - 0.05, hy - 0.7, 0.22, 0.55, -0.2 + ear, 0, TAU);
  ctx.fill();
  ctx.fillStyle = h.ink(0xf6f0e6, 0.6);
  ctx.beginPath();
  ctx.ellipse(-2.3, -3.25 - tailUp * 0.35, 0.32, 0.5, tailUp * 0.6, 0, TAU);
  if (fawn) {
    ctx.arc(-0.6, -3.4, 0.22, 0, TAU);
    ctx.arc(0.4, -3.55, 0.2, 0, TAU);
    ctx.arc(-1.3, -3.1, 0.2, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = "#1a1210";
  ctx.beginPath();
  ctx.arc(hx + 0.15, hy - 0.15, 0.12, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawJelly(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const glow = c.act === "glow" ? arc(c, 2) : 0;
  const pulse = Math.sin(c.phase);
  const wide = 1 + pulse * 0.12;
  const tall = 1 - pulse * 0.1;
  const col = h.s.tint(hsl(c.v, 0.75, 0.78), 0.3);
  const k = c.k * h.u;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(k, k);
  const halo = (h.s.light.dark ? 0.32 : 0.14) + glow * 0.5;
  const g = ctx.createRadialGradient(0, 0.5, 0, 0, 0.5, 6);
  g.addColorStop(0, css(col, halo));
  g.addColorStop(1, css(col, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-6, -5.5, 12, 12);
  ctx.strokeStyle = css(col, 0.55);
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const x0 = (-1.2 + i * 0.8) * wide;
    const t = c.age * 2 + i;
    ctx.moveTo(x0, 0.4);
    ctx.quadraticCurveTo(x0 + Math.sin(t) * 0.7, 2.6, x0 * 0.7 + Math.sin(t + 1) * 0.5, 4.6 + pulse * 0.3);
  }
  ctx.stroke();
  ctx.fillStyle = css(col, 0.72 + glow * 0.25);
  ctx.beginPath();
  ctx.ellipse(0, 0.4, 2.4 * wide, 2.1 * tall, 0, Math.PI, TAU);
  ctx.quadraticCurveTo(0, 1.2, -2.4 * wide, 0.4);
  ctx.fill();
  ctx.fillStyle = css([255, 255, 255], 0.5);
  ctx.beginPath();
  ctx.ellipse(-0.8, -0.7, 0.6, 0.35, -0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawTumbleweed(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const u = h.u;
  const k = c.k * u;
  const up = (c.hy - c.y) / (3 * k);
  ctx.fillStyle = css([0, 0, 0], 0.16 * (1 - clamp(up, 0, 0.7)));
  ctx.beginPath();
  ctx.ellipse(c.x, c.hy + 0.2 * u, 2.2 * k * (1 - up * 0.25), 0.5 * k, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(c.x, c.y - 2.4 * k);
  ctx.scale(k, k);
  ctx.rotate(c.phase * c.dir);
  ctx.strokeStyle = h.ink(0xb89a64, 0.6);
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, TAU);
  ctx.moveTo(2.4, 0);
  ctx.ellipse(0, 0, 2.4, 1.2, 0, 0, TAU);
  ctx.moveTo(1.0, 1.8);
  ctx.ellipse(0, 0, 2.0, 1.0, 1.1, 0, TAU);
  ctx.moveTo(0.6, -1.9);
  ctx.ellipse(0, 0, 1.9, 0.9, -1.0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function drawLadybug(h: Habitat, ctx: CanvasRenderingContext2D, c: Critter) {
  const flying = c.mode === "fly" || c.mode === "out";
  if (c.mode === "out") ctx.globalAlpha *= 1 - c.timer * c.timer;
  pose(h, ctx, c);
  const red = h.ink(0xe8392a, 0.5);
  if (flying) {
    const f = Math.sin(c.phase) * 0.5;
    ctx.fillStyle = css([240, 245, 255], 0.55);
    ctx.beginPath();
    ctx.ellipse(-0.3, -1.5, 0.45, 1.0, -0.7 + f, 0, TAU);
    ctx.ellipse(0.3, -1.5, 0.45, 1.0, 0.7 - f, 0, TAU);
    ctx.fill();
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(-0.6, -0.95, 0.9, 0.45, -0.8, 0, TAU);
    ctx.ellipse(0.5, -0.95, 0.9, 0.45, 0.8, 0, TAU);
    ctx.fill();
  } else {
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(0, -0.05, 1.05, 0.95, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = "#16141a";
    ctx.beginPath();
    ctx.arc(-0.4, -0.45, 0.2, 0, TAU);
    ctx.arc(0.25, -0.7, 0.18, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css([255, 255, 255], 0.55);
    ctx.beginPath();
    ctx.arc(-0.15, -0.75, 0.14, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "#16141a";
  ctx.beginPath();
  ctx.arc(0.95, -0.35, 0.42, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// --- the engine's handle --------------------------------------------------------------------

export class Life {
  private h: Habitat;

  constructor(host: LifeHost) {
    this.h = new Habitat(host);
  }

  update(dt: number, _t: number, gust: number) {
    this.h.update(dt, gust);
  }

  draw(ctx: CanvasRenderingContext2D, layer: LayerName, _t: number) {
    this.h.draw(ctx, layer);
  }

  /** A tap at a screen point; true when it touched a creature. */
  tap(x: number, y: number): boolean {
    return this.h.tap(x, y);
  }

  /** A loud moment at screen x, such as thunder or a bell: creatures scatter. */
  startle(x: number) {
    this.h.startle(x);
  }
}
