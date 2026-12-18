// Runs a Daydream scene: the depth layers and their parallax, the weather,
// the walkers and what they do, the captain's taps, holds and drags, and
// the surprises. The panel owns the words around it; this owns the canvas.

import { type RGB, TAU, css, hsl, lighten, rgb } from "./color";
import { DaydreamAudio } from "./audio";
import { Drifter, drawLayerLights, drawTwinkles } from "./ambient";
import { type Treat, type Walker, drawWalker, headOf, hitBox, makeWalker, say, scaleOf } from "./crowd";
import { type BubbleKind, COLD_TREATS, TREATS, type TreatKind, drawSparkle, drawTreat, lookOf } from "./figure-kit";
import { nextIdea } from "./idea-pick";
import { Life } from "./life";
import { type Puff, paintPuffs, saveClipAbove } from "./paint-kit";
import { chance, int, pick, range, rand } from "./rng";
import { type BurstOptions, type Layer, type Run, type Stage, type Surprise } from "./stage";
import { SURPRISES, surpriseById } from "./surprise-list";
import { WeatherFx } from "./weather";
import { type Cloud, type DiscoveryTarget, HOURS, type LayerName, type Scene, type SceneSpec, type Spot, WEATHERS, cloudPicture, describeScene, makeScene, releasePicture, releaseScene, randomSpec, randomWeather, weathersFor } from "./world";

export type CaptionMotif = "rain" | "snow" | "flower" | "sun" | "moon" | "cloud" | "star";
export type Caption = { text: string; tone: "scene" | "hint" | "surprise" | "moment"; motif: CaptionMotif };
export type Spark = { lead: string; text: string; walkerId: number | null };

export type Hooks = {
  caption: (caption: Caption) => void;
  spark: (spark: Spark) => void;
  summary: (line: string | null) => void;
  label: (text: string) => void;
  cursor: (cursor: string) => void;
  /** Where the one sharing an idea stands, as fractions of the scene's width and height; null when nobody is. */
  speaker: (at: { x: number; y: number } | null) => void;
  /** The place, hour and weather now showing, each time they change, so another view can open on them. */
  scene?: (spec: SceneSpec) => void;
};

export type { SceneSpec };

type Burst = { x: number; y: number; vx: number; vy: number; age: number; life: number; hue: number; size: number; gravity: number; kind: NonNullable<BurstOptions["kind"]>; layer: Layer; color: RGB | null; spin: number };
type Sprout = { x: number; y: number; grow: number; hue: number };
type Build = { x: number; y: number; grow: number };
type Rain = { cloud: Cloud; left: number; drops: { x: number; y: number; floor: number }[] };
type Press = { walker: Walker | null; x: number; y: number; ms: number; dragging: boolean; held: boolean; trail: [number, number, number][] };
type Wiggle = { spot: Spot; age: number };
type Splash = { x: number; y: number; age: number; layer: LayerName; size: number };
type Jumper = { x: number; y: number; dir: number; age: number; life: number; len: number; color: RGB; layer: LayerName };
type Streak = { x: number; y: number; vx: number; vy: number; age: number; life: number };

export const SCENE_KEYS: ReadonlyMap<string, string> = new Map([
  ["Enter", "idea"], [" ", "idea"],
  ["n", "new"], ["N", "new"],
  ["t", "hour"], ["T", "hour"],
  ["w", "weather"], ["W", "weather"],
  ["s", "surprise"], ["S", "surprise"],
  ["d", "discover"], ["D", "discover"],
  ["ArrowLeft", "pan"], ["ArrowRight", "pan"],
]);

const HIT_ORDER: readonly LayerName[] = ["front", "near", "mid", "far"];
const FRAME = 1000 / 30;
const SURPRISE_FIRST = [35, 70];
const SURPRISE_EVERY = [150, 330];
const SCENE_EVERY = [8 * 60, 12 * 60];
const WEATHER_EVERY = [3 * 60, 6 * 60];
const CALM = ["walk", "idle", "look", "sit", "react"];

/** How far each depth layer moves when the view looks around, relative to the walking ground. */
const PARALLAX: Record<LayerName, number> = { sky: 1, far: 0.66, mid: 0.36, near: 0, front: -0.55 };

const HINTS = [
  "Tap the ground, a cloud or the sky",
  "Move the pointer to look around",
  "Hold the sky to make a cloud",
  "Drag someone, then let go to toss them",
  "Hold someone to tuck them in for a nap",
  "Tap a tree, a house, a bell or the water",
  "Tap the sun or the moon to move the hour on",
  "Double-tap the ground to plant flowers",
  "Drag across the sky to blow the clouds along",
];

/** How many times smaller than its CSS size a collapsed rail's canvas is. */
const THUMB = 3;
/** The canvas settings the drawing code changes, which one composition leaves to the next. */
const CARRIED = ["fillStyle", "strokeStyle", "lineWidth", "lineCap", "lineJoin", "globalAlpha", "globalCompositeOperation", "filter"] as const;

function makeCanvas(W: number, H: number, dpr: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W * dpr));
  c.height = Math.max(1, Math.round(H * dpr));
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  // Each axis maps the whole size onto whole pixels, so a fill to the bottom or right edge covers the last pixel row.
  ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
  return [c, ctx];
}

export function newStreak(s: Scene, x?: number, y?: number): Streak {
  const dir = chance(rand, 0.5) ? 1 : -1;
  return { x: x ?? range(rand, s.W * 0.1, s.W * 0.9), y: y ?? range(rand, 0, s.horizon * 0.35), vx: dir * range(rand, 120, 170) * s.u, vy: range(rand, 40, 70) * s.u, age: 0, life: range(rand, 0.5, 0.8) };
}

function drawStreak(ctx: CanvasRenderingContext2D, k: Streak) {
  const a = 1 - k.age / k.life;
  const tail = 0.12;
  const g = ctx.createLinearGradient(k.x, k.y, k.x - k.vx * tail, k.y - k.vy * tail);
  g.addColorStop(0, css([255, 255, 240], a));
  g.addColorStop(1, css([255, 255, 240], 0));
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.1;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(k.x, k.y);
  ctx.lineTo(k.x - k.vx * tail, k.y - k.vy * tail);
  ctx.stroke();
}

export class Daydream implements Stage {
  scene: Scene;
  walkers: Walker[] = [];
  time = 0;

  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private W: number;
  private H: number;
  private aspect: number;
  private drifter: Drifter;
  private weather: WeatherFx;
  private life: Life;
  private fade: { img: HTMLCanvasElement; age: number } | null = null;
  private rehearsing = false;
  /** Whether the picture on screen leaves no pixel see-through: a shake can push the sky past one side. */
  private opaque = false;
  private treats: Treat[] = [];
  private sprouts: Sprout[] = [];
  private builds: Build[] = [];
  private rains: Rain[] = [];
  private bursts: Burst[] = [];
  private streaks: Streak[] = [];
  private wiggles: Wiggle[] = [];
  private splashes: Splash[] = [];
  private jumpers: Jumper[] = [];
  private surprise: { def: Surprise; run: Run; line: string } | null = null;
  private pending: Surprise | null = null;
  private recent: string[] = [];
  private active = false;
  private deferred: { scene: ReturnType<typeof describeScene>; fresh: boolean } | null = null;
  /** The rail is collapsed: the scene is its data only, with no layer, cloud or full-size output picture. */
  private stowed: boolean;
  private carried: Partial<Record<(typeof CARRIED)[number], unknown>> = {};
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private raf = 0;
  private last = 0;
  private clock: ReturnType<typeof setInterval>;
  private nextSurpriseAt: number;
  private nextSceneAt: number;
  private nextWeatherAt: number;
  private nextIdea = range(rand, 25, 45);
  private nextLeave = range(rand, 70, 140);
  private spawnAt = -1;
  private press: Press | null = null;
  private gustNow = 0;
  private moments: { text: string; until: number } | null = null;
  private hint: { text: string; until: number } = { text: HINTS[0], until: 16 };
  private said = { caption: "", label: "", cursor: "" };
  /** Where the view looks, -1 to 1 across; it eases toward `aim`. */
  private cam = 0;
  private aim = 0;
  private aimHold = 0;
  private shakeAmount = 0;
  private shadeNow: { alpha: number; color: RGB } = { alpha: 0, color: [10, 12, 30] };
  private shadeShown: { alpha: number; color: RGB } = { alpha: 0, color: [10, 12, 30] };
  private lastGround: { x: number; y: number; at: number } | null = null;
  private speakerId: number | null = null;
  private lastSpeaker: Walker | null = null;
  private lastVisitor: { lead: string; topic: string; nx: number; ny: number } | null = null;
  private discoveryState: { phase: "idle" | "in" | "hold" | "out"; age: number; progress: number; focusGlow: number; targetWalker: Walker | null } = { phase: "idle", age: 0, progress: 0, focusGlow: 0, targetWalker: null };
  private hoverDiscovery = false;
  private reducedMotion = typeof window !== "undefined" ? window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null : null;
  private audio = new DaydreamAudio();

  constructor(private canvas: HTMLCanvasElement, private hooks: Hooks, width: number, aspect = 0.62, initial?: SceneSpec, collapsed = false) {
    this.ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(120, Math.round(width));
    this.aspect = aspect;
    this.H = Math.round(this.W * aspect);
    this.stowed = collapsed;
    if (collapsed) this.shrinkCanvas();
    else this.sizeCanvas();
    this.scene = makeScene(initial ?? randomSpec(), this.W, this.aspect, this.dpr, !collapsed);
    this.drifter = new Drifter(this.scene);
    this.weather = new WeatherFx(this.scene);
    this.life = this.newLife();
    const count = int(rand, 3, 4);
    for (let i = 0; i < count; i++) {
      const w = makeWalker(this.scene, { avoid: this.walkers.map((x) => x.sp.id), x: this.W * (0.15 + (0.7 * (i + rand() * 0.6)) / count) });
      if (i === 0) w.state = "idle";
      this.walkers.push(w);
    }
    const now = Date.now();
    this.nextSurpriseAt = now + range(rand, SURPRISE_FIRST[0], SURPRISE_FIRST[1]) * 1000;
    this.nextSceneAt = now + range(rand, SCENE_EVERY[0], SCENE_EVERY[1]) * 1000;
    this.nextWeatherAt = now + range(rand, WEATHER_EVERY[0], WEATHER_EVERY[1]) * 1000;
    this.clock = setInterval(this.tick, 1000);
    this.audio.setScene(this.scene, false);
    if (collapsed) this.sketch();
    else this.draw();
    this.report();
    this.tellScene();
  }

  /** The scene's width in CSS pixels, for turning a pointer's place into the scene's. */
  get width() {
    return this.W;
  }

  get height() {
    return this.H;
  }

  /** The logical scene can be ahead of the last painted frame while paused. */
  get current() {
    return this.deferred?.scene ?? this.scene;
  }

  destroy() {
    // Passing the collapsed state on keeps a stowed scene from being painted just to be thrown away.
    this.setActive(false, this.stowed);
    clearInterval(this.clock);
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.surprise = this.press = null;
    // The output stays: an effect that runs again would otherwise blank a picture still on screen.
    this.dropFade();
    releaseScene(this.scene);
    this.audio.destroy();
  }

  /** Unlocks Web Audio on a user gesture (tap, key or button click). */
  unlockAudio() {
    this.audio.unlock();
  }

  setMusic(on: boolean) {
    this.audio.setMusic(on);
  }

  setSound(on: boolean, chime = false) {
    this.audio.setSound(on, chime);
  }

  // --- what the panel asks ------------------------------------------------------------

  /** `active` runs the scene. `collapsed` says nothing of it can be seen, so its pictures and audio can go. */
  setActive(active: boolean, collapsed = false) {
    active &&= !collapsed;
    if (active === this.active && collapsed === this.stowed) return;
    const changed = active !== this.active;
    const revealed = this.stowed && !collapsed;
    this.active = active;
    if (!active) this.dropFade();
    if (collapsed && !this.stowed) this.stow();
    if (revealed) this.unstow();
    // A revealed rail shows the logical scene at once, even paused, so a change made while collapsed is painted once.
    if (this.deferred && (active || revealed)) {
      const { scene, fresh } = this.deferred;
      this.deferred = null;
      this.paintScene(scene, fresh, false);
    } else if (revealed) this.repaint();
    this.audio.setActive(active, collapsed);
    if (!changed) return;
    if (active) {
      this.playPending();
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    } else if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  resize(width: number) {
    this.reshape(width, this.aspect);
  }

  /** A new layout's shape: the scene is painted again, taller or wider, with everyone kept. */
  setAspect(aspect: number) {
    this.reshape(this.W, aspect);
  }

  /** A new width and shape at once, such as on entering full screen: painted again only once. */
  reshape(width: number, aspect: number) {
    const W = Math.max(120, Math.round(width));
    if (W === this.W && Math.round(W * aspect) === this.H) {
      this.aspect = this.scene.aspect = aspect;
      return;
    }
    this.rebuild(W, aspect);
  }

  newScene(blend = true, fromUser = false) {
    if (fromUser) this.audio.unlock();
    this.switchTo(randomSpec(this.current), blend, true);
    this.nextSceneAt = Date.now() + range(rand, SCENE_EVERY[0], SCENE_EVERY[1]) * 1000;
    if (chance(rand, 0.35)) this.showHint();
  }

  /** The same place an hour on, as the sun or moon moves. */
  nextHour(step = 1) {
    this.audio.unlock();
    const s = this.current;
    const hour = HOURS[(HOURS.indexOf(s.hour) + step + HOURS.length) % HOURS.length];
    const fits = weathersFor(hour, s.climate);
    const weather = fits.includes(s.weather) ? s.weather : randomWeather(hour, s.climate);
    if (this.active) this.audio.celestial(this.scene.celestial.kind, hour, this.scene.celestial.x);
    this.switchTo({ kind: s.kind, hour, weather, seed: s.seed }, true, false);
  }

  /** The same place and hour under the next weather that suits it. */
  nextWeather() {
    this.audio.unlock();
    const s = this.current;
    const fits = weathersFor(s.hour, s.climate);
    const order = WEATHERS.filter((w) => fits.includes(w));
    const weather = order[(order.indexOf(s.weather) + 1) % order.length] ?? "fair";
    this.switchTo({ kind: s.kind, hour: s.hour, weather, seed: s.seed }, true, false);
    this.nextWeatherAt = Date.now() + range(rand, WEATHER_EVERY[0], WEATHER_EVERY[1]) * 1000;
  }

  surpriseNow() {
    this.audio.unlock();
    this.nextSurpriseAt = Date.now() + range(rand, SURPRISE_EVERY[0], SURPRISE_EVERY[1]) * 1000;
    const def = this.pickSurprise();
    if (this.active) this.startSurprise(def);
    else this.pending = def;
  }

  /** Someone in the scene shares an idea, from a key, a button or the panel's own timer. */
  speak(prefer?: Walker | null) {
    const calm = this.walkers.filter((w) => !w.guest && [...CALM, "chat", "goto", "dance"].includes(w.state));
    const w = prefer && this.walkers.includes(prefer) ? prefer : calm.length ? pick(rand, calm) : null;
    if (!w) return;
    if (w.state !== "held" && w.state !== "fall") {
      w.state = "idle";
      w.timer = 8;
    }
    w.speaking = 8;
    say(w, "idea", 4.5);
    this.spark(w);
    if (this.active) this.draw();
  }

  /** True when the user's system prefers reduced motion. */
  get prefersReducedMotion(): boolean {
    return !!this.reducedMotion?.matches;
  }

  /** Another idea from whoever shared the last one. */
  another() {
    if (this.lastVisitor) {
      this.visitorSpark(
        this.lastVisitor.lead,
        this.lastVisitor.topic,
        this.lastVisitor.nx * this.W,
        this.lastVisitor.ny * this.H,
      );
      return;
    }
    this.speak(this.lastSpeaker);
  }

  /** A key pressed while the scene has focus; true when it did something. */
  key(key: string): boolean {
    this.audio.unlock();
    switch (SCENE_KEYS.get(key)) {
      case "idea":
        this.speak();
        return true;
      case "new":
        this.newScene(true, true);
        return true;
      case "hour":
        this.nextHour(key === "T" ? -1 : 1);
        return true;
      case "weather":
        this.nextWeather();
        return true;
      case "surprise":
        this.surpriseNow();
        return true;
      case "discover":
        this.discover(true);
        return true;
      case "pan":
        this.aim = key === "ArrowLeft" ? -1 : 1;
        this.aimHold = 3;
        return true;
      default:
        return false;
    }
  }

  /** Trigger the current place's local discovery prop without interrupting active gestures, ideas or surprises. */
  discover(fromKeyboard = false): boolean {
    if (!this.active || this.deferred) return false;
    const d = this.scene.discovery;
    if (!d) return false;
    if (this.press?.dragging || this.press?.held || this.surprise) return false;
    const reduced = !!this.reducedMotion?.matches;
    const resident = d.resident
      ? this.walkers.find((w) => !w.guest && !w.leaving && w.sp.id === d.resident!.speciesId) ?? null
      : null;
    this.discoveryState = {
      phase: reduced ? "hold" : "in",
      age: 0,
      progress: reduced ? 1 : 0,
      focusGlow: fromKeyboard ? 1 : this.hoverDiscovery ? 1 : 0.75,
      targetWalker: resident,
    };
    const [px] = this.fromLayer(d.layer, d.x, d.y);
    this.audio.spot(d.sound, px);
    this.moment(resident && d.resident ? d.resident.afterLine : d.afterLine, 4);
    for (const w of this.walkers) {
      if (w.guest || w.leaving || !CALM.includes(w.state)) continue;
      if (Math.abs(w.x - px) < 85 * this.scene.u) w.dir = px >= w.x ? 1 : -1;
    }
    this.draw();
    return true;
  }

  /** A returning rail may still be collapsed. Adopt the stage's choice without echoing it. */
  restore(spec: SceneSpec) {
    this.moments = null;
    this.deferred = { scene: describeScene(spec), fresh: true };
    this.report();
  }

  /** For a preview: show exactly this scene, play this surprise, or let time run. */
  show(spec: SceneSpec) {
    this.deferred = null;
    this.dropFade();
    this.paintScene(spec, true, false);
    this.tellScene();
  }

  play(id: string) {
    const def = surpriseById(id);
    if (!def) return false;
    this.surprise = null;
    const run = def.start(this);
    this.surprise = { def, run, line: run.line ?? def.line };
    this.audio.surpriseStart(def.id);
    this.report();
    return true;
  }

  advance(seconds: number) {
    const steps = Math.round(seconds * 30);
    for (let i = 0; i < steps; i++) this.update(1 / 30);
    this.draw();
  }

  pointerDown(x: number, y: number) {
    this.audio.unlock();
    this.press = { walker: this.walkerAt(x, y), x, y, ms: performance.now(), dragging: false, held: false, trail: [[x, y, performance.now() / 1000]] };
    // Holding needs time to pass even while the loop sleeps.
    if (this.holdTimer) clearTimeout(this.holdTimer);
    if (!this.active) this.holdTimer = setTimeout(() => this.checkHold(), 560);
  }

  pointerMove(x: number, y: number) {
    const p = this.press;
    const s = this.scene;
    this.aim = Math.max(-1, Math.min(1, (x / s.W - 0.5) * 2));
    this.aimHold = 0;
    if (p) {
      p.trail.push([x, y, performance.now() / 1000]);
      if (p.trail.length > 6) p.trail.shift();
    }
    if (p?.walker) {
      const w = p.walker;
      if (!p.dragging && !p.held && Math.hypot(x - p.x, y - p.y) > 4) {
        p.dragging = true;
        w.state = "held";
        w.target = null;
        w.goal = null;
        w.vz = 0;
        w.vx = 0;
        if (w.id === this.speakerId) this.setSpeaker(null);
        say(w, "alert", 1.2);
        this.audio.pickup(w.sp.id, w.x);
      }
      if (p.dragging) {
        const k = scaleOf(w, s);
        const feet = y + w.sp.height * k * 0.92;
        w.x = Math.max(4, Math.min(s.W - 4, x));
        if (feet >= s.bandTop && feet <= s.bandBottom) {
          w.y = feet;
          w.laneY = feet;
        }
        w.z = Math.max(0, w.y - feet);
        this.setCursor("grabbing");
        return;
      }
    } else if (p && !p.held && y < s.groundTop - 6 && Math.hypot(x - p.x, y - p.y) > 10) {
      // Dragging across the sky blows the clouds along and leaves a sparkle trail.
      p.dragging = true;
      const [px] = p.trail.length > 1 ? p.trail[p.trail.length - 2] : [p.x, p.y];
      const dx = x - px;
      for (const c of s.clouds) {
        if (Math.abs(c.y + c.h / 2 - y) < c.h + 10 * s.u) c.x += dx * 0.5 * (0.5 + c.depth * 0.5);
      }
      this.gustNow = Math.max(-30 * s.u, Math.min(30 * s.u, this.gustNow + dx * 0.4));
      if (Math.abs(dx) > 2.5) this.audio.windGust(x, Math.min(1, Math.abs(this.gustNow) / (28 * s.u)));
      if (chance(rand, 0.7)) this.burst(x, y, 1, { kind: "sparkle", speed: 6 * s.u, life: 0.7, size: 1.6, layer: "sky" });
      this.setCursor("grabbing");
      return;
    }
    if (!p) {
      const w = this.walkerAt(x, y);
      this.hoverDiscovery = !w && !this.surprise && !this.hitsCelestial(x, y) && this.discoveryAtTop(x, y);
      this.setCursor(w ? "grab" : "pointer");
      // The calm ones glance at the pointer when it comes close.
      for (const other of this.walkers) {
        if ((other.state === "idle" || other.state === "sit") && Math.abs(other.x - x) < 60 * s.u && Math.abs(other.x - x) > 3) {
          other.dir = x > other.x ? 1 : -1;
        }
      }
    }
  }

  pointerUp(x: number, y: number) {
    const p = this.press;
    this.press = null;
    if (!p) return;
    if (p.held) {
      // A hold already did its thing.
    } else if (p.walker && p.dragging) this.release(p.walker, p);
    else if (p.walker) this.tap(p.walker);
    else if (p.dragging) {
      this.gust(this.gustNow);
      this.audio.windGust(x, Math.min(1, Math.abs(this.gustNow) / (26 * this.scene.u)));
    }
    else if (Math.hypot(x - p.x, y - p.y) < 6) this.touch(x, y);
    this.setCursor(p.walker ? "grab" : "pointer");
  }

  pointerLeave() {
    if (this.press?.dragging && this.press.walker) this.pointerUp(this.press.x, this.press.y);
    this.press = null;
    this.hoverDiscovery = false;
    this.aim = 0;
    this.setCursor("default");
  }

  // --- Stage, for surprises ---------------------------------------------------------------

  burst(x: number, y: number, count: number, o: BurstOptions = {}) {
    if (this.bursts.length > 400) return;
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU;
      const v = (o.speed ?? 20) * range(rand, 0.4, 1);
      this.bursts.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - (o.up ?? 0),
        age: 0,
        life: (o.life ?? 1) * range(rand, 0.7, 1.15),
        hue: o.hue ?? rand(),
        size: (o.size ?? 2.2) * range(rand, 0.6, 1.2) * this.scene.u,
        gravity: o.gravity ?? 0,
        kind: o.kind ?? "sparkle",
        layer: o.layer ?? "front",
        color: o.color ?? null,
        spin: rand() * TAU,
      });
    }
  }

  lookAt(x: number, kind: BubbleKind = "alert") {
    for (const w of this.walkers) {
      if (w.guest || !CALM.includes(w.state)) continue;
      w.state = "react";
      w.timer = range(rand, 2.4, 3.6);
      w.dir = x >= w.x ? 1 : -1;
      say(w, kind, 2, range(rand, 0, 0.5));
      if (chance(rand, 0.35)) w.vz = 45 * this.scene.u;
    }
  }

  join({ species, shiny, side = chance(rand, 0.5) ? 1 : -1, x, guest }: { species?: string; shiny?: boolean; side?: 1 | -1; x?: number; guest?: boolean }) {
    const s = this.scene;
    const w = makeWalker(s, { species, shiny, guest, dir: side > 0 ? -1 : 1, x: x ?? (side > 0 ? s.W + 14 * s.u : -14 * s.u), avoid: this.walkers.map((o) => o.sp.id) });
    w.timer = range(rand, 4, 7);
    this.walkers.push(w);
    return w;
  }

  spark(w: Walker | null, lead?: string, topic?: string) {
    const s = this.current;
    const text = nextIdea({ species: w?.sp.id, place: s.kind, hour: s.hour, weather: s.weather, topic });
    this.lastVisitor = null;
    if (w) {
      this.lastSpeaker = w;
      w.speaking = Math.max(w.speaking, 8);
      this.setSpeaker(w);
    }
    this.audio.ideaSpark(w?.sp.id ?? null, w?.x);
    this.hooks.spark({ lead: lead ?? w?.name ?? "A thought", text, walkerId: w?.id ?? null });
  }

  visitorSpark(lead: string, topic: string, x: number, y: number) {
    const s = this.current;
    const text = nextIdea({ place: s.kind, hour: s.hour, weather: s.weather, topic });
    const nx = x / Math.max(1, this.W);
    const ny = Math.max(0, y) / Math.max(1, this.H);
    this.lastSpeaker = null;
    this.lastVisitor = { lead, topic, nx, ny };
    this.speakerId = lead === "Crumb" ? -2 : -1;
    this.hooks.speaker({ x: nx, y: ny });
    this.audio.ideaSpark(lead === "Crumb" ? "crumb" : "fig", x);
    this.hooks.spark({ lead, text, walkerId: this.speakerId });
    if (this.active) this.draw();
  }

  storyLine(text: string) {
    if (this.surprise) this.surprise.line = text;
    this.moment(text, 3.5);
    this.report();
  }

  grow(x: number, y: number) {
    if (this.sprouts.length >= 48) this.sprouts.shift();
    this.sprouts.push({ x, y, grow: 0, hue: pick(rand, [0.95, 0.12, 0.58, 0.78, 0, 0.15]) });
  }

  gust(wind: number) {
    this.gustNow = wind;
  }

  treat(x: number, y?: number, kind?: TreatKind) {
    const s = this.scene;
    if (this.treats.length >= 4) this.treats.shift();
    const cold = s.climate === "cold" || s.wx.precip === "snow";
    const tr: Treat = {
      x: Math.max(6, Math.min(s.W - 6, x)),
      y: Math.max(s.bandTop, Math.min(s.bandBottom, y ?? range(rand, s.bandTop, s.bandBottom))),
      kind: kind ?? pick(rand, TREATS.filter((k) => !cold || !COLD_TREATS.includes(k))),
      left: 1,
      drop: 1,
      eater: null,
      gone: false,
    };
    this.treats.push(tr);
    this.audio.treat(tr.x);
    const free = this.walkers
      .filter((w) => !w.guest && !w.leaving && [...CALM, "chat", "sleep"].includes(w.state))
      .sort((a, b) => Math.abs(a.x - tr.x) - Math.abs(b.x - tr.x));
    free.slice(0, chance(rand, 0.4) ? 2 : 1).forEach((w, i) => {
      w.state = "seek";
      w.target = tr;
      w.goal = null;
      say(w, "alert", 1.1, i * 0.3);
    });
    return tr;
  }

  gather(x: number, seconds: number, spread = 18) {
    const s = this.scene;
    const who = this.walkers.filter((w) => !w.guest && !w.leaving && [...CALM, "chat", "sleep"].includes(w.state));
    who.forEach((w, i) => {
      const side = i % 2 ? 1 : -1;
      const gx = Math.max(8, Math.min(s.W - 8, x + side * (6 + Math.ceil(i / 2) * spread * 0.5) * s.u));
      w.goal = { x: gx, y: range(rand, s.bandTop, s.bandBottom), then: "idle", seconds, face: gx < x ? 1 : -1 };
      w.state = "goto";
    });
    return who;
  }

  dance(w: Walker, seconds: number) {
    w.state = "dance";
    w.timer = seconds;
    w.goal = null;
    say(w, "music", Math.min(seconds, 2.4));
    this.audio.dance(w.sp.id, w.x);
  }

  moment(text: string, seconds = 5) {
    this.moments = { text, until: this.time + seconds };
    this.report();
  }

  shade(alpha: number, color: RGB = [10, 12, 30]) {
    if (alpha > this.shadeNow.alpha) this.shadeNow = { alpha, color };
  }

  shower(seconds: number) {
    this.weather.shower(seconds);
  }

  shake(amount: number) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  sfx(cue: string, x?: number) {
    this.audio.surpriseCue(cue, x);
  }

  // --- the loop -------------------------------------------------------------------------

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    if (now - this.last < FRAME - 3) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
    this.draw();
  };

  private tick = () => {
    const now = Date.now();
    if (now >= this.nextSurpriseAt) {
      this.nextSurpriseAt = now + range(rand, SURPRISE_EVERY[0], SURPRISE_EVERY[1]) * 1000;
      if (!this.surprise) {
        const def = this.pickSurprise();
        if (this.active) this.startSurprise(def);
        else if (!this.pending) {
          this.pending = def;
          this.hooks.summary(def.line);
        }
      }
    }
    if (now >= this.nextSceneAt) {
      if (this.surprise) this.nextSceneAt = now + 30_000;
      else this.newScene(this.active);
    } else if (now >= this.nextWeatherAt) {
      this.nextWeatherAt = now + range(rand, WEATHER_EVERY[0], WEATHER_EVERY[1]) * 1000;
      if (!this.surprise && chance(rand, 0.45)) {
        const s = this.current;
        const weather = randomWeather(s.hour, s.climate, s.weather);
        this.switchTo({ kind: s.kind, hour: s.hour, weather, seed: s.seed }, this.active, false);
      }
    }
    if (this.active) this.report();
  };

  private update(dt: number) {
    const s = this.scene;
    this.time += dt;
    const t = this.time;
    this.gustNow *= 1 - Math.min(1, dt * 0.6);
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.5);
    if (this.aimHold > 0) {
      this.aimHold -= dt;
      if (this.aimHold <= 0) this.aim = 0;
    }
    this.cam += (this.aim - this.cam) * Math.min(1, dt * 2.2);
    for (const c of s.clouds) {
      c.x += (c.speed + this.gustNow * 0.15) * dt;
      if (c.x > s.W + 12) c.x = -c.w - 12;
      if (c.x < -c.w - 14) c.x = s.W + 10;
    }
    this.drifter.update(dt, t, this.gustNow);
    this.weather.update(dt, t, this.gustNow);
    this.audio.updateAtmosphere(
      s,
      this.weather.raining && s.wx.precip === "none",
      this.rains.some((r) => r.left > 0),
      this.gustNow,
    );
    if (this.weather.thunder > 0) {
      this.weather.thunder = 0;
      this.shake(1);
      this.audio.lightning(s.W / 2);
      this.life.startle(s.W / 2);
      for (const w of this.walkers) {
        if (w.guest || !CALM.includes(w.state)) continue;
        say(w, chance(rand, 0.5) ? "zap" : "sweat", 1.6, range(rand, 0, 0.3));
        if (chance(rand, 0.5)) w.vz = 50 * s.u;
      }
    }
    this.life.update(dt, t, this.gustNow);
    if (this.fade) {
      this.fade.age += dt;
      if (this.fade.age > 1.4) this.dropFade();
    }
    if (this.press && !this.press.held && !this.press.dragging) this.checkHold();

    const raining = this.weather.raining;
    for (const w of [...this.walkers]) {
      const wantUmbrella = raining && !w.sp.rainproof && !w.guest && w.state !== "held" && w.state !== "fall" ? 1 : 0;
      w.umbrella += (wantUmbrella - w.umbrella) * Math.min(1, dt * 2.5);
      this.think(w, dt);
    }
    this.meetings();

    for (const tr of this.treats) {
      if (tr.drop > 0) tr.drop = Math.max(0, tr.drop - dt * 3);
    }
    this.treats = this.treats.filter((tr) => !tr.gone);
    for (const sp of this.sprouts) sp.grow = Math.min(1, sp.grow + dt * 0.8);
    for (const b of this.builds) b.grow = Math.min(1, b.grow + dt * 0.7);
    for (const wg of this.wiggles) wg.age += dt;
    this.wiggles = this.wiggles.filter((wg) => wg.age < 0.7);
    this.updateDiscovery(dt);
    for (const sp of this.splashes) sp.age += dt;
    this.splashes = this.splashes.filter((sp) => sp.age < 1.2);
    for (const j of this.jumpers) {
      j.age += dt;
      if (j.age >= j.life && j.age - dt < j.life) this.splash(j.x + j.dir * j.len, j.y, j.layer, 0.7);
    }
    this.jumpers = this.jumpers.filter((j) => j.age < j.life);
    this.updateRain(dt);
    this.updateBursts(dt);
    for (const k of this.streaks) {
      k.age += dt;
      k.x += k.vx * dt;
      k.y += k.vy * dt;
    }
    this.streaks = this.streaks.filter((k) => k.age < k.life);

    if (this.surprise && !this.surprise.run.update(dt, t)) {
      this.recent = [this.surprise.def.id, ...this.recent].slice(0, 8);
      this.surprise = null;
      if (this.speakerId !== null && this.speakerId < 0) this.setSpeaker(null);
      this.playPending();
      this.report();
    }

    this.nextIdea -= dt;
    if (this.nextIdea <= 0) {
      this.nextIdea = range(rand, 60, 120);
      if (!this.surprise) this.speak();
    }
    this.nextLeave -= dt;
    if (this.nextLeave <= 0) {
      this.nextLeave = range(rand, 70, 150);
      const calm = this.walkers.filter((w) => !w.guest && ["walk", "idle", "look"].includes(w.state) && w.speaking <= 0);
      if (this.walkers.length >= 3 && calm.length) {
        const w = pick(rand, calm);
        w.leaving = true;
        w.state = "walk";
        w.dir = w.x < s.W / 2 ? -1 : 1;
      }
    }
    const crowd = this.walkers.filter((w) => !w.guest).length;
    if (this.spawnAt >= 0 && t >= this.spawnAt) {
      this.spawnAt = -1;
      if (crowd < 5) this.join({});
    }
    if (crowd < 3 && this.spawnAt < 0) this.spawnAt = t + range(rand, 2, 6);
  }

  private think(w: Walker, dt: number) {
    const s = this.scene;
    const u = s.u;
    w.blinkIn -= dt;
    if (w.blinkIn <= 0) {
      w.blink = 0.13;
      w.blinkIn = range(rand, 2, 5.5);
    }
    w.blink -= dt;
    w.happy -= dt;
    w.chatCool -= dt;
    if (w.state !== "chat" && w.chatTilt) w.chatTilt *= Math.max(0, 1 - dt * 8);
    if (w.speaking > 0) {
      w.speaking -= dt;
      if (w.speaking <= 0 && w.id === this.speakerId) this.setSpeaker(null);
    }
    w.hurry = Math.max(0, w.hurry - dt);
    if (w.flash > 0) w.flash -= dt;
    if (w.evolveAt && this.time >= w.evolveAt) {
      w.evolveAt = 0;
      w.shiny = true;
      w.size = 1.16;
      w.raw = w.sp.shiny(rand);
      w.look = lookOf(w.raw, s.tint);
      w.happy = 2;
      say(w, "sparkle", 2.6);
      this.audio.evolveComplete(w.x);
      this.burst(w.x, w.y - w.sp.height * scaleOf(w, s) * 0.5, 26, { kind: "sparkle", speed: 34 * u, life: 1.2 });
      this.moment(`${w.name} evolved and is shiny now`, 6);
    }
    if (w.shiny && rand() < dt * 2.2) {
      const k = scaleOf(w, s);
      this.burst(w.x + range(rand, -9, 9) * k, w.y - w.z - range(rand, 2, w.sp.height) * k, 1, { kind: "sparkle", speed: 3 * u, life: 0.8, size: 1.6 });
    }
    if (w.bubble) {
      w.bubble.age += dt;
      if (w.bubble.age > w.bubble.life) w.bubble = null;
    }
    if (w.state !== "held" && w.state !== "beamed" && (w.z > 0 || w.vz !== 0)) {
      w.vz -= 320 * u * dt;
      w.z += w.vz * dt;
      if (w.vx) {
        w.x += w.vx * dt;
        w.spin += (w.vx > 0 ? 1 : -1) * dt * 9;
        if (w.x < 6 || w.x > s.W - 6) {
          w.vx = -w.vx * 0.6;
          w.x = Math.max(6, Math.min(s.W - 6, w.x));
          this.audio.wallBounce(w.x);
        }
      }
      if (w.z <= 0) {
        const hard = w.vz < -90 * u;
        w.z = 0;
        w.vz = 0;
        const flung = Math.abs(w.vx) > 0;
        w.vx = 0;
        w.spin = 0;
        if (w.state === "fall") {
          w.state = "idle";
          w.timer = 1.6;
          this.audio.land(w.x, hard, flung);
          say(w, flung ? "swirl" : hard ? "question" : "heart", 1.8);
          if (hard || flung) this.burst(w.x, w.y - 2, 6, { kind: "dot", speed: 16 * u, life: 0.5, hue: 0.1, size: 1.2, layer: "front" });
        }
      }
    }
    const speed = w.speed * u * (w.hurry > 0 ? 2.4 : 1);
    const stride = (w.sp.gait === "hop" || w.sp.gait === "bounce" ? 18 : 11) * u;
    const step = (px: number) => (w.phase += (px / stride) * TAU);
    switch (w.state) {
      case "walk": {
        w.x += w.dir * speed * dt;
        step(speed * dt);
        w.y += (w.laneY - w.y) * Math.min(1, dt * 0.8);
        const margin = 10 * u;
        if (w.leaving) {
          if (w.x < -26 * u || w.x > s.W + 26 * u) {
            this.walkers = this.walkers.filter((x) => x !== w);
            if (w.id === this.speakerId) this.setSpeaker(null);
            this.spawnAt = this.time + range(rand, 3, 9);
          }
        } else if ((w.x < margin && w.dir < 0) || (w.x > s.W - margin && w.dir > 0)) {
          w.dir = w.dir > 0 ? -1 : 1;
        }
        w.timer -= dt;
        if (w.timer <= 0 && !w.leaving && w.hurry <= 0) this.choose(w);
        break;
      }
      case "goto": {
        const g = w.goal;
        if (!g) {
          this.walkOn(w);
          break;
        }
        const dx = g.x - w.x;
        w.dir = dx >= 0 ? 1 : -1;
        w.y += (g.y - w.y) * Math.min(1, dt * 1.5);
        if (Math.abs(dx) < 2.5 * u) {
          w.goal = null;
          w.state = g.then;
          w.timer = g.seconds;
          if (g.face) w.dir = g.face;
          w.laneY = w.y;
          if (g.bubble) say(w, g.bubble, 2);
        } else {
          const v = speed * 1.3 * dt;
          w.x += w.dir * Math.min(v, Math.abs(dx));
          step(v);
        }
        break;
      }
      case "idle":
      case "react":
      case "chat":
        w.timer -= dt;
        if (w.timer <= 0) this.walkOn(w);
        break;
      case "look":
        w.timer -= dt;
        w.phase += dt;
        if (w.phase > 0.9) {
          w.phase = 0;
          w.dir = w.dir > 0 ? -1 : 1;
        }
        if (w.timer <= 0) this.walkOn(w);
        break;
      case "sit":
        w.timer -= dt;
        if (!w.bubble && rand() < dt * 0.1) say(w, pick(rand, ["sleep", "note", "dots"] as const), 2.6);
        if (w.timer <= 0) this.walkOn(w);
        break;
      case "sleep":
        w.timer -= dt;
        if (!w.bubble && rand() < dt * 0.5) say(w, "sleep", 2.6);
        if (w.timer <= 0) {
          say(w, "heart", 1.6);
          this.walkOn(w);
        }
        break;
      case "dance":
        w.timer -= dt;
        if (!w.bubble && rand() < dt * 0.4) say(w, "music", 1.6);
        if (w.timer <= 0) this.walkOn(w);
        break;
      case "seek": {
        const tr = w.target;
        if (!tr || tr.gone) {
          w.target = null;
          w.state = "idle";
          w.timer = 1.4;
          say(w, "question", 1.6);
          break;
        }
        const dx = tr.x - w.x;
        w.dir = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) < 6 * u) {
          if (tr.eater && tr.eater !== w) {
            w.target = null;
            w.state = "idle";
            w.timer = 1.6;
            say(w, "question", 1.6);
          } else {
            tr.eater = w;
            w.state = "eat";
            w.timer = 2.6;
            say(w, "dots", 2.6);
          }
        } else {
          const v = speed * 1.5 * dt;
          w.x += w.dir * Math.min(v, Math.abs(dx));
          step(v);
          w.laneY = tr.y;
          w.y += (tr.y - w.y) * Math.min(1, dt * 2);
        }
        break;
      }
      case "eat": {
        const tr = w.target;
        w.timer -= dt;
        if (tr) tr.left = Math.max(0, w.timer / 2.6);
        if (w.timer <= 0) {
          if (tr) tr.gone = true;
          w.target = null;
          w.happy = 1.4;
          w.vz = 55 * u;
          w.state = "idle";
          w.timer = 1.6;
          say(w, chance(rand, 0.5) ? "heart" : "yum", 2);
          this.audio.eatFinish(w.sp.id, w.x);
          this.burst(w.x, w.y - 12 * u, 5, { kind: "sparkle", speed: 14 * u, life: 0.7, hue: 0.95 });
        }
        break;
      }
      case "held":
        w.phase += dt * 12;
        break;
      case "fall":
      case "beamed":
        break;
    }
  }

  private choose(w: Walker) {
    const s = this.scene;
    const r = rand();
    const wet = this.weather.raining;
    if (r < 0.36) {
      w.state = "idle";
      w.timer = range(rand, 1, 3.5);
    } else if (r < 0.5) {
      w.state = "look";
      w.timer = range(rand, 1.6, 2.8);
      w.phase = 0;
    } else if (r < 0.6 && !wet) {
      w.state = "sit";
      w.timer = range(rand, 5, 11);
    } else if (r < 0.63 && s.light.dark && !wet) {
      w.state = "sleep";
      w.timer = range(rand, 6, 12);
    } else if (r < 0.66) {
      const spot = this.spotFor(w);
      if (spot) return;
      w.dir = chance(rand, 0.5) ? 1 : -1;
      w.timer = range(rand, 3, 8);
    } else {
      w.dir = chance(rand, 0.5) ? 1 : -1;
      w.timer = range(rand, 3, 8);
      w.laneY = range(rand, s.bandTop, s.bandBottom);
    }
  }

  /** Now and then a walker goes to look at something the place has: a tree, the water, a bench. */
  private spotFor(w: Walker) {
    const s = this.scene;
    const near = s.spots.filter((sp) => (sp.layer ?? "near") === "near" && ["tree", "bench", "flowers", "fountain", "lamp", "sign", "rock"].includes(sp.kind));
    if (!near.length) return false;
    const sp = pick(rand, near);
    const then = sp.kind === "bench" ? "sit" : "look";
    w.goal = { x: Math.max(8, Math.min(s.W - 8, sp.x + range(rand, -6, 6) * s.u)), y: range(rand, s.bandTop, s.bandTop + (s.bandBottom - s.bandTop) * 0.4), then, seconds: range(rand, 3, 7), bubble: sp.kind === "flowers" ? "flower" : sp.kind === "tree" ? "note" : undefined };
    w.state = "goto";
    return true;
  }

  private walkOn(w: Walker) {
    w.state = "walk";
    w.timer = range(rand, 3, 8);
    if (chance(rand, 0.5)) w.dir = w.dir > 0 ? -1 : 1;
    w.laneY = range(rand, this.scene.bandTop, this.scene.bandBottom);
  }

  private meetings() {
    const u = this.scene.u;
    const crowd = this.walkers.filter((w) => w.state === "walk" && !w.leaving && w.chatCool <= 0 && !w.guest);
    for (let i = 0; i < crowd.length; i++) {
      for (let j = i + 1; j < crowd.length; j++) {
        const a = crowd[i];
        const b = crowd[j];
        if (a.state !== "walk" || b.state !== "walk") continue;
        const dx = b.x - a.x;
        if (Math.abs(dx) > 15 * u || Math.abs(a.y - b.y) > 8 * u) continue;
        const facing = a.dir === Math.sign(dx) && b.dir === -Math.sign(dx);
        if (!facing) continue;
        if (chance(rand, 0.7)) {
          for (const w of [a, b]) {
            w.state = "chat";
            w.timer = 3;
            w.chatCool = 16;
          }
          // One tilts gently toward the other, who answers with a soft blink.
          a.chatTilt = 0.13 * a.dir;
          b.chatTilt = -0.08 * b.dir;
          b.blinkIn = 0.35;
          say(a, pick(rand, ["heart", "note", "dots", "sparkle", "music", "book"] as const), 1.6);
          say(b, pick(rand, ["heart", "note", "question", "sparkle", "flower", "star"] as const), 1.6, 0.8);
          this.audio.chat(a.sp.id, b.sp.id, (a.x + b.x) / 2);
          if (chance(rand, 0.4)) b.vz = 40 * u;
          // Sometimes the two of them come up with something together.
          if (chance(rand, 0.25) && !this.surprise) {
            const text = nextIdea({ duo: true });
            this.lastSpeaker = a;
            this.lastVisitor = null;
            a.speaking = 6;
            this.setSpeaker(a);
            this.audio.ideaSpark(a.sp.id, a.x);
            this.hooks.spark({ lead: `${a.name} and ${b.name}`, text, walkerId: a.id });
          }
        } else {
          a.chatCool = 6;
          b.chatCool = 6;
        }
      }
    }
  }

  private updateRain(dt: number) {
    const s = this.scene;
    for (const rain of this.rains) {
      rain.left -= dt;
      const c = rain.cloud;
      const [cx] = this.fromLayer("sky", c.x, c.y);
      if (rain.left > 0) {
        for (let i = 0; i < 2; i++) {
          rain.drops.push({ x: cx + range(rand, 4, c.w - 4), y: c.y + c.h * 0.75, floor: range(rand, s.groundTop + 2, s.H - 1) });
        }
      }
      for (const d of rain.drops) d.y += 150 * s.u * dt;
      for (const d of rain.drops) {
        if (d.y >= d.floor) {
          this.burst(d.x, d.floor, 2, { kind: "dot", speed: 10 * s.u, life: 0.3, hue: 0.58, size: 0.8, gravity: 60 * s.u, up: 8 * s.u, layer: "ground" });
          if (chance(rand, 0.05)) this.grow(d.x, d.floor);
        }
      }
      rain.drops = rain.drops.filter((d) => d.y < d.floor);
      for (const w of this.walkers) {
        if (w.guest || w.state === "held" || w.state === "beamed" || w.sp.rainproof || w.umbrella > 0.5) continue;
        if (w.x > cx - 4 && w.x < cx + c.w + 4 && rain.left > 0 && w.hurry <= 0) {
          w.hurry = 1.6;
          w.state = "walk";
          w.timer = 2;
          w.dir = w.x < cx + c.w / 2 ? -1 : 1;
          w.target = null;
          w.goal = null;
          say(w, "rain", 1.2);
        }
      }
    }
    this.rains = this.rains.filter((r) => r.left > 0 || r.drops.length > 0);
  }

  private updateBursts(dt: number) {
    for (const b of this.bursts) {
      b.age += dt;
      const drag = b.kind === "petal" || b.kind === "confetti" ? 1.2 : 2;
      b.vx *= 1 - dt * drag;
      b.vy = b.vy * (1 - dt * drag) + b.gravity * dt;
      if (b.kind === "petal" || b.kind === "confetti") b.vx += Math.sin(b.age * 5 + b.spin) * 10 * this.scene.u * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.spin += dt * 4;
    }
    this.bursts = this.bursts.filter((b) => b.age < b.life);
  }

  // --- holds, releases and taps ----------------------------------------------------------

  /** A press that stays still for a little over half a second becomes a hold. */
  private checkHold() {
    const p = this.press;
    if (!p || p.held || p.dragging) return;
    if (performance.now() - p.ms < 550) {
      if (!this.active) this.holdTimer = setTimeout(() => this.checkHold(), 120);
      return;
    }
    p.held = true;
    this.hold(p);
  }

  private hold(p: Press) {
    const s = this.scene;
    const u = s.u;
    if (p.walker) {
      // Held still, they settle down for a nap.
      const w = p.walker;
      w.state = "sleep";
      w.timer = range(rand, 6, 10);
      w.goal = null;
      w.target = null;
      w.happy = 0;
      say(w, "sleep", 2.4);
      this.audio.nap(w.sp.id, w.x);
      this.burst(w.x, w.y - w.sp.height * scaleOf(w, s), 4, { kind: "sparkle", speed: 8 * u, life: 0.8, hue: 0.62 });
      this.moment(`${w.name} is having a nap`, 4);
      return;
    }
    if (p.y >= s.groundTop - 4) {
      if (s.climate === "cold" || s.wx.precip === "snow") {
        if (this.builds.length >= 3) this.builds.shift();
        this.builds.push({ x: p.x, y: Math.max(s.bandTop, Math.min(s.bandBottom, p.y)), grow: 0 });
        this.audio.snowman(p.x, false);
        this.burst(p.x, p.y - 4 * u, 12, { kind: "dot", speed: 18 * u, life: 0.7, color: [255, 255, 255], size: 1.2, gravity: 40 * u, layer: "ground" });
        this.lookAt(p.x, "heart");
        this.moment("Someone built a snowman", 4);
      } else {
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * TAU;
          this.grow(p.x + Math.cos(a) * 9 * u, Math.max(s.groundTop + 2, Math.min(s.H - 1, p.y + Math.sin(a) * 3.5 * u)));
        }
        this.audio.flowerBloom(p.x, true);
        this.burst(p.x, p.y - 3 * u, 10, { kind: "petal", speed: 16 * u, life: 1.2, hue: 0.92, gravity: 10 * u, layer: "ground" });
        this.lookAt(p.x, "flower");
      }
      return;
    }
    if (s.light.stars > 0.3) {
      this.wish(p.x, p.y);
      return;
    }
    this.makeCloud(p.x, p.y);
  }

  /** Let go of a dragged walker: tossed if it was moving fast, a hug if it landed on a friend. */
  private release(w: Walker, p: Press) {
    const s = this.scene;
    const u = s.u;
    const first = p.trail[0];
    const lastP = p.trail[p.trail.length - 1];
    const span = Math.max(0.03, lastP[2] - first[2]);
    const vx = (lastP[0] - first[0]) / span;
    const vy = (lastP[1] - first[1]) / span;
    const fast = Math.hypot(vx, vy) > 120 * u;
    if (fast) {
      w.state = "fall";
      w.vx = Math.max(-160 * u, Math.min(160 * u, vx * 0.6));
      w.vz = Math.max(30 * u, Math.min(180 * u, -vy * 0.6));
      w.z = Math.max(w.z, 1);
      say(w, "swirl", 1.4);
      this.audio.toss(w.x, Math.min(1, Math.hypot(vx, vy) / (260 * u)));
      return;
    }
    const friend = this.walkers.find((o) => o !== w && !o.guest && Math.abs(o.x - w.x) < 12 * u && Math.abs(o.y - w.y) < 10 * u && [...CALM, "chat", "sleep"].includes(o.state));
    if (friend && w.z < 6 * u) {
      w.z = 0;
      for (const o of [w, friend]) {
        o.state = "chat";
        o.timer = 2.6;
        o.happy = 1.6;
        o.chatCool = 10;
      }
      w.dir = friend.x > w.x ? 1 : -1;
      friend.dir = w.x > friend.x ? 1 : -1;
      say(w, "heart", 1.8);
      say(friend, "heart", 1.8, 0.3);
      this.audio.hug((w.x + friend.x) / 2);
      this.burst((w.x + friend.x) / 2, w.y - 16 * u, 6, { kind: "sparkle", speed: 12 * u, life: 0.8, hue: 0.95 });
      this.moment(`${w.name} and ${friend.name} hug`, 3);
      return;
    }
    w.state = w.z > 1 ? "fall" : "idle";
    w.timer = 1;
  }

  private tap(w: Walker) {
    const s = this.scene;
    const now = this.time;
    w.taps = now - w.tapAt < 1.6 ? w.taps + 1 : 1;
    w.tapAt = now;
    if (w.state === "sleep") {
      w.state = "idle";
      w.timer = 2;
      say(w, "question", 1.6);
      this.audio.species(w.sp.id, "wake", w.x);
      return;
    }
    if (["sit", "walk", "look", "goto", "dance"].includes(w.state)) {
      w.state = "idle";
      w.timer = 2.4;
      w.goal = null;
    }
    if (w.z < 1) w.vz = 70 * s.u;
    w.happy = 0.9;
    if (w.taps >= 5 && !w.evolveAt && !(w.shiny && w.size > 1)) {
      w.taps = 0;
      w.flash = 1.6;
      w.evolveAt = now + 0.9;
      say(w, "sparkle", 1.6);
      this.audio.evolveStart(w.x);
      this.moment(`${w.name} is evolving`, 3);
      return;
    }
    if (w.taps === 4) {
      // Four quick taps and they dance.
      this.dance(w, 4);
      return;
    }
    say(w, w.taps >= 3 ? "sparkle" : w.taps === 2 ? "star" : "heart", 1.6);
    this.burst(w.x, w.y - w.sp.height * scaleOf(w, s) * 0.6, 4, { kind: "sparkle", speed: 16 * s.u, life: 0.6, hue: 0.95 });
    if (w.taps === 1) {
      w.state = "idle";
      w.timer = 8;
      w.speaking = 8;
      this.spark(w);
    } else {
      this.audio.species(w.sp.id, "tap", w.x, w.taps);
    }
  }

  private touch(x: number, y: number) {
    const s = this.scene;
    const u = s.u;
    if (this.surprise?.run.tap?.(x, y)) return;
    const [cx, cy] = this.toLayer("sky", x, y);
    if (this.hitsCelestial(x, y)) {
      this.nextHour();
      return;
    }
    if (this.life.tap(x, y)) return;
    for (const L of HIT_ORDER) {
      const spot = this.spotOnLayer(L, x, y);
      if (spot && spot.kind !== "water") {
        this.useSpot(spot, x, y);
        return;
      }
      if (s.discovery && s.discovery.layer === L && this.hitDiscovery(x, y) && this.discover(false)) return;
      if (spot) {
        this.useSpot(spot, x, y);
        return;
      }
    }
    // Tapping a built snowman chimes and puffs snow sparkles.
    const snowman = [...this.builds].reverse().find((b) => Math.abs(x - b.x) < 7 * u && y >= b.y - 15 * u && y <= b.y + 3 * u);
    if (snowman) {
      this.audio.snowman(snowman.x, true);
      this.burst(snowman.x, snowman.y - 8 * u, 10, { kind: "sparkle", speed: 16 * u, life: 0.85, hue: 0.56, layer: "front" });
      this.lookAt(snowman.x, "heart");
      return;
    }
    // Tapping a planted flower plucks a musical pentatonic note across the garden.
    const sprout = [...this.sprouts].reverse().find((sp) => sp.grow > 0.45 && Math.hypot(x - sp.x, y - (sp.y - 3 * u)) < 6 * u);
    if (sprout) {
      this.audio.flowerPluck(sprout.x);
      this.burst(sprout.x, sprout.y - 4 * u, 5, { kind: "petal", speed: 12 * u, life: 0.9, hue: sprout.hue, gravity: 8 * u, layer: "ground" });
      return;
    }
    if (s.water) {
      const L = s.water.layer ?? "near";
      const [wx, wy] = this.toLayer(L, x, y);
      if (wx >= s.water.left && wx <= s.water.right && wy >= s.water.top && wy <= s.water.bottom) {
        this.splash(wx, wy, L, 1);
        if (chance(rand, 0.45)) this.jump(wx, wy, L);
        return;
      }
    }
    if (y < s.groundTop - 6) {
      if (s.wx.precip === "storm") {
        this.weather.strike(x);
        if (!this.active) this.audio.lightning(x);
        return;
      }
      if (this.weather.hitAurora(x, y)) {
        this.weather.ripple();
        this.audio.aurora(x);
        this.burst(x, y, 10, { kind: "sparkle", speed: 18 * u, life: 1, hue: 0.42, layer: "sky" });
        this.moment("The aurora ripples", 3);
        return;
      }
      if (s.light.stars > 0.3 && s.twinkles.some((tw) => Math.hypot(tw.x - cx, tw.y - cy) < 7)) {
        this.wish(x, y);
        return;
      }
      const cloud = [...s.clouds].reverse().find((cl) => cx >= cl.x && cx <= cl.x + cl.w && cy >= cl.y && cy <= cl.y + cl.h * 0.9);
      if (cloud) {
        this.audio.cloudRainTap(x);
        const raining = this.rains.find((r) => r.cloud === cloud);
        if (raining) raining.left = 4.5;
        else this.rains.push({ cloud, left: 4.5, drops: [] });
        return;
      }
    }
    if (y >= s.groundTop - 4) {
      const last = this.lastGround;
      this.lastGround = { x, y, at: this.time };
      if (last && this.time - last.at < 0.45 && Math.hypot(last.x - x, last.y - y) < 14) {
        // A double tap plants a little patch of flowers.
        for (let k = 0; k < 4; k++) this.grow(x + range(rand, -6, 6) * u, Math.max(s.groundTop + 2, Math.min(s.H - 1, y + range(rand, -2, 2) * u)));
        this.audio.flowerBloom(x, false);
        this.burst(x, y - 2 * u, 6, { kind: "petal", speed: 12 * u, life: 1, hue: 0.9, gravity: 8 * u, layer: "ground" });
        return;
      }
      this.treat(x, y);
      return;
    }
    this.audio.skySparkle(x, y);
    this.burst(x, y, 16, { kind: "sparkle", speed: 30 * u, life: 0.9, layer: "sky" });
    if (s.light.stars > 0.3) {
      this.streaks.push(newStreak(s, x, y));
      this.audio.shootingStar(x);
    }
    this.gust((x < s.W / 2 ? 1 : -1) * 14 * u);
  }

  /** A wish on a star: a shooting star, and someone shares a hopeful idea. */
  private wish(x: number, y: number) {
    const s = this.scene;
    this.audio.wish(x);
    this.streaks.push(newStreak(s, x, y));
    this.burst(x, y, 12, { kind: "sparkle", speed: 22 * s.u, life: 1, hue: 0.14, layer: "sky" });
    this.lookAt(x, "star");
    this.moment("A wish on a star", 4);
    const w = this.walkers.filter((o) => !o.guest)[0];
    if (w) this.spark(w, undefined, "stars");
  }

  /** Holding the sky in daylight gathers a small new cloud there. */
  private makeCloud(x: number, y: number) {
    const s = this.scene;
    const u = s.u;
    this.audio.makeCloud(x);
    const [lx, ly] = this.toLayer("sky", x, y);
    const w = range(rand, 30, 46) * u;
    const h = w * 0.42;
    const baseY = h * 0.86 + 2;
    const puffs: Puff[] = [];
    const n = 4;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      const rise = Math.sin(t * Math.PI);
      const pr = h * (0.24 + 0.26 * rise);
      puffs.push({ x: 2 + w * (0.14 + 0.72 * t), y: baseY - pr * 0.5 - rise * h * 0.12, r: pr });
    }
    const { cloudLit, cloudShade } = s.light;
    const picture = cloudPicture(w + 4, h + 4, this.dpr, (ctx) => paintPuffs(ctx, puffs, baseY, cloudLit, cloudShade, 2, baseY), !this.stowed);
    if (s.clouds.length > 16) releasePicture(s.clouds.shift()!.img);
    s.clouds.push({ ...picture, x: lx - w / 2, y: ly - h / 2, w: w + 4, h: h + 4, speed: range(rand, 1.2, 2.6) * u * Math.sign(s.wind || 1), depth: 0.6 });
    this.burst(x, y, 8, { kind: "sparkle", speed: 14 * u, life: 0.8, layer: "sky", hue: 0.58 });
    this.moment("A new cloud", 3);
  }

  private splash(x: number, y: number, layer: LayerName, size: number) {
    if (this.splashes.length > 20) this.splashes.shift();
    this.splashes.push({ x, y, age: 0, layer, size });
    const [sx, sy] = this.fromLayer(layer, x, y);
    this.audio.waterSplash(sx, size);
    this.burst(sx, sy, 5, { kind: "dot", speed: 14 * this.scene.u * size, life: 0.5, color: [220, 240, 255], size: 0.8, gravity: 60 * this.scene.u, up: 14 * this.scene.u, layer: layer === "near" ? "ground" : "far" });
  }

  private jump(x: number, y: number, layer: LayerName) {
    const s = this.scene;
    const [sx] = this.fromLayer(layer, x, y);
    this.audio.fishJump(sx);
    const colors = [0xff8a3a, 0xffd23a, 0x8ad8ff, 0xff6a9a, 0xffffff];
    this.jumpers.push({ x, y, dir: chance(rand, 0.5) ? 1 : -1, age: 0, life: 0.9, len: range(rand, 10, 18) * s.u * (layer === "far" ? 0.6 : 1), color: s.tint(rgb(pick(rand, colors)), 0.3), layer });
    if (chance(rand, 0.5)) this.moment("A fish jumped", 3);
  }

  private hitsCelestial(x: number, y: number): boolean {
    const [cx, cy] = this.toLayer("sky", x, y);
    const c = this.scene.celestial;
    return Math.hypot(cx - c.x, cy - c.y) < c.r + 7;
  }

  private discoveryAtTop(x: number, y: number): boolean {
    const d = this.scene.discovery;
    if (!d || !this.hitDiscovery(x, y)) return false;
    for (const L of HIT_ORDER) {
      const spot = this.spotOnLayer(L, x, y);
      if (spot && spot.kind !== "water") return false;
      if (L === d.layer) return true;
      if (spot) return false;
    }
    return false;
  }

  private hitDiscovery(x: number, y: number): boolean {
    const d = this.scene.discovery;
    if (!d) return false;
    const [lx, ly] = this.toLayer(d.layer, x, y);
    const padX = Math.max(d.w * 0.5 + 8, 22);
    const padY = Math.max(d.h * 0.5 + 8, 22);
    return Math.abs(lx - d.x) <= padX && Math.abs(ly - d.y) <= padY;
  }

  private updateDiscovery(dt: number) {
    const st = this.discoveryState;
    if (st.focusGlow > 0) st.focusGlow = Math.max(0, st.focusGlow - dt * 0.9);
    if (st.phase === "idle") return;
    st.age += dt;
    const reduced = !!this.reducedMotion?.matches;
    if (st.phase === "in") {
      const a = Math.min(1, st.age / 0.95);
      st.progress = reduced ? 1 : a * a * (3 - 2 * a);
      if (a >= 1 || reduced) {
        st.phase = "hold";
        st.age = 0;
        st.progress = 1;
      }
    } else if (st.phase === "hold") {
      st.progress = 1;
      if (st.age >= (reduced ? 3.0 : 2.4)) {
        st.phase = reduced ? "idle" : "out";
        st.age = 0;
        if (reduced) {
          st.progress = 0;
          st.targetWalker = null;
        }
      }
    } else if (st.phase === "out") {
      const a = Math.min(1, st.age / 0.65);
      st.progress = 1 - a * a * (3 - 2 * a);
      if (a >= 1) {
        st.phase = "idle";
        st.age = 0;
        st.progress = 0;
        st.targetWalker = null;
      }
    }
  }

  private spotOnLayer(L: LayerName, x: number, y: number): Spot | null {
    const [lx, ly] = this.toLayer(L, x, y);
    let hit: Spot | null = null;
    for (const sp of this.scene.spots) {
      if ((sp.layer ?? "near") !== L || Math.abs(lx - sp.x) > sp.w / 2 + 2 || Math.abs(ly - sp.y) > sp.h / 2 + 2) continue;
      if (!hit || sp.w * sp.h < hit.w * hit.h) hit = sp;
    }
    return hit;
  }

  private useSpot(sp: Spot, x: number, y: number) {
    const s = this.scene;
    const u = s.u;
    const L = sp.layer ?? "near";
    const [px, py] = this.fromLayer(L, sp.x, sp.y);
    const nearest = () =>
      this.walkers.filter((w) => !w.guest && !w.leaving && [...CALM, "chat"].includes(w.state)).sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px))[0] ?? null;
    switch (sp.kind) {
      case "tree": {
        this.wiggles.push({ spot: sp, age: 0 });
        const leaf = sp.color ?? rgb(0x6aa84a);
        this.burst(px, py, 12, { kind: "petal", speed: 18 * u, life: 2, color: lighten(leaf, 0.1), size: 1.4, gravity: 12 * u, layer: L === "near" ? "ground" : "far" });
        const roll = rand();
        const dropped = roll < 0.35 && L === "near";
        this.audio.spot("tree", px, dropped);
        if (dropped) {
          this.treat(px + range(rand, -6, 6) * u, s.bandTop + 2 * u, pick(rand, ["apple", "peach", "berry"] as const));
          this.moment("Something fell from the tree", 3);
        } else if (roll < 0.55) {
          this.burst(px, py - sp.h * 0.3, 1, { kind: "note", speed: 4 * u, life: 1.2, up: 10 * u, layer: "front" });
          this.life.startle(px);
        }
        break;
      }
      case "house": {
        const lamps = s.lamps.filter((l) => (l.layer ?? "near") === L && Math.abs(l.x - sp.x) < sp.w / 2 + 2 && Math.abs(l.y - sp.y) < sp.h / 2 + 2);
        for (const l of lamps) l.on = !l.on;
        this.burst(px + sp.w * 0.25, py - sp.h * 0.55, 6, { kind: "dot", speed: 6 * u, life: 1.4, color: [220, 220, 228], size: 1.6, up: 14 * u, layer: L === "near" ? "ground" : "far" });
        const crowd = this.walkers.filter((w) => !w.guest).length;
        const visitor = crowd < 6 && chance(rand, 0.6);
        this.audio.spot("house", px, visitor);
        if (visitor) {
          const w = this.join({ x: px, side: px < s.W / 2 ? -1 : 1 });
          w.y = s.bandTop + 1;
          w.laneY = range(rand, s.bandTop, s.bandBottom);
          w.dir = px < s.W / 2 ? 1 : -1;
          say(w, "note", 1.8);
          this.moment(`${w.name} came out to see`, 4);
        } else this.lookAt(px, "question");
        break;
      }
      case "bell":
      case "chime":
        this.audio.spot(sp.kind, px);
        this.burst(px, py, sp.kind === "bell" ? 6 : 4, { kind: "note", speed: 14 * u, life: 1.4, up: 10 * u, layer: "front" });
        this.wiggles.push({ spot: sp, age: 0 });
        this.lookAt(px, "music");
        this.life.startle(px);
        if (sp.kind === "bell") this.moment("The bell rings", 3);
        break;
      case "lamp": {
        const lamps = s.lamps.filter((l) => (l.layer ?? "near") === L && Math.abs(l.x - sp.x) < sp.w && Math.abs(l.y - sp.y) < sp.h);
        if (lamps.length) for (const l of lamps) l.on = !l.on;
        this.audio.spot("lamp", px, lamps.some((l) => l.on));
        this.burst(px, py - sp.h * 0.3, 6, { kind: "sparkle", speed: 10 * u, life: 0.8, hue: 0.12, layer: "front" });
        break;
      }
      case "bench": {
        this.audio.spot("bench", px);
        const w = nearest();
        if (w) {
          w.goal = { x: px, y: Math.max(s.bandTop, Math.min(s.bandBottom, py + sp.h / 2)), then: "sit", seconds: range(rand, 6, 10), bubble: "heart" };
          w.state = "goto";
        }
        break;
      }
      case "flowers": {
        this.audio.spot("flowers", x);
        this.burst(x, y, 10, { kind: "petal", speed: 16 * u, life: 1.4, hue: 0.9, gravity: 6 * u, up: 10 * u, layer: "ground" });
        const w = nearest();
        if (w) {
          w.goal = { x: Math.max(8, Math.min(s.W - 8, x)), y: Math.max(s.bandTop, Math.min(s.bandBottom, y)), then: "look", seconds: 3, bubble: "flower" };
          w.state = "goto";
        }
        this.life.startle(x);
        break;
      }
      case "rock": {
        this.wiggles.push({ spot: sp, age: 0 });
        this.burst(px, py - sp.h * 0.4, 6, { kind: "sparkle", speed: 12 * u, life: 0.8, hue: 0.55, layer: "front" });
        const found = chance(rand, 0.4);
        this.audio.spot("rock", px, found);
        if (found) {
          this.treat(px + (px < s.W / 2 ? 8 : -8) * u, s.bandTop + 3 * u);
          this.moment("Something was hiding there", 3);
        }
        break;
      }
      case "sign": {
        this.audio.spot("sign", px);
        this.moment(`This is ${s.place}`, 4);
        const w = nearest();
        if (w) this.spark(w);
        break;
      }
      case "fountain":
        this.audio.spot("fountain", px);
        this.burst(px, py - sp.h * 0.3, 18, { kind: "dot", speed: 22 * u, life: 1.1, color: [200, 230, 255], size: 1, gravity: 70 * u, up: 44 * u, layer: L === "near" ? "ground" : "far" });
        this.burst(px, py - sp.h * 0.5, 6, { kind: "sparkle", speed: 16 * u, life: 0.9, hue: 0.55, layer: "front" });
        break;
      case "boat":
        this.audio.spot("boat", px);
        this.wiggles.push({ spot: sp, age: 0 });
        this.burst(px, py - sp.h * 0.6, 3, { kind: "note", speed: 8 * u, life: 1.2, up: 8 * u, layer: "front" });
        this.moment("The boat says hello", 3);
        break;
      case "water": {
        const [wx, wy] = this.toLayer(L, x, y);
        this.splash(wx, wy, L, 1);
        if (chance(rand, 0.45)) this.jump(wx, wy, L);
        break;
      }
    }
  }

  private walkerAt(x: number, y: number) {
    let hit: Walker | null = null;
    for (const w of this.walkers) {
      // Prefer the closest lane, keeping the first walker when two share it.
      if (w.state === "beamed" || (hit && w.y <= hit.y)) continue;
      const box = hitBox(w, this.scene);
      if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) hit = w;
    }
    return hit;
  }

  // --- surprises -----------------------------------------------------------------------------

  private pickSurprise(): Surprise {
    const fits = SURPRISES.filter((d) => d.fits(this.scene));
    const fresh = fits.filter((d) => !this.recent.includes(d.id));
    return pick(rand, fresh.length ? fresh : fits.length ? fits : SURPRISES);
  }

  private playPending() {
    if (!this.active || this.surprise || !this.pending) return;
    const def = this.pending;
    this.pending = null;
    this.hooks.summary(null);
    this.startSurprise(def);
  }

  private startSurprise(def: Surprise) {
    if (this.surprise) return;
    const fitting = def.fits(this.scene) ? def : this.pickSurprise();
    const run = fitting.start(this);
    this.surprise = { def: fitting, run, line: run.line ?? fitting.line };
    this.audio.surpriseStart(fitting.id);
    this.report();
  }

  // --- scenes ---------------------------------------------------------------------------------

  private newLife() {
    return new Life({
      scene: this.scene,
      toLayer: (layer, x, y) => this.toLayer(layer, x, y),
      fromLayer: (layer, x, y) => this.fromLayer(layer, x, y),
      burst: (x, y, n, o) => this.burst(x, y, n, o),
      moment: (text, seconds) => this.moment(text, seconds),
      lookAt: (x, kind) => this.lookAt(x, kind),
      sound: (kind, x) => this.audio.life(kind, x),
    });
  }

  private rebuild(W: number, aspect: number) {
    const fx = W / this.W;
    const { bandTop, bandBottom, groundTop, H } = this.scene;
    this.W = W;
    this.aspect = aspect;
    this.H = Math.round(W * aspect);
    this.dropFade();
    if (this.stowed) {
      this.shrinkCanvas();
      // A resize drops the canvas's settings, so none are owed back on reveal.
      this.carried = {};
    } else this.sizeCanvas();
    this.replaceScene(this.current);
    if (this.stowed) this.sketch();
    if (this.deferred) {
      this.resetForScene(this.deferred.fresh);
      this.deferred = null;
    }
    this.audio.setScene(this.scene);
    const band = (y: number) => this.scene.bandTop + ((y - bandTop) / Math.max(1, bandBottom - bandTop)) * (this.scene.bandBottom - this.scene.bandTop);
    for (const w of this.walkers) {
      w.x *= fx;
      w.y = band(w.y);
      w.laneY = band(w.laneY);
      if (w.goal) {
        w.goal.x *= fx;
        w.goal.y = band(w.goal.y);
      }
    }
    for (const t of this.treats) {
      t.x *= fx;
      t.y = band(t.y);
    }
    const ground = (y: number) => this.scene.groundTop + ((y - groundTop) / Math.max(1, H - groundTop)) * (this.H - this.scene.groundTop);
    for (const sp of this.sprouts) {
      sp.x *= fx;
      sp.y = ground(sp.y);
    }
    for (const b of this.builds) {
      b.x *= fx;
      b.y = band(b.y);
    }
    // Resizing clears the bitmap even when this view is paused beside the stage.
    this.draw();
    this.report();
  }

  private replaceScene(spec: SceneSpec) {
    // Running surprises capture the scene object. Keep that identity, not its obsolete surfaces.
    // Those go first, so the old and new paintings are never both held.
    releaseScene(this.scene);
    Object.assign(this.scene, makeScene(spec, this.W, this.aspect, this.dpr, !this.stowed));
    for (const w of this.walkers) w.look = lookOf(w.raw, this.scene.tint);
    this.drifter = new Drifter(this.scene);
    this.weather = new WeatherFx(this.scene);
    this.life = this.newLife();
    this.rains = [];
    this.splashes = [];
    this.jumpers = [];
    this.wiggles = [];
    this.discoveryState = { phase: "idle", age: 0, progress: 0, focusGlow: 0, targetWalker: null };
    this.hoverDiscovery = false;
  }

  private switchTo(spec: SceneSpec, blend: boolean, fresh: boolean) {
    if (!this.active) {
      this.deferred = { scene: describeScene(spec), fresh: fresh || !!this.deferred?.fresh };
      this.moment(this.current.name, 5);
      this.tellScene();
      return;
    }
    if (blend) {
      // A blend cut short hands its buffer to the next one.
      const img = this.fade?.img ?? document.createElement("canvas");
      img.width = this.canvas.width;
      img.height = this.canvas.height;
      (img.getContext("2d") as CanvasRenderingContext2D).drawImage(this.canvas, 0, 0);
      this.fade = { img, age: 0 };
    } else this.dropFade();
    this.paintScene(spec, fresh, true);
    this.tellScene();
  }

  private dropFade() {
    if (this.fade) releasePicture(this.fade.img);
    this.fade = null;
  }

  private resetForScene(fresh: boolean) {
    if (fresh) {
      this.sprouts = [];
      this.builds = [];
      this.treats = [];
      if (this.hint.text.includes("press D")) this.hint.until = 0;
      this.lastVisitor = null;
      if (this.speakerId !== null && this.speakerId < 0) this.setSpeaker(null);
      for (const w of this.walkers) w.target = null;
    }
    for (const w of this.walkers) {
      if (w.state === "seek" || w.state === "eat" || (fresh && w.state === "goto")) {
        w.state = "idle";
        w.goal = null;
        w.timer = 1;
      }
    }
  }

  private paintScene(spec: SceneSpec, fresh: boolean, announce: boolean) {
    this.replaceScene(spec);
    this.resetForScene(fresh);
    this.audio.setScene(this.scene, announce);
    // Only an opaque old picture hides the new one; through any other, the new one shows from the first frame.
    if (this.fade && this.opaque) this.rehearse();
    else this.draw();
    if (announce) this.moment(this.scene.name, 5);
    else this.report();
  }

  private tellScene() {
    const { kind, hour, weather, seed } = this.current;
    this.hooks.scene?.({ kind, hour, weather, seed });
  }

  // --- depth and parallax ----------------------------------------------------------------------

  /** How a layer is placed now: a sideways shift and a slight widening so its edges never show. */
  private placeOf(layer: LayerName) {
    const s = this.scene;
    const reach = 5 * s.u * PARALLAX[layer];
    const k = 1 + (2 * Math.abs(5 * s.u * PARALLAX[layer])) / s.W;
    const shake = this.shakeAmount > 0 ? Math.sin(this.time * 70) * this.shakeAmount * 1.6 * s.u : 0;
    return { k, off: this.cam * reach + shake, cx: s.W / 2 };
  }

  toLayer(layer: LayerName, x: number, y: number): [number, number] {
    const { k, off, cx } = this.placeOf(layer);
    return [(x - off - cx) / k + cx, y];
  }

  fromLayer(layer: LayerName, x: number, y: number): [number, number] {
    const { k, off, cx } = this.placeOf(layer);
    return [cx + (x - cx) * k + off, y];
  }

  private enter(ctx: CanvasRenderingContext2D, layer: LayerName) {
    const { k, off, cx } = this.placeOf(layer);
    const [dx, dy] = this.pixels();
    const left = cx - cx * k + off;
    ctx.setTransform(dx * k, 0, 0, dy, dx * left, 0);
    return { k, left };
  }

  // --- drawing -------------------------------------------------------------------------------

  /**
   * Device pixels per scene unit on each axis. The canvas and every layer are whole pixels, so these differ
   * from the pixel ratio by a hair. Scaling by them instead of the ratio keeps a layer's last pixel row on
   * the canvas's last row, so the bottom edge is fully painted; parallax still scales layers sideways.
   */
  private pixels(): [number, number] {
    return [this.canvas.width / this.W, this.canvas.height / this.H];
  }

  private sizeCanvas() {
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
  }

  /** A third of the CSS size, in the scene's shape: a soft last picture at a thirty-sixth of a 2x output. */
  private shrinkCanvas() {
    this.canvas.width = Math.ceil(this.W / THUMB);
    this.canvas.height = Math.ceil(this.H / THUMB);
  }

  // --- collapsed -------------------------------------------------------------------------------

  private stow() {
    this.stowed = true;
    // The rail can show again a frame before this view hears of it: keep a small copy rather than an empty canvas.
    const [small, ctx] = makeCanvas(Math.ceil(this.W / THUMB), Math.ceil(this.H / THUMB), 1);
    ctx.drawImage(this.canvas, 0, 0, small.width, small.height);
    this.carried = Object.fromEntries(CARRIED.map((key) => [key, this.ctx[key]]));
    this.shrinkCanvas();
    this.ctx.drawImage(small, 0, 0);
    releasePicture(small);
    for (const layer of Object.values(this.scene.layers)) releasePicture(layer);
    for (const cloud of this.scene.clouds) releasePicture(cloud.img);
  }

  /** A resized canvas forgets its settings, and some painters stroke with whatever the last frame left. */
  private unstow() {
    this.stowed = false;
    this.sizeCanvas();
    Object.assign(this.ctx, this.carried);
  }

  /** Paint the same scene again, keeping everything in it that has happened since it was first painted. */
  private repaint() {
    const s = this.scene;
    const fresh = makeScene(s, s.W, s.aspect, this.dpr, true, false);
    // Animations already hold this record, so fill it rather than replace it.
    Object.assign(s.layers, fresh.layers);
    for (const sprite of fresh.sprites) releasePicture(sprite);
    for (const cloud of s.clouds) cloud.paint();
    // A frame takes its shade from the update before it, and there is none here: use the one last shown.
    this.shadeNow = this.shadeShown;
    this.draw();
  }

  /** A soft picture for a collapsed canvas, which has nothing else: the place painted at the canvas's own size. */
  private sketch() {
    const scene = makeScene(this.current, this.W, this.aspect, 1 / THUMB, true, false);
    const ctx = this.ctx;
    const rows = scene.layers.sky.height / scene.H;
    ctx.setTransform(this.canvas.width / this.W, 0, 0, this.canvas.height / this.H, 0, 0);
    for (const name of ["sky", "far", "mid", "near", "front"] as const) {
      const img = scene.layers[name];
      // Some places have no front or near layer; drawing an empty canvas throws.
      if (!img.height) continue;
      ctx.drawImage(img, 0, scene.layerTop[name] / rows, scene.W, name === "sky" ? scene.H : img.height / rows);
    }
    releaseScene(scene);
  }

  private drawLayer(ctx: CanvasRenderingContext2D, layer: LayerName, t: number, bottom = Infinity) {
    const s = this.scene;
    this.enter(ctx, layer);
    const img = s.layers[layer];
    const top = s.layerTop[layer];
    const [px, py] = this.pixels();
    this.drawScenery(ctx, layer, py, bottom);
    for (const wg of this.wiggles) {
      if (!img.height || (wg.spot.layer ?? "near") !== layer) continue;
      const sp = wg.spot;
      const a = 1 - wg.age / 0.7;
      const dx = Math.sin(wg.age * 38) * 1.3 * s.u * a;
      const x0 = sp.x - sp.w / 2;
      const y0 = sp.y - sp.h / 2;
      ctx.globalAlpha = 0.75 * a;
      ctx.drawImage(img, x0 * px, y0 * py - top, sp.w * px, sp.h * py, x0 + dx, y0, sp.w, sp.h);
      ctx.globalAlpha = 1;
    }
    for (const a of s.anims) if (a.layer === layer) a.draw(ctx, t, s);
    if (s.discovery && s.discovery.layer === layer) {
      const glow = Math.max(this.hoverDiscovery ? 1 : 0, this.discoveryState.focusGlow);
      const tw = this.discoveryState.targetWalker;
      let target: DiscoveryTarget | null = null;
      if (tw && this.walkers.includes(tw)) {
        const [tx, ty] = this.toLayer(layer, tw.x, tw.y);
        target = { x: tx, y: ty, speciesId: tw.sp.id, name: tw.name };
      }
      s.discovery.draw(ctx, s, this.discoveryState.progress, glow, t, target);
    }
    drawLayerLights(ctx, s, t, layer);
    for (const sp of this.splashes) {
      if (sp.layer !== layer) continue;
      const k = sp.age / 1.2;
      ctx.strokeStyle = css([235, 245, 255], 0.7 * (1 - k));
      ctx.lineWidth = 0.6;
      for (const ring of [1, 0.55]) {
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, (2 + k * 12 * ring) * s.u * sp.size, (0.7 + k * 3.4 * ring) * s.u * sp.size, 0, 0, TAU);
        ctx.stroke();
      }
    }
    for (const j of this.jumpers) {
      if (j.layer !== layer) continue;
      const p = j.age / j.life;
      const x = j.x + j.dir * j.len * p;
      const y = j.y - Math.sin(p * Math.PI) * j.len * 0.8;
      const ang = Math.atan2(-Math.cos(p * Math.PI) * 0.8 * Math.PI, j.dir);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(j.dir > 0 ? -ang : ang + Math.PI);
      ctx.scale(j.dir, 1);
      ctx.fillStyle = css(j.color);
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.6 * s.u, 1.1 * s.u, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-2.2 * s.u, 0);
      ctx.lineTo(-3.8 * s.u, -1.2 * s.u);
      ctx.lineTo(-3.8 * s.u, 1.2 * s.u);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    this.life.draw(ctx, layer, t);
  }

  private drawScenery(ctx: CanvasRenderingContext2D, layer: LayerName, py: number, bottom: number) {
    const s = this.scene;
    const img = s.layers[layer];
    const top = s.layerTop[layer];
    if (this.rehearsing || !img.height || bottom <= top) return;
    // Clipping the original draw keeps its exact fractional sampling grid.
    const clipped = bottom < top + img.height;
    if (clipped) saveClipAbove(ctx, s, bottom / py);
    ctx.drawImage(img, 0, top / py, s.W, layer === "sky" ? s.H : img.height / py);
    if (clipped) ctx.restore();
  }

  /**
   * A blend starts with an opaque old picture covering the new one whole, so painting the new one now would only hold up
   * input. The composition still runs, because some places stroke with whatever settings the last one left: onto a
   * one-pixel canvas, so nothing is recorded on the one on screen, and without the large pictures, which drawing
   * would force to rasterize now.
   */
  private rehearse() {
    const shown = this.ctx;
    const [tiny, ctx] = makeCanvas(1, 1, 1);
    const carry = (from: CanvasRenderingContext2D, to: CanvasRenderingContext2D) => Object.assign(to, Object.fromEntries(CARRIED.map((key) => [key, from[key]])));
    carry(shown, ctx);
    this.ctx = ctx;
    this.rehearsing = true;
    // A painter that throws must not leave every later frame going to the small canvas.
    try {
      this.draw();
      carry(ctx, shown);
    } finally {
      this.ctx = shown;
      this.rehearsing = false;
      releasePicture(tiny);
    }
  }

  private draw() {
    if (this.stowed) return;
    const ctx = this.ctx;
    const s = this.scene;
    const t = this.time;
    const [dx, dy] = this.pixels();
    // Easing may never reach zero. A quarter device pixel of residual sky shift is still inside the far layer's parallax bleed.
    const skyShift = Math.abs(this.cam * 5 * s.u * dx);
    const steady = this.canvas.width >= 1200 && skyShift < 0.25 && this.aim === 0 && this.shakeAmount === 0;
    const row = (y: number | undefined) => steady && y !== undefined
      ? Math.max(0, Math.ceil(y * dy) + 3) : Infinity;
    // The spare device rows keep the clip away from the backdrop's antialiased edge.
    const skyBottom = row(s.opaqueFloor.far);
    const groundBottom = row(s.opaqueFloor.near);
    ctx.setTransform(dx, 0, 0, dy, 0, 0);
    ctx.clearRect(0, 0, s.W, s.H);

    // The sky and what moves in it.
    const sky = this.enter(ctx, "sky");
    // Opaque while the sky reaches both sides. The slack is for rounding at a full pan.
    if (!this.rehearsing) this.opaque = sky.left < 1e-6 && sky.left + sky.k * s.W > s.W - 1e-6;
    this.drawScenery(ctx, "sky", dy, skyBottom);
    drawTwinkles(ctx, s, t);
    this.weather.drawSky(ctx, t);
    const bottom = skyBottom / dy;
    const clipClouds = bottom < s.H;
    if (clipClouds) saveClipAbove(ctx, s, bottom);
    for (const c of s.clouds) {
      // Test the shifted sky, not the unscaled scene: parallax and shake can bring a cloud back into view.
      if (c.y + c.h < -1 || c.y > s.H + 1 || c.y > bottom || (c.x + c.w) * sky.k + sky.left < -1 || c.x * sky.k + sky.left > s.W + 1) continue;
      const raining = this.rains.length && this.rains.some((r) => r.cloud === c && r.left > 0);
      if (raining) ctx.filter = "brightness(0.72) saturate(0.7)";
      if (!this.rehearsing) ctx.drawImage(c.img, c.x, c.y, c.w, c.h);
      if (raining) ctx.filter = "none";
    }
    if (clipClouds) ctx.restore();
    this.life.draw(ctx, "sky", t);
    for (const a of s.anims) if (a.layer === "sky") a.draw(ctx, t, s);
    this.screen(ctx);
    this.streaks.forEach((k) => drawStreak(ctx, k));
    this.surprise?.run.draw(ctx, "sky", t);
    this.drawBursts(ctx, "sky");

    // The distance.
    this.drawLayer(ctx, "far", t, groundBottom);
    this.weather.drawBanks(ctx, "far", groundBottom / dy);
    this.surprise?.run.draw(ctx, "far", t);
    this.screen(ctx);
    this.drawBursts(ctx, "far");
    this.drawLayer(ctx, "mid", t, groundBottom);
    this.weather.drawBanks(ctx, "mid", groundBottom / dy);

    // The walking ground and everyone on it.
    this.drawLayer(ctx, "near", t);
    this.screen(ctx);
    this.weather.drawGround(ctx);
    this.drawSprouts(ctx);
    this.drawBuilds(ctx);
    for (const tr of this.treats) drawTreat(ctx, tr.x, tr.y - tr.drop * 10 * s.u, tr.kind, tr.left);
    this.surprise?.run.draw(ctx, "ground", t);
    this.drawBursts(ctx, "ground");
    for (const w of [...this.walkers].sort((a, b) => a.y - b.y)) drawWalker(ctx, w, s, t);
    this.drifter.draw(ctx, t);
    this.drawRain(ctx);

    // In front of everyone.
    this.drawLayer(ctx, "front", t);
    this.screen(ctx);
    this.weather.drawFront(ctx, this.gustNow);
    this.surprise?.run.draw(ctx, "front", t);
    this.drawBursts(ctx, "front");
    if (this.shadeNow.alpha > 0) {
      ctx.fillStyle = css(this.shadeNow.color, Math.min(0.85, this.shadeNow.alpha));
      ctx.fillRect(0, 0, s.W, s.H);
    }
    this.shadeShown = this.shadeNow;
    this.shadeNow = { alpha: 0, color: this.shadeNow.color };
    if (this.fade) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = Math.max(0, 1 - this.fade.age / 1.4);
      if (!this.rehearsing) ctx.drawImage(this.fade.img, 0, 0);
      ctx.globalAlpha = 1;
      ctx.setTransform(dx, 0, 0, dy, 0, 0);
    }
  }

  /** Back to plain screen coordinates, with the shake if there is one. */
  private screen(ctx: CanvasRenderingContext2D) {
    const [dx, dy] = this.pixels();
    const shake = this.shakeAmount > 0 ? Math.sin(this.time * 70) * this.shakeAmount * 1.6 * this.scene.u : 0;
    ctx.setTransform(dx, 0, 0, dy, dx * shake, 0);
  }

  private drawSprouts(ctx: CanvasRenderingContext2D) {
    const s = this.scene;
    for (const sp of this.sprouts) {
      const g = sp.grow < 1 ? Math.sin(sp.grow * Math.PI * 0.5) * (1 + Math.sin(sp.grow * Math.PI) * 0.15) : 1;
      const h = 4.5 * s.u * g;
      ctx.strokeStyle = css(s.tint(rgb(0x4caa4a), 0.6));
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x, sp.y - h);
      ctx.stroke();
      if (g > 0.5) {
        const petal = s.tint(hsl(sp.hue, 0.8, 0.78), 0.5);
        const r = 1.1 * s.u * g;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * TAU;
          ctx.fillStyle = css(petal);
          ctx.beginPath();
          ctx.arc(sp.x + Math.cos(a) * r, sp.y - h + Math.sin(a) * r, r * 0.8, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = css(s.tint(rgb(0xffd23a), 0.5));
        ctx.beginPath();
        ctx.arc(sp.x, sp.y - h, r * 0.6, 0, TAU);
        ctx.fill();
      }
    }
  }

  private drawBuilds(ctx: CanvasRenderingContext2D) {
    const s = this.scene;
    const u = s.u;
    for (const b of this.builds) {
      const g = Math.min(1, b.grow * 1.4);
      const white = css(s.tint(rgb(0xfafcff), 0.5));
      ctx.fillStyle = css([10, 14, 30], 0.15);
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 6 * u, 1.6 * u, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = white;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 4 * u * g, 4.6 * u * g, 0, TAU);
      ctx.fill();
      if (b.grow > 0.4) {
        const h = Math.min(1, (b.grow - 0.4) / 0.4);
        ctx.beginPath();
        ctx.arc(b.x, b.y - 10.6 * u, 3.2 * u * h, 0, TAU);
        ctx.fill();
        if (h >= 1) {
          ctx.fillStyle = css(s.tint(rgb(0x2a2a3a), 0.3));
          ctx.fillRect(b.x - 1.4 * u, b.y - 11.4 * u, 0.8 * u, 0.8 * u);
          ctx.fillRect(b.x + 0.6 * u, b.y - 11.4 * u, 0.8 * u, 0.8 * u);
          ctx.fillStyle = css(s.tint(rgb(0xf08a3a), 0.3));
          ctx.beginPath();
          ctx.moveTo(b.x, b.y - 10.4 * u);
          ctx.lineTo(b.x + 2.6 * u, b.y - 10 * u);
          ctx.lineTo(b.x, b.y - 9.6 * u);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = css(s.tint(rgb(0xe8484a), 0.4));
          ctx.fillRect(b.x - 3 * u, b.y - 8.2 * u, 6 * u, 1.2 * u);
        }
      }
    }
  }

  private drawRain(ctx: CanvasRenderingContext2D) {
    if (!this.rains.length) return;
    ctx.strokeStyle = css(rgb(0xcfe6ff), 0.6);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const r of this.rains) {
      for (const d of r.drops) {
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x, d.y - 3.4 * this.scene.u);
      }
    }
    ctx.stroke();
  }

  private drawBursts(ctx: CanvasRenderingContext2D, layer: Layer) {
    const u = this.scene.u;
    for (const b of this.bursts) {
      if (b.layer !== layer) continue;
      const a = 1 - b.age / b.life;
      switch (b.kind) {
        case "sparkle":
          drawSparkle(ctx, b.x, b.y, b.size * (0.5 + a * 0.5), b.hue, a);
          break;
        case "dot":
          ctx.fillStyle = css(b.color ?? hsl(b.hue, 0.6, 0.85), a);
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.size, 0, TAU);
          ctx.fill();
          break;
        case "petal":
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.spin);
          ctx.scale(1, 0.5 + 0.5 * Math.sin(b.spin * 2));
          ctx.fillStyle = css(b.color ?? hsl(b.hue, 0.75, 0.82), Math.min(1, a * 1.6));
          ctx.beginPath();
          ctx.ellipse(0, 0, b.size, b.size * 0.6, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
          break;
        case "confetti":
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.spin);
          ctx.fillStyle = css(b.color ?? hsl(b.hue, 0.85, 0.65), Math.min(1, a * 1.6));
          ctx.fillRect(-b.size * 0.5, -b.size * 0.25, b.size, b.size * 0.5 * Math.abs(Math.cos(b.spin * 1.5)) + 0.3);
          ctx.restore();
          break;
        case "note":
          ctx.fillStyle = css(rgb(0x3a4a7a), a * 0.85);
          ctx.beginPath();
          ctx.ellipse(b.x, b.y, 1.5 * u, 1.1 * u, -0.4, 0, TAU);
          ctx.fill();
          ctx.fillRect(b.x + 1.1 * u, b.y - 4.6 * u, 0.7, 4.6 * u);
          break;
      }
    }
  }

  // --- words for the panel --------------------------------------------------------------------

  private showHint() {
    const d = this.deferred ? null : this.scene.discovery;
    const pool = d ? [...HINTS.slice(1), `Tap ${d.label} or press D`] : HINTS.slice(1);
    this.hint = { text: pick(rand, pool), until: this.time + 10 };
  }

  private setSpeaker(w: Walker | null) {
    this.speakerId = w?.id ?? null;
    if (!w) {
      this.hooks.speaker(null);
      return;
    }
    const s = this.scene;
    const head = headOf(w, s);
    this.hooks.speaker({ x: head.x / s.W, y: Math.max(0, head.y) / s.H });
  }

  private motifFor(): CaptionMotif {
    const s = this.current;
    const w = s.weather;
    if (w === "rain" || w === "drizzle" || w === "storm") return "rain";
    if (w === "snow") return "snow";
    if (w === "aurora") return "star";
    if (["sakura", "meadow", "lavender", "glass", "garden", "pear", "autumn", "ginkgo"].includes(s.kind) && (w === "clear" || w === "fair")) return "flower";
    if (w === "fog" || w === "mist" || w === "overcast" || w === "cloudy" || w === "windy" || w === "haze") return "cloud";
    if (s.celestial.kind === "moon") return ["observatory", "ferry", "isles"].includes(s.kind) ? "star" : "moon";
    return "sun";
  }

  private report() {
    const s = this.current;
    const motif = this.motifFor();
    let caption: Caption;
    if (this.surprise) caption = { text: this.surprise.line, tone: "surprise", motif };
    else if (this.moments && this.moments.until > this.time) caption = { text: this.moments.text, tone: "moment", motif };
    else if (this.time < this.hint.until) caption = { text: this.hint.text === HINTS[0] ? `Tap the ground, a cloud or the ${s.celestial.kind}` : this.hint.text, tone: "hint", motif };
    else caption = { text: s.name, tone: "scene", motif };
    const key = `${caption.tone}:${caption.motif}:${caption.text}`;
    if (key !== this.said.caption) {
      this.said.caption = key;
      this.hooks.caption(caption);
    }
    const names = this.walkers.filter((w) => !w.guest).map((w) => w.name);
    const who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} are here` : names.length ? `${names[0]} is here` : "Nobody is here yet";
    const label = `${s.name}. ${who}.${this.surprise ? ` ${this.surprise.line}.` : ""}`;
    if (label !== this.said.label) {
      this.said.label = label;
      this.hooks.label(label);
    }
  }

  private setCursor(cursor: string) {
    if (cursor === this.said.cursor) return;
    this.said.cursor = cursor;
    this.hooks.cursor(cursor);
  }
}

