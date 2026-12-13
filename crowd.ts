// A walker: one character in the scene, its state, and how it is drawn.

import { TAU, css, darken, lighten, rgb } from "./color";
import { chooseSpecies, speciesById } from "./cast";
import { type BubbleKind, type Look, type Species, type TreatKind, drawBubble, lookOf } from "./figure-kit";
import { pick, range, rand } from "./rng";
import type { Scene } from "./world";

export type WalkerState =
  | "walk"
  | "idle"
  | "look"
  | "sit"
  | "chat"
  | "react"
  | "seek"
  | "eat"
  | "held"
  | "fall"
  | "beamed"
  | "goto"
  | "dance"
  | "sleep";

export type Treat = { x: number; y: number; kind: TreatKind; left: number; drop: number; eater: Walker | null; gone: boolean };

/** Where a walker is heading on purpose, and what it does when it gets there. */
export type Goal = { x: number; y: number; then: "sit" | "look" | "idle" | "dance" | "sleep"; seconds: number; face?: 1 | -1; bubble?: BubbleKind };

export type Walker = {
  id: number;
  sp: Species;
  name: string;
  raw: Record<string, number>;
  look: Look;
  shiny: boolean;
  size: number;
  x: number;
  y: number;
  laneY: number;
  z: number;
  vz: number;
  /** Sideways speed while flung through the air. */
  vx: number;
  lift: number;
  spin: number;
  dir: 1 | -1;
  speed: number;
  hurry: number;
  state: WalkerState;
  timer: number;
  phase: number;
  blinkIn: number;
  blink: number;
  happy: number;
  flash: number;
  bubble: { kind: BubbleKind; age: number; life: number } | null;
  leaving: boolean;
  chatCool: number;
  taps: number;
  tapAt: number;
  /** Shown in a parade or another surprise: not part of the everyday crowd. */
  guest: boolean;
  target: Treat | null;
  goal: Goal | null;
  /** When a tapped-up walker turns shiny, in scene seconds; 0 when it is not evolving. */
  evolveAt: number;
  /** How far its umbrella is open, 0 to 1. */
  umbrella: number;
  umbrellaColor: number;
  /** Seconds left of the idea it is sharing, so it stays put while it talks. */
  speaking: number;
  /** Subtle head/body tilt during chat, answered by the partner's blink. */
  chatTilt: number;
};

let nextId = 1;

const UMBRELLAS = [0xff8ab0, 0x7ac8ff, 0xffd23a, 0x9ad870, 0xc8a0ff, 0xff9a5a, 0xffffff];

export function makeWalker(scene: Scene, options: { species?: string; shiny?: boolean; x?: number; dir?: 1 | -1; guest?: boolean; avoid?: string[] } = {}): Walker {
  const sp: Species = options.species ? speciesById(options.species) : chooseSpecies(scene, options.avoid ?? []);
  const shiny = options.shiny ?? rand() < 1 / 64;
  const raw = shiny ? sp.shiny(rand) : sp.look(rand);
  const y = range(rand, scene.bandTop, scene.bandBottom);
  const dir = options.dir ?? (rand() < 0.5 ? 1 : -1);
  return {
    id: nextId++,
    sp,
    name: pick(rand, sp.names),
    raw,
    look: lookOf(raw, scene.tint),
    shiny,
    size: 1,
    x: options.x ?? range(rand, scene.W * 0.12, scene.W * 0.88),
    y,
    laneY: y,
    z: 0,
    vz: 0,
    vx: 0,
    lift: 0,
    spin: 0,
    dir,
    speed: range(rand, sp.speed[0], sp.speed[1]),
    hurry: 0,
    state: "walk",
    timer: range(rand, 2, 6),
    phase: rand() * 6,
    blinkIn: range(rand, 1, 4),
    blink: 0,
    happy: 0,
    flash: 0,
    bubble: null,
    leaving: false,
    chatCool: range(rand, 2, 8),
    taps: 0,
    tapAt: 0,
    guest: options.guest ?? false,
    target: null,
    goal: null,
    evolveAt: 0,
    umbrella: 0,
    umbrellaColor: pick(rand, UMBRELLAS),
    speaking: 0,
    chatTilt: 0,
  };
}

export function scaleOf(w: Walker, s: Scene) {
  const depth = (w.y - s.bandTop) / Math.max(1, s.bandBottom - s.bandTop);
  return (0.84 + 0.26 * depth) * s.u * w.size;
}

export function say(w: Walker, kind: BubbleKind, life = 2.2, delay = 0) {
  w.bubble = { kind, age: -delay, life };
}

export function hitBox(w: Walker, s: Scene) {
  const k = scaleOf(w, s);
  const top = w.y - w.z - w.lift - w.sp.height * k - (w.umbrella > 0.5 ? 6 * k : 0);
  return { left: w.x - 10 * k, right: w.x + 10 * k, top, bottom: w.y - w.z - w.lift + 2 };
}

/** Where its head is, for a speech bubble drawn by the panel. */
export function headOf(w: Walker, s: Scene) {
  const k = scaleOf(w, s);
  return { x: w.x, y: w.y - w.z - w.lift - (w.sp.height + 3) * k - (w.umbrella > 0.5 ? 7 * k : 0) };
}

function drawUmbrella(ctx: CanvasRenderingContext2D, w: Walker, s: Scene, k: number, t: number) {
  const open = w.umbrella;
  const color = s.tint(rgb(w.umbrellaColor), 0.4);
  const top = -(w.sp.height + 5.5) * k;
  const handX = 2.6 * k;
  const tilt = Math.sin(t * 1.4 + w.id) * 0.06 + (w.state === "walk" ? 0.12 : 0);
  ctx.save();
  ctx.rotate(tilt);
  ctx.strokeStyle = css(darken(color, 0.5));
  ctx.lineWidth = 0.7 * k;
  ctx.beginPath();
  ctx.moveTo(handX, -w.sp.height * k * 0.42);
  ctx.lineTo(handX, top);
  ctx.stroke();
  const rx = 11 * k * open;
  const ry = 6 * k * (0.4 + 0.6 * open);
  ctx.fillStyle = css(color);
  ctx.beginPath();
  ctx.moveTo(handX - rx, top + 0.6 * k);
  ctx.quadraticCurveTo(handX - rx, top - ry, handX, top - ry);
  ctx.quadraticCurveTo(handX + rx, top - ry, handX + rx, top + 0.6 * k);
  for (let i = 3; i >= 0; i--) {
    const x0 = handX - rx + ((i + 1) / 4) * rx * 2;
    ctx.quadraticCurveTo(x0 - rx / 4, top - 1.6 * k, x0 - rx / 2, top + 0.6 * k);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = css(darken(color, 0.25));
  ctx.lineWidth = 0.5 * k;
  ctx.stroke();
  ctx.fillStyle = css(lighten(color, 0.35), 0.7);
  ctx.beginPath();
  ctx.ellipse(handX - rx * 0.35, top - ry * 0.62, rx * 0.28, ry * 0.18, -0.3, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawWalker(ctx: CanvasRenderingContext2D, w: Walker, s: Scene, t: number) {
  const k = scaleOf(w, s);
  const dancing = w.state === "dance";
  const sleeping = w.state === "sleep";
  const reacting = w.state === "react";
  const bounce = dancing ? Math.abs(Math.sin(t * 7 + w.id)) * 2.4 * k : reacting ? Math.abs(Math.sin(t * 9 + w.id)) * 1.4 * k : 0;
  const air = w.z + w.lift + bounce;
  const shrink = 1 / (1 + air / (18 * s.u));
  // Soft two-tier contact shadow keeps characters grounded across bright and dark scenes.
  ctx.fillStyle = css([10, 14, 30], 0.14 * shrink);
  ctx.beginPath();
  ctx.ellipse(w.x, w.y - 0.3, 8.8 * k * shrink, 2.3 * k * shrink, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css([10, 14, 30], 0.22 * shrink);
  ctx.beginPath();
  ctx.ellipse(w.x, w.y - 0.4, 6.2 * k * shrink, 1.5 * k * shrink, 0, 0, TAU);
  ctx.fill();
  const cy = w.y - air - w.sp.height * k * 0.45;
  if (w.flash > 0 || w.shiny) {
    const strength = w.flash > 0 ? Math.min(1, w.flash) : 0.22 + 0.1 * Math.sin(t * 3 + w.id);
    const g = ctx.createRadialGradient(w.x, cy, 0, w.x, cy, w.sp.height * k * 0.9);
    g.addColorStop(0, css([255, 250, 220], 0.75 * strength));
    g.addColorStop(1, css([255, 250, 220], 0));
    ctx.fillStyle = g;
    ctx.fillRect(w.x - 30 * k, cy - 30 * k, 60 * k, 60 * k);
  }
  ctx.save();
  ctx.translate(w.x, w.y - air);
  const sway = dancing ? Math.sin(t * 3.5 + w.id) * 0.22 : reacting ? Math.sin(t * 7 + w.id) * 0.08 : w.chatTilt;
  const spin = w.spin + sway;
  if (spin) {
    ctx.translate(0, -w.sp.height * k * 0.45);
    ctx.rotate(spin);
    ctx.translate(0, w.sp.height * k * 0.45);
  }
  if (w.umbrella > 0.02) {
    ctx.save();
    ctx.scale(w.dir, 1);
    drawUmbrella(ctx, w, s, k, t);
    ctx.restore();
  }
  ctx.scale(k * w.dir, k);
  w.sp.draw(ctx, w.look, {
    phase: dancing ? t * 6 : w.phase,
    moving: w.state === "walk" || w.state === "seek" || w.state === "goto" || dancing,
    blink: w.blink > 0,
    happy: w.happy > 0 || dancing,
    held: w.state === "held" || w.state === "beamed",
    sit: w.state === "sit" || sleeping,
    dance: dancing,
    sleep: sleeping,
    react: reacting,
    t: t + w.id,
  });
  ctx.restore();
  if (w.flash > 0.4) {
    ctx.fillStyle = css([255, 255, 255], Math.min(0.85, (w.flash - 0.4) * 1.6));
    ctx.beginPath();
    ctx.arc(w.x, cy, w.sp.height * k * 0.55, 0, TAU);
    ctx.fill();
  }
  if (w.bubble && w.bubble.age >= 0) {
    const head = headOf(w, s);
    drawBubble(ctx, w.x + 3 * k * w.dir, head.y + k, w.bubble.kind, w.bubble.age);
  }
}
