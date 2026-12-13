// What every Daydream character is built from: the species shape, the pose a
// walker is drawn in, and the small brushes faces, limbs and bubbles share.
// A species draws with its feet at (0, 0), facing right, in figure units.

import { type RGB, TAU, css, darken, hsl, rgb } from "./color";
import type { Rng } from "./rng";
import type { Climate } from "./world";

export type Look = Record<string, RGB>;

export type Pose = {
  phase: number;
  moving: boolean;
  blink: boolean;
  happy: boolean;
  held: boolean;
  sit: boolean;
  /** Dancing: the crowd already sways and bounces the figure; a species may add a flourish. */
  dance: boolean;
  /** Asleep: eyes closed, sitting or curled. */
  sleep: boolean;
  /** Playful tap/glance reaction: a species may show its signature flourish. */
  react?: boolean;
  t: number;
};

export type Species = {
  id: string;
  human: boolean;
  names: readonly string[];
  /** How tall it stands, in figure units, for its bubble and the hit box. */
  height: number;
  speed: readonly [number, number];
  gait: "walk" | "hop" | "float" | "waddle" | "bounce";
  look: (r: Rng) => Record<string, number>;
  shiny: (r: Rng) => Record<string, number>;
  draw: (ctx: CanvasRenderingContext2D, c: Look, p: Pose) => void;
  /** Climates where it is most at home: it turns up there more often. */
  home?: readonly Climate[];
  /** Optional home place id: favored in that place without being mandatory. */
  homePlace?: string;
  /** "night" ones come out after dark, "day" ones keep to daylight; neither means any time. */
  hours?: "day" | "night";
  /** Needs no umbrella in the rain: a frog, a ghost, a jellyfish. */
  rainproof?: boolean;
};

export const LINE = 0.8;

export function path(ctx: CanvasRenderingContext2D, fill: RGB, line?: RGB, alpha = 1) {
  ctx.fillStyle = css(fill, alpha);
  ctx.fill();
  if (line) {
    ctx.strokeStyle = css(line, alpha);
    ctx.lineWidth = LINE;
    ctx.stroke();
  }
}

export function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
}

export const outline = (c: RGB) => darken(c, 0.5);

export function eyes(ctx: CanvasRenderingContext2D, at: [number, number][], rx: number, ry: number, iris: RGB, p: Pose) {
  const dark = darken(iris, 0.6);
  for (const [x, y] of at) {
    if (p.happy || p.blink || p.sleep) {
      ctx.strokeStyle = css(dark);
      ctx.lineWidth = 0.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (p.happy && !p.sleep) {
        ctx.moveTo(x - rx, y + ry * 0.25);
        ctx.quadraticCurveTo(x, y - ry * 0.9, x + rx, y + ry * 0.25);
      } else {
        ctx.moveTo(x - rx, y);
        ctx.quadraticCurveTo(x, y + ry * 0.5, x + rx, y);
      }
      ctx.stroke();
      continue;
    }
    const wide = p.held ? 1.18 : p.react ? 1.08 : 1;
    ell(ctx, x, y, rx * wide, ry * wide);
    path(ctx, dark);
    ell(ctx, x, y + ry * 0.34, rx * 0.74, ry * 0.52);
    path(ctx, iris);
    ell(ctx, x, y + ry * 0.52, rx * 0.46, ry * 0.24);
    path(ctx, [255, 255, 245], undefined, 0.35);
    ell(ctx, x - rx * 0.28, y - ry * 0.38, rx * 0.5, rx * 0.5);
    path(ctx, [255, 255, 255]);
    ell(ctx, x + rx * 0.32, y + ry * 0.4, rx * 0.22, rx * 0.22);
    path(ctx, [255, 255, 255], undefined, 0.88);
  }
}

export function blush(ctx: CanvasRenderingContext2D, at: [number, number][], size = 1) {
  for (const [x, y] of at) {
    ell(ctx, x, y, 1.6 * size, 0.85 * size);
    path(ctx, rgb(0xff7a9a), undefined, 0.45);
  }
}

export function smile(ctx: CanvasRenderingContext2D, x: number, y: number, c: RGB, open: boolean) {
  ctx.strokeStyle = css(c);
  ctx.lineWidth = 0.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (open) {
    ell(ctx, x, y + 0.3, 0.9, 0.8);
    path(ctx, rgb(0x8a2a3a));
    return;
  }
  ctx.moveTo(x - 0.9, y - 0.2);
  ctx.quadraticCurveTo(x, y + 0.8, x + 0.9, y - 0.2);
  ctx.stroke();
}

export const swing = (p: Pose, offset: number, amp: number) => (p.moving || p.held ? Math.sin(p.phase + offset) * amp : 0);
export const lift = (p: Pose, offset: number, amp: number) => (p.moving ? Math.max(0, Math.sin(p.phase + offset)) * amp : 0);

export function sparkleShape(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.closePath();
}

export const HAIR = [0xf2a0c0, 0xb8a0f0, 0x2a2a3a, 0x8a5a3a, 0xe8e8f4, 0x5ac8c8, 0xf2d27a, 0x4a6ad8, 0xe8604a];
export const IRIS = [0x3a7ae8, 0x9a5ae8, 0xe8a03a, 0x3ab87a, 0xe84a6a, 0x5ab8e8];
export const SKIN = [0xffe6d6, 0xffdcc4, 0xf2c8a8, 0xd8a888];

export function legsOf(ctx: CanvasRenderingContext2D, p: Pose, skin: RGB, shoe: RGB, hipY: number) {
  ctx.lineCap = "round";
  for (const [x, k] of [[-1.2, 0], [1.6, Math.PI]] as const) {
    const dx = swing(p, k, 1.9);
    const up = lift(p, k, 0.9);
    ctx.strokeStyle = css(outline(skin));
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, hipY);
    ctx.lineTo(x + dx, -1 - up);
    ctx.stroke();
    ctx.strokeStyle = css(skin);
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ell(ctx, x + dx + 0.6, -0.9 - up, 1.5, 1);
    path(ctx, shoe, outline(shoe));
  }
}

export function armOf(ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], sleeve: RGB, hand: RGB) {
  ctx.lineCap = "round";
  ctx.strokeStyle = css(outline(sleeve));
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(to[0], to[1]);
  ctx.stroke();
  ctx.strokeStyle = css(sleeve);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ell(ctx, to[0], to[1], 0.95, 0.95);
  path(ctx, hand);
}

export function face(ctx: CanvasRenderingContext2D, c: Look, p: Pose, hy: number) {
  ell(ctx, 0.8, hy, 7, 6.8);
  path(ctx, c.skin, outline(c.skin));
  eyes(ctx, [[2.3, hy + 0.6], [5.9, hy + 0.4]], 1.25, 2, c.iris, p);
  blush(ctx, [[1.3, hy + 3], [6.7, hy + 2.8]], 0.85);
  smile(ctx, 4.3, hy + 3.4, darken(c.skin, 0.55), p.happy || p.held);
}

export function arms(p: Pose, shoulderY: number): [[number, number], [number, number], [number, number], [number, number]] {
  if (p.held || p.happy) return [[-2.4, shoulderY], [-5.2, shoulderY - 4.5], [2.8, shoulderY], [6, shoulderY - 4.8]];
  const a = swing(p, 0, 1.6);
  return [[-2.4, shoulderY], [-2.8 - a, shoulderY + 4.6], [2.8, shoulderY], [3.2 + a, shoulderY + 4.6]];
}

/** Colors as RGB, with the hour's light on them. */
export function lookOf(raw: Record<string, number>, tint: (c: RGB, k?: number) => RGB): Look {
  const look: Look = {};
  for (const key of Object.keys(raw)) look[key] = raw[key] === 0 ? [0, 0, 0] : tint(rgb(raw[key]), 0.42);
  return look;
}

// --- bubbles, treats and sparkles ------------------------------------------------

export type BubbleKind =
  | "heart"
  | "note"
  | "idea"
  | "alert"
  | "question"
  | "sleep"
  | "sparkle"
  | "yum"
  | "dots"
  | "flower"
  | "star"
  | "music"
  | "rain"
  | "sweat"
  | "zap"
  | "tea"
  | "book"
  | "swirl"
  | "moon";

export function drawBubble(ctx: CanvasRenderingContext2D, x: number, y: number, kind: BubbleKind, age: number) {
  const pop = Math.min(1, age / 0.16);
  const scale = 0.6 + 0.4 * pop + Math.sin(Math.min(1, age / 0.3) * Math.PI) * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = pop;
  ctx.beginPath();
  ctx.roundRect(-6, -10, 12, 9.5, 3.5);
  ctx.moveTo(-1.6, -0.6);
  ctx.lineTo(0, 2);
  ctx.lineTo(1.6, -0.6);
  ctx.fillStyle = css([255, 255, 255], 0.96);
  ctx.fill();
  ctx.strokeStyle = css([52, 62, 94], 0.42);
  ctx.lineWidth = 0.65;
  ctx.stroke();
  // Soft upper edge light so bubbles read clearly against both dark and bright skies.
  ctx.strokeStyle = css([255, 255, 255], 0.85);
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(-4, -9.2);
  ctx.lineTo(4, -9.2);
  ctx.stroke();
  const cy = -5.2;
  switch (kind) {
    case "heart":
      ctx.beginPath();
      ctx.moveTo(0, cy + 2.8);
      ctx.bezierCurveTo(-4.4, cy - 0.2, -2.2, cy - 3.8, 0, cy - 1.4);
      ctx.bezierCurveTo(2.2, cy - 3.8, 4.4, cy - 0.2, 0, cy + 2.8);
      path(ctx, rgb(0xff5a7a));
      break;
    case "note":
      ell(ctx, -1.4, cy + 2, 1.5, 1.1, -0.4);
      path(ctx, rgb(0x3a4a7a));
      ctx.fillRect(-0.1, cy - 3, 0.8, 5);
      ctx.beginPath();
      ctx.moveTo(0.6, cy - 3);
      ctx.quadraticCurveTo(3.4, cy - 2, 2.4, cy + 0.4);
      ctx.strokeStyle = css(rgb(0x3a4a7a));
      ctx.lineWidth = 0.8;
      ctx.stroke();
      break;
    case "idea":
      ell(ctx, 0, cy - 0.8, 2.6, 2.6);
      path(ctx, rgb(0xffd23a), rgb(0xc89a1a));
      ctx.fillStyle = css(rgb(0x8a90a0));
      ctx.fillRect(-1.2, cy + 1.6, 2.4, 1.6);
      ctx.strokeStyle = css(rgb(0xffb81a));
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (const a of [-2.4, -1.6, -0.8, 0]) {
        ctx.moveTo(Math.cos(a - 0.4) * 3.6, cy - 0.8 + Math.sin(a - 0.4) * 3.6);
        ctx.lineTo(Math.cos(a - 0.4) * 4.6, cy - 0.8 + Math.sin(a - 0.4) * 4.6);
      }
      ctx.stroke();
      break;
    case "alert":
      ctx.fillStyle = css(rgb(0xe8484a));
      ctx.beginPath();
      ctx.roundRect(-0.9, cy - 3.6, 1.8, 4.6, 0.8);
      ctx.fill();
      ell(ctx, 0, cy + 2.4, 0.95, 0.95);
      path(ctx, rgb(0xe8484a));
      break;
    case "question":
      ctx.strokeStyle = css(rgb(0x4a6ad8));
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, cy - 1.4, 1.9, Math.PI * 1.05, Math.PI * 2.35);
      ctx.lineTo(0, cy + 0.9);
      ctx.stroke();
      ell(ctx, 0, cy + 2.6, 0.8, 0.8);
      path(ctx, rgb(0x4a6ad8));
      break;
    case "sleep":
      ctx.strokeStyle = css(rgb(0x6a7aa8));
      ctx.lineWidth = 0.9;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (const [ox, oy, sz] of [[-2.6, 0.8, 3], [1.2, -1.6, 2.2]] as const) {
        ctx.moveTo(ox, cy + oy - sz / 2);
        ctx.lineTo(ox + sz, cy + oy - sz / 2);
        ctx.lineTo(ox, cy + oy + sz / 2);
        ctx.lineTo(ox + sz, cy + oy + sz / 2);
      }
      ctx.stroke();
      break;
    case "sparkle":
      sparkleShape(ctx, -0.6, cy, 3.4);
      path(ctx, rgb(0xffc83a));
      sparkleShape(ctx, 3, cy - 2.4, 1.5);
      path(ctx, rgb(0x7ad8ff));
      break;
    case "yum":
      ell(ctx, 0, cy + 0.4, 3, 2.6);
      path(ctx, rgb(0xffffff), rgb(0x8a90a0));
      ctx.fillStyle = css(rgb(0x2a3a3a));
      ctx.fillRect(-1.6, cy + 1, 3.2, 2);
      break;
    case "dots":
      for (let k = -1; k <= 1; k++) {
        ell(ctx, k * 2.6, cy, 0.85, 0.85);
        path(ctx, rgb(0x5a6a8a), undefined, 0.4 + 0.6 * Math.max(0, Math.sin(age * 6 - k)));
      }
      break;
    case "flower":
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + age;
        ell(ctx, Math.cos(a) * 1.7, cy + Math.sin(a) * 1.7, 1.3, 1.3);
        path(ctx, rgb(0xff8ab4));
      }
      ell(ctx, 0, cy, 1.1, 1.1);
      path(ctx, rgb(0xffd23a));
      break;
    case "star":
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k / 10) * TAU;
        const rad = k % 2 ? 1.5 : 3.6;
        ctx.lineTo(Math.cos(a) * rad, cy + 0.3 + Math.sin(a) * rad);
      }
      ctx.closePath();
      path(ctx, rgb(0xffc83a), rgb(0xd89a1a));
      break;
    case "music":
      for (const [nx, ny] of [[-2.2, 1.6], [1.8, 0.8]] as const) {
        ell(ctx, nx, cy + ny, 1.2, 0.9, -0.4);
        path(ctx, rgb(0x8a4ad8));
        ctx.fillRect(nx + 0.7, cy + ny - 4, 0.7, 4);
      }
      ctx.fillStyle = css(rgb(0x8a4ad8));
      ctx.beginPath();
      ctx.moveTo(-1.5, cy - 2.4);
      ctx.lineTo(2.5, cy - 3.2);
      ctx.lineTo(2.5, cy - 2.2);
      ctx.lineTo(-1.5, cy - 1.4);
      ctx.closePath();
      ctx.fill();
      break;
    case "rain":
      ell(ctx, 0, cy - 1.6, 3.4, 1.8);
      path(ctx, rgb(0x9aaac8));
      ctx.strokeStyle = css(rgb(0x4a8ae8));
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let k = -1; k <= 1; k++) {
        const dy = ((age * 6 + k + 3) % 1.5) * 1.2;
        ctx.moveTo(k * 1.8, cy + 0.6 + dy);
        ctx.lineTo(k * 1.8 - 0.4, cy + 1.8 + dy);
      }
      ctx.stroke();
      break;
    case "sweat":
      ctx.beginPath();
      ctx.moveTo(0.4, cy - 3.6);
      ctx.quadraticCurveTo(2.8, cy + 0.2, 0.6, cy + 2);
      ctx.quadraticCurveTo(-1.8, cy + 0.6, 0.4, cy - 3.6);
      path(ctx, rgb(0x7ac8ff), rgb(0x3a8ad8));
      break;
    case "zap":
      ctx.beginPath();
      ctx.moveTo(0.8, cy - 3.8);
      ctx.lineTo(-2, cy + 0.4);
      ctx.lineTo(0, cy + 0.4);
      ctx.lineTo(-0.8, cy + 3.4);
      ctx.lineTo(2.2, cy - 0.8);
      ctx.lineTo(0.2, cy - 0.8);
      ctx.closePath();
      path(ctx, rgb(0xffd23a), rgb(0xc8901a));
      break;
    case "tea":
      ctx.beginPath();
      ctx.moveTo(-2.8, cy - 1);
      ctx.lineTo(2.2, cy - 1);
      ctx.quadraticCurveTo(2, cy + 2.6, -0.3, cy + 2.6);
      ctx.quadraticCurveTo(-2.6, cy + 2.6, -2.8, cy - 1);
      path(ctx, rgb(0x9ad8a0), rgb(0x4a8a5a));
      ctx.strokeStyle = css(rgb(0x4a8a5a));
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(2.6, cy + 0.6, 0.9, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.strokeStyle = css(rgb(0xa0a8b8), 0.7);
      ctx.beginPath();
      ctx.moveTo(-0.8, cy - 1.6);
      ctx.quadraticCurveTo(-1.6 + Math.sin(age * 4) * 0.4, cy - 2.6, -0.6, cy - 3.6);
      ctx.stroke();
      break;
    case "book":
      ctx.beginPath();
      ctx.moveTo(0, cy - 2);
      ctx.quadraticCurveTo(-2, cy - 3, -3.6, cy - 2.2);
      ctx.lineTo(-3.6, cy + 2.4);
      ctx.quadraticCurveTo(-2, cy + 1.6, 0, cy + 2.6);
      ctx.quadraticCurveTo(2, cy + 1.6, 3.6, cy + 2.4);
      ctx.lineTo(3.6, cy - 2.2);
      ctx.quadraticCurveTo(2, cy - 3, 0, cy - 2);
      ctx.closePath();
      path(ctx, rgb(0xfff4dc), rgb(0xb8743a));
      ctx.strokeStyle = css(rgb(0xb8743a));
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      ctx.moveTo(0, cy - 2);
      ctx.lineTo(0, cy + 2.6);
      ctx.stroke();
      break;
    case "swirl":
      ctx.strokeStyle = css(rgb(0x7a6ad8));
      ctx.lineWidth = 0.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const a = age * 5 + k * 0.5;
        const rad = 0.3 + k * 0.13;
        ctx.lineTo(Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      ctx.stroke();
      break;
    case "moon":
      ell(ctx, 0, cy, 3.2, 3.2);
      path(ctx, rgb(0xffe27a));
      ell(ctx, 1.4, cy - 1, 2.7, 2.7);
      path(ctx, [255, 255, 255]);
      break;
  }
  ctx.restore();
}

export type TreatKind = "onigiri" | "dango" | "berry" | "taiyaki" | "icecream" | "peach" | "melonpan" | "cookie" | "boba" | "popsicle" | "apple" | "cupcake";
export const TREATS: readonly TreatKind[] = ["onigiri", "dango", "berry", "taiyaki", "icecream", "peach", "melonpan", "cookie", "boba", "popsicle", "apple", "cupcake"];
/** Cold treats; a snowy place leaves them out. */
export const COLD_TREATS: readonly TreatKind[] = ["icecream", "popsicle", "boba"];

export function drawTreat(ctx: CanvasRenderingContext2D, x: number, y: number, kind: TreatKind, left: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.max(0.2, left);
  const s = 0.55 + 0.45 * left;
  ctx.scale(s, s);
  ell(ctx, 0, 0.3, 3.6, 1);
  path(ctx, [0, 0, 0], undefined, 0.18);
  switch (kind) {
    case "onigiri":
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.quadraticCurveTo(4.6, 0, 3.4, 0);
      ctx.lineTo(-3.4, 0);
      ctx.quadraticCurveTo(-4.6, 0, 0, -6);
      ctx.closePath();
      path(ctx, rgb(0xffffff), rgb(0x9aa0b0));
      ctx.fillStyle = css(rgb(0x1f2f2a));
      ctx.fillRect(-1.6, -2.4, 3.2, 2.4);
      break;
    case "dango":
      ctx.strokeStyle = css(rgb(0xb88a5a));
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-3.6, 0);
      ctx.lineTo(3.4, -7);
      ctx.stroke();
      [[0x9ad870, -1.8, -1.8], [0xffffff, 0, -3.6], [0xffa8c0, 1.8, -5.4]].forEach(([c, dx, dy]) => {
        ell(ctx, dx, dy, 1.6, 1.6);
        path(ctx, rgb(c), darken(rgb(c), 0.35));
      });
      break;
    case "berry":
      ctx.beginPath();
      ctx.moveTo(0, -0.2);
      ctx.bezierCurveTo(-3.6, -2, -3, -5.6, 0, -5.2);
      ctx.bezierCurveTo(3, -5.6, 3.6, -2, 0, -0.2);
      path(ctx, rgb(0xe8384a), rgb(0x8a1a2a));
      ell(ctx, 0, -5.4, 1.8, 0.8);
      path(ctx, rgb(0x4caa4a));
      ctx.fillStyle = css(rgb(0xffe8a0));
      for (const [dx, dy] of [[-1, -3.4], [1, -3.2], [0, -1.8], [-1.6, -2.2], [1.6, -2]]) ctx.fillRect(dx - 0.2, dy - 0.2, 0.4, 0.4);
      break;
    case "taiyaki":
      ctx.beginPath();
      ctx.moveTo(-4, -2.4);
      ctx.quadraticCurveTo(-1, -5.6, 2.4, -3);
      ctx.lineTo(4.6, -5);
      ctx.lineTo(4.4, -0.4);
      ctx.lineTo(2.4, -2);
      ctx.quadraticCurveTo(-1, 0.6, -4, -2.4);
      ctx.closePath();
      path(ctx, rgb(0xe0a050), rgb(0x8a5a20));
      ell(ctx, -2.4, -2.8, 0.45, 0.45);
      path(ctx, rgb(0x3a2a1a));
      break;
    case "icecream":
      ctx.beginPath();
      ctx.moveTo(-2.2, -3.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(2.2, -3.4);
      ctx.closePath();
      path(ctx, rgb(0xe8b878), rgb(0x9a6a2a));
      ell(ctx, 0, -4.6, 2.6, 2.2);
      path(ctx, rgb(0xffc8dc), rgb(0xc87a9a));
      ell(ctx, 0.4, -6.6, 1.9, 1.6);
      path(ctx, rgb(0xfff4e0), rgb(0xb8a080));
      break;
    case "peach":
      ell(ctx, 0, -2.8, 3, 2.8);
      path(ctx, rgb(0xffb8a0), rgb(0xd8705a));
      ell(ctx, 0.9, -3.4, 1.2, 1.4);
      path(ctx, rgb(0xffe0c8), undefined, 0.8);
      ell(ctx, -1.2, -5.8, 1.7, 0.8, -0.5);
      path(ctx, rgb(0x6ab85a));
      break;
    case "melonpan":
      ell(ctx, 0, -2.4, 3.6, 2.6);
      path(ctx, rgb(0xf2c870), rgb(0xa8782a));
      ctx.strokeStyle = css(rgb(0xc8984a));
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      for (const d of [-1.6, 0, 1.6]) {
        ctx.moveTo(d - 1.2, -4.2);
        ctx.lineTo(d + 1.2, -0.8);
        ctx.moveTo(d + 1.2, -4.2);
        ctx.lineTo(d - 1.2, -0.8);
      }
      ctx.stroke();
      break;
    case "cookie":
      ell(ctx, 0, -2.4, 3, 2.4);
      path(ctx, rgb(0xd8a060), rgb(0x8a5a2a));
      ctx.fillStyle = css(rgb(0x4a2a1a));
      for (const [dx, dy] of [[-1.2, -3], [0.8, -1.6], [1.2, -3.4], [-0.6, -1.2]]) ctx.fillRect(dx - 0.35, dy - 0.35, 0.7, 0.7);
      break;
    case "boba":
      ctx.beginPath();
      ctx.moveTo(-2.4, -6);
      ctx.lineTo(2.4, -6);
      ctx.lineTo(1.8, 0);
      ctx.lineTo(-1.8, 0);
      ctx.closePath();
      path(ctx, rgb(0xe8d0b0), rgb(0x9a7a5a));
      ctx.fillStyle = css(rgb(0x3a2a2a));
      for (const [dx, dy] of [[-1, -1], [0.4, -1.4], [1, -0.8], [-0.2, -2.2]]) {
        ctx.beginPath();
        ctx.arc(dx, dy, 0.45, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = css(rgb(0xff6a9a));
      ctx.fillRect(0.4, -8.6, 0.7, 3.2);
      break;
    case "popsicle":
      ctx.fillStyle = css(rgb(0xd8b080));
      ctx.fillRect(-0.4, -2, 0.8, 2.2);
      ctx.beginPath();
      ctx.roundRect(-1.9, -7.6, 3.8, 5.8, 1.6);
      path(ctx, rgb(0x8ad8ff), rgb(0x3a8ac8));
      ctx.beginPath();
      ctx.roundRect(-1.9, -7.6, 3.8, 2.4, 1.6);
      path(ctx, rgb(0xff8ab0));
      break;
    case "apple":
      ell(ctx, 0, -2.8, 3, 2.8);
      path(ctx, rgb(0xe8484a), rgb(0x8a1a2a));
      ctx.fillStyle = css(rgb(0x5a3a1a));
      ctx.fillRect(-0.3, -6.4, 0.6, 1.6);
      ell(ctx, 1.2, -6, 1.3, 0.6, -0.4);
      path(ctx, rgb(0x6ab85a));
      ell(ctx, -1, -3.6, 0.8, 1.1, 0.3);
      path(ctx, [255, 255, 255], undefined, 0.5);
      break;
    case "cupcake":
      ctx.beginPath();
      ctx.moveTo(-2.6, -3);
      ctx.lineTo(2.6, -3);
      ctx.lineTo(1.8, 0);
      ctx.lineTo(-1.8, 0);
      ctx.closePath();
      path(ctx, rgb(0x8ac8f0), rgb(0x3a7aa8));
      ell(ctx, 0, -4, 3, 2);
      path(ctx, rgb(0xfff0f4), rgb(0xd8a0b0));
      ell(ctx, 0, -6.2, 0.9, 0.9);
      path(ctx, rgb(0xe8384a));
      break;
  }
  ctx.restore();
}

export function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, hue: number, alpha: number) {
  sparkleShape(ctx, x, y, size);
  ctx.fillStyle = css(hsl(hue, 0.9, 0.75), alpha);
  ctx.fill();
}
