// What moves on its own in every scene: drifting petals, leaves, snow and
// sparks, twinkling stars, glints on water, lamps and the lighthouse beam.

import { type RGB, TAU, css, lighten, rgb } from "./color";
import { pick, range, rand } from "./rng";
import type { Drift, LayerName, Scene } from "./world";

type Mote = { x: number; y: number; vx: number; vy: number; rot: number; spin: number; size: number; phase: number; color: RGB };

const DRIFT_COLORS: Record<Drift, number[]> = {
  petals: [0xf8c4d6, 0xffdbe6, 0xf2a6c2],
  leaves: [0x7cbc5a, 0x9ccc62, 0x5a9a48],
  maple: [0xd8442a, 0xf08a2a, 0xf2c03a],
  snow: [0xffffff],
  fireflies: [0xe8ff9a],
  motes: [0xfff6c8, 0xc8ecff],
  seeds: [0xffffff],
  bamboo: [0x8ac85a, 0xa8d870, 0x6aa848],
  lavender: [0xa88ae0, 0xc0a8f0, 0x8a6ac8],
  sand: [0xf0d8a8, 0xe8c890, 0xfff0d0],
  spores: [0x9af0e0, 0xc8a0ff, 0x8ad8ff],
  ginkgo: [0xf8d040, 0xf0c030, 0xffe070],
  embers: [0xffa040, 0xff7a30, 0xffd070],
  bubbles: [0xe8f8ff],
  none: [0xffffff],
};

/** Drift that glows by itself rather than taking the hour's light. */
const GLOWS: readonly Drift[] = ["fireflies", "motes", "spores", "embers", "bubbles"];

const COUNT: Partial<Record<Drift, number>> = { snow: 34, fireflies: 14, sand: 26, spores: 16, embers: 14, bubbles: 10, lavender: 20 };

export class Drifter {
  motes: Mote[] = [];
  constructor(private scene: Scene) {
    const count = scene.drift === "none" ? 0 : COUNT[scene.drift] ?? 18;
    for (let i = 0; i < count; i++) this.motes.push(this.spawn(true));
  }

  spawn(anywhere: boolean): Mote {
    const s = this.scene;
    const kind = s.drift;
    const color = s.tint(rgb(pick(rand, DRIFT_COLORS[kind])), GLOWS.includes(kind) ? 0 : 0.4);
    const m: Mote = { x: rand() * s.W, y: rand() * s.H, vx: 0, vy: 0, rot: rand() * TAU, spin: range(rand, -2, 2), size: 1, phase: rand() * TAU, color };
    const fromSide = () => (s.wind < 0 ? s.W + 4 : -4);
    switch (kind) {
      case "petals":
      case "leaves":
      case "maple":
      case "bamboo":
      case "ginkgo":
        m.vx = range(rand, 4, 10) * s.u * (s.wind < 0 ? -1 : 1);
        m.vy = range(rand, 5, 10) * s.u;
        m.size = range(rand, 1.1, 1.9) * (kind === "maple" || kind === "ginkgo" ? 1.3 : 1);
        if (!anywhere) rand() < 0.5 ? (m.x = fromSide()) : (m.y = -4);
        break;
      case "lavender":
        m.vx = range(rand, 3, 7) * s.u * (s.wind < 0 ? -1 : 1);
        m.vy = range(rand, 1, 4) * s.u;
        m.size = range(rand, 0.6, 1);
        m.y = range(rand, s.horizon, s.H);
        if (!anywhere) m.x = fromSide();
        break;
      case "snow":
        m.vx = range(rand, -2, 2);
        m.vy = range(rand, 6, 13) * s.u;
        m.size = range(rand, 0.5, 1.4);
        if (!anywhere) m.y = -3;
        break;
      case "fireflies":
        m.y = range(rand, s.horizon - 10, s.H - 4);
        m.vx = range(rand, -3, 3);
        m.vy = range(rand, -2, 2);
        m.size = range(rand, 0.8, 1.3);
        break;
      case "motes":
        m.vx = range(rand, -1.5, 1.5);
        m.vy = -range(rand, 2, 5) * s.u;
        m.size = range(rand, 0.5, 1.1);
        if (!anywhere) m.y = s.H + 2;
        break;
      case "spores":
        m.vx = range(rand, -1, 1);
        m.vy = -range(rand, 1, 3) * s.u;
        m.size = range(rand, 0.7, 1.4);
        m.y = range(rand, s.horizon, s.H);
        if (!anywhere) m.y = s.H + 2;
        break;
      case "embers":
        m.vx = range(rand, -2, 2);
        m.vy = -range(rand, 6, 12) * s.u;
        m.size = range(rand, 0.5, 1);
        if (!anywhere) m.y = s.H + 2;
        break;
      case "bubbles":
        m.vx = range(rand, -1, 1);
        m.vy = -range(rand, 4, 8) * s.u;
        m.size = range(rand, 1.2, 2.6);
        if (!anywhere) m.y = s.H + 4;
        break;
      case "sand":
        m.vx = range(rand, 18, 30) * s.u * (s.wind < 0 ? -1 : 1);
        m.vy = range(rand, -1, 1);
        m.size = range(rand, 0.4, 0.8);
        m.y = range(rand, s.groundTop - 10 * s.u, s.H);
        if (!anywhere) m.x = fromSide();
        break;
      case "seeds":
        m.vx = range(rand, 5, 9) * s.u * (s.wind < 0 ? -1 : 1);
        m.vy = -range(rand, 0.5, 2.5);
        m.size = range(rand, 0.8, 1.2);
        if (!anywhere) m.x = fromSide();
        break;
      case "none":
        break;
    }
    return m;
  }

  /** `gust` adds sideways push for a moment, as a tap in the sky or a surprise does. */
  update(dt: number, t: number, gust: number) {
    const s = this.scene;
    const wind = gust + s.wind * 0.6;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const sway = Math.sin(t * 1.6 + m.phase);
      if (s.drift === "fireflies" || s.drift === "spores") {
        m.vx += range(rand, -6, 6) * dt;
        m.vy += range(rand, -6, 6) * dt * (s.drift === "spores" ? 0.4 : 1);
        m.vx *= 0.98;
        m.vy *= 0.98;
        if (s.drift === "spores") m.vy = Math.min(m.vy, -0.5 * s.u);
      }
      m.x += (m.vx + sway * (s.drift === "sand" ? 1 : 4) + wind) * dt;
      m.y += m.vy * dt;
      m.rot += m.spin * dt;
      const out = m.x > s.W + 8 || m.x < -10 || m.y > s.H + 6 || m.y < -8;
      if (out) {
        if (s.drift === "fireflies") {
          m.x = rand() * s.W;
          m.y = range(rand, s.horizon, s.H - 4);
        } else this.motes[i] = this.spawn(false);
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, t: number) {
    const kind = this.scene.drift;
    for (const m of this.motes) {
      switch (kind) {
        case "petals":
        case "leaves":
        case "maple":
        case "bamboo":
        case "ginkgo":
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(m.rot);
          ctx.scale(1, 0.55 + 0.45 * Math.sin(m.rot * 2));
          ctx.fillStyle = css(m.color, 0.92);
          ctx.beginPath();
          if (kind === "maple") {
            for (let k = 0; k < 5; k++) {
              const a = (k / 5) * TAU;
              ctx.lineTo(Math.cos(a) * m.size * 1.6, Math.sin(a) * m.size * 1.6);
              ctx.lineTo(Math.cos(a + 0.6) * m.size * 0.6, Math.sin(a + 0.6) * m.size * 0.6);
            }
            ctx.closePath();
          } else if (kind === "ginkgo") {
            ctx.moveTo(0, m.size * 0.6);
            ctx.arc(0, m.size * 0.6, m.size * 1.7, -Math.PI * 0.85, -Math.PI * 0.15);
            ctx.closePath();
          } else if (kind === "bamboo") ctx.ellipse(0, 0, m.size * 2.4, m.size * 0.5, 0, 0, TAU);
          else ctx.ellipse(0, 0, m.size * 1.5, m.size * 0.85, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = css(lighten(m.color, 0.35), 0.45);
          ctx.beginPath();
          ctx.arc(-m.size * 0.35, -m.size * 0.18, m.size * 0.32, 0, TAU);
          ctx.fill();
          ctx.restore();
          break;
        case "lavender":
          ctx.fillStyle = css(m.color, 0.85);
          ctx.beginPath();
          ctx.ellipse(m.x, m.y, m.size, m.size * 0.6, m.rot, 0, TAU);
          ctx.fill();
          break;
        case "snow":
          ctx.fillStyle = css(m.color, 0.85);
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size, 0, TAU);
          ctx.fill();
          break;
        case "sand":
          ctx.fillStyle = css(m.color, 0.6);
          ctx.fillRect(m.x, m.y, m.size * 2.4, m.size * 0.6);
          break;
        case "fireflies":
        case "spores":
        case "embers": {
          const speed = kind === "embers" ? 9 : 2.2;
          const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * speed + m.phase));
          const rad = (kind === "embers" ? 3 : 5) * m.size;
          const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, rad);
          g.addColorStop(0, css(m.color, 0.7 * a));
          g.addColorStop(1, css(m.color, 0));
          ctx.fillStyle = g;
          ctx.fillRect(m.x - rad, m.y - rad, rad * 2, rad * 2);
          ctx.fillStyle = css(lighten(m.color, 0.3), a);
          ctx.fillRect(m.x - 0.6, m.y - 0.6, 1.2, 1.2);
          break;
        }
        case "motes": {
          const a = 0.3 + 0.7 * Math.abs(Math.sin(t * 2 + m.phase));
          ctx.fillStyle = css(m.color, a);
          ctx.fillRect(m.x - m.size / 2, m.y - m.size * 1.5, m.size, m.size * 3);
          ctx.fillRect(m.x - m.size * 1.5, m.y - m.size / 2, m.size * 3, m.size);
          break;
        }
        case "bubbles": {
          const wob = 1 + Math.sin(t * 4 + m.phase) * 0.08;
          ctx.strokeStyle = css(m.color, 0.55);
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.ellipse(m.x, m.y, m.size * wob, m.size / wob, 0, 0, TAU);
          ctx.stroke();
          ctx.fillStyle = css(m.color, 0.12);
          ctx.fill();
          ctx.fillStyle = css([255, 255, 255], 0.8);
          ctx.fillRect(m.x - m.size * 0.45, m.y - m.size * 0.5, 0.7, 0.7);
          break;
        }
        case "seeds":
          ctx.strokeStyle = css(m.color, 0.8);
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          for (let k = 0; k < 5; k++) {
            const a = -Math.PI / 2 + (k - 2) * 0.45;
            ctx.moveTo(m.x, m.y);
            ctx.lineTo(m.x + Math.cos(a) * 2.2 * m.size, m.y + Math.sin(a) * 2.2 * m.size);
          }
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x, m.y + 1.8);
          ctx.stroke();
          break;
        case "none":
          break;
      }
    }
  }
}

/** Stars that twinkle, on the sky. */
export function drawTwinkles(ctx: CanvasRenderingContext2D, s: Scene, t: number, boost = 0) {
  for (const tw of s.twinkles) {
    const a = Math.min(1, 0.5 + 0.5 * Math.sin(t * 1.7 + tw.phase) + boost);
    const vis = a * Math.min(1, s.light.stars);
    ctx.fillStyle = css([255, 255, 245], vis);
    const size = tw.r * (0.6 + a * 0.6) * (1 + boost);
    ctx.fillRect(tw.x - size, tw.y - 0.25, size * 2, 0.5);
    ctx.fillRect(tw.x - 0.25, tw.y - size, 0.5, size * 2);
    ctx.fillStyle = css([255, 250, 224], vis * 0.75);
    ctx.beginPath();
    ctx.arc(tw.x, tw.y, Math.max(0.35, size * 0.26), 0, TAU);
    ctx.fill();
  }
}

/** Glints on water, lamps and lanterns, and the lighthouse beam that belong to one depth layer. */
export function drawLayerLights(ctx: CanvasRenderingContext2D, s: Scene, t: number, layer: LayerName) {
  for (const g of s.glints) {
    if ((g.layer ?? "far") !== layer) continue;
    const a = Math.max(0, Math.sin(t * 1.3 + g.phase));
    if (a < 0.05) continue;
    ctx.fillStyle = css(lighten(s.light.glow, 0.4), a * 0.7);
    ctx.fillRect(g.x - (g.w * a) / 2, g.y, g.w * a, 0.7);
  }
  for (const lamp of s.lamps) {
    if ((lamp.layer ?? "near") !== layer || !lamp.on) continue;
    if (lamp.blink) {
      const on = Math.sin(t * 2.4 + lamp.phase) > 0.55;
      if (!on) continue;
      const g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, 4);
      g.addColorStop(0, css(lamp.color, 0.9));
      g.addColorStop(1, css(lamp.color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(lamp.x - 4, lamp.y - 4, 8, 8);
    } else {
      const a = 0.12 + 0.1 * Math.sin(t * 3.1 + lamp.phase) + 0.05 * Math.sin(t * 7.3 + lamp.phase);
      const rad = lamp.size * 3.2;
      const g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, rad);
      g.addColorStop(0, css(lamp.color, a));
      g.addColorStop(1, css(lamp.color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(lamp.x - rad, lamp.y - rad, rad * 2, rad * 2);
    }
  }
  if (s.beacon && layer === "mid") {
    // The lamp turns: seen from the side, its beam swings out, shortens toward us, and swings back.
    const sweep = Math.cos(t * 0.7);
    const len = s.W * 0.75 * Math.abs(sweep);
    if (len > 4) {
      const dir = sweep >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(s.beacon.x, s.beacon.y);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, len);
      g.addColorStop(0, css(rgb(0xfff4c0), 0.42));
      g.addColorStop(1, css(rgb(0xfff4c0), 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -0.6);
      ctx.lineTo(dir * len, -len * 0.09);
      ctx.lineTo(dir * len, len * 0.11);
      ctx.lineTo(0, 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const glow = ctx.createRadialGradient(s.beacon.x, s.beacon.y, 0, s.beacon.x, s.beacon.y, 6);
    glow.addColorStop(0, css(rgb(0xfff4c0), 0.9));
    glow.addColorStop(1, css(rgb(0xfff4c0), 0));
    ctx.fillStyle = glow;
    ctx.fillRect(s.beacon.x - 6, s.beacon.y - 6, 12, 12);
  }
}
