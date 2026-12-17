// The weather as it moves: rain and its splashes, lightning, big snowflakes,
// fog banks between the depth layers, the aurora, heat haze and wind.

import { type RGB, TAU, css, lighten, mix, rgb } from "./color";
import { saveClipAbove } from "./paint-kit";
import { chance, range, rand } from "./rng";
import type { Scene } from "./world";

type Drop = { x: number; y: number; v: number; len: number; floor: number };
type Ring = { x: number; y: number; age: number; life: number; size: number };
type Bank = { x: number; y: number; w: number; h: number; speed: number; alpha: number; depth: "far" | "mid" | "front" };
type Flake = { x: number; y: number; v: number; size: number; phase: number };
type Streak = { x: number; y: number; len: number; age: number; life: number; v: number; curl: number };
type Bolt = { points: [number, number][]; age: number };

export class WeatherFx {
  /** A lightning flash, 0 to 1, fading. */
  flash = 0;
  /** Set when thunder rolls; the engine shakes the view and clears it. */
  thunder = 0;

  private drops: Drop[] = [];
  private rings: Ring[] = [];
  private banks: Bank[] = [];
  private flakes: Flake[] = [];
  private streaks: Streak[] = [];
  private bolt: Bolt | null = null;
  private nextStrike = range(rand, 4, 9);
  private nextStreak = range(rand, 1, 3);
  private showerLeft = 0;
  private auroraBoost = 0;
  private blob: HTMLCanvasElement;
  private auroraPhase = rand() * TAU;
  private fogColor: RGB;

  constructor(private scene: Scene) {
    const s = scene;
    const fogColor: RGB = (this.fogColor = s.light.dark ? mix(s.light.horizon, rgb(0x8a96b8), 0.5) : lighten(mix(s.light.horizon, rgb(0xe8eef4), 0.5), 0.2));
    this.blob = document.createElement("canvas");
    scene.sprites.push(this.blob);
    this.blob.width = 128;
    this.blob.height = 64;
    const b = this.blob.getContext("2d") as CanvasRenderingContext2D;
    b.translate(64, 32);
    b.scale(2, 1);
    const g = b.createRadialGradient(0, 0, 0, 0, 0, 32);
    g.addColorStop(0, css(fogColor, 1));
    g.addColorStop(0.55, css(fogColor, 0.55));
    g.addColorStop(1, css(fogColor, 0));
    b.fillStyle = g;
    b.fillRect(-32, -32, 64, 64);

    const fog = s.wx.fog;
    if (fog > 0) {
      const n = Math.round(4 + fog * 10);
      for (let i = 0; i < n; i++) {
        const depth = i % 3 === 0 ? "far" : i % 3 === 1 ? "mid" : "front";
        const y = depth === "far" ? range(rand, s.horizon - 8 * s.u, s.horizon + 6 * s.u) : depth === "mid" ? range(rand, s.horizon, s.groundTop) : range(rand, s.groundTop, s.H);
        this.banks.push({ x: rand() * s.W, y, w: range(rand, 0.5, 1.1) * s.W, h: range(rand, 10, 22) * s.u, speed: range(rand, 1, 3) * s.u * Math.sign(s.wind || 1), alpha: range(rand, 0.25, 0.5) * (depth === "front" ? 0.6 : 1), depth });
      }
    }
    if (s.wx.precip === "snow") {
      for (let i = 0; i < 9; i++) this.flakes.push({ x: rand() * s.W, y: rand() * s.H, v: range(rand, 10, 18) * s.u, size: range(rand, 1.6, 3.2) * s.u, phase: rand() * TAU });
    }
    for (let i = 0; i < this.dropCount(); i++) this.drops.push(this.newDrop(true));
  }

  /** Whether rain is falling now, from the weather or a passing shower. */
  get raining() {
    const p = this.scene.wx.precip;
    return p === "rain" || p === "drizzle" || p === "storm" || this.showerLeft > 0;
  }

  get aurora() {
    return this.scene.weather === "aurora";
  }

  shower(seconds: number) {
    this.showerLeft = Math.max(this.showerLeft, seconds);
  }

  /** A lightning strike now, at x or anywhere. */
  strike(x?: number) {
    const s = this.scene;
    const x0 = x ?? range(rand, s.W * 0.1, s.W * 0.9);
    const points: [number, number][] = [];
    let px = x0 + range(rand, -10, 10) * s.u;
    const bottom = chance(rand, 0.5) ? s.horizon : s.y(0.68);
    const steps = 9;
    for (let i = 0; i <= steps; i++) {
      const y = Math.max(0, s.y(0.04)) + ((bottom - Math.max(0, s.y(0.04))) * i) / steps;
      points.push([px, y]);
      px += range(rand, -6, 6) * s.u;
    }
    this.bolt = { points, age: 0 };
    this.flash = 1;
    this.thunder = 1;
  }

  /** The aurora brightens and ripples where the captain touched it. */
  ripple() {
    this.auroraBoost = 1;
  }

  hitAurora(_x: number, y: number) {
    return this.aurora && y < this.scene.horizon * 0.7;
  }

  private dropCount() {
    const p = this.scene.wx.precip;
    return p === "storm" ? 150 : p === "rain" ? 100 : p === "drizzle" ? 46 : 0;
  }

  private newDrop(anywhere: boolean): Drop {
    const s = this.scene;
    const p = s.wx.precip;
    const light = p === "drizzle" || (p !== "rain" && p !== "storm");
    return {
      x: range(rand, -20, s.W + 20),
      y: anywhere ? rand() * s.H : range(rand, -20, -2),
      v: (light ? range(rand, 90, 120) : range(rand, 150, 190)) * s.u,
      len: (light ? range(rand, 2, 3.4) : range(rand, 4, 7)) * s.u,
      floor: range(rand, s.groundTop + 2, s.H + 4),
    };
  }

  update(dt: number, t: number, gust: number) {
    const s = this.scene;
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.auroraBoost = Math.max(0, this.auroraBoost - dt * 0.5);
    if (this.bolt) {
      this.bolt.age += dt;
      if (this.bolt.age > 0.35) this.bolt = null;
    }
    if (this.showerLeft > 0) {
      this.showerLeft -= dt;
      while (this.drops.length < 60 && this.showerLeft > 0) this.drops.push(this.newDrop(false));
    }
    const want = this.showerLeft > 0 ? Math.max(60, this.dropCount()) : this.dropCount();
    const slant = (s.wind + gust) * 0.9;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.y += d.v * dt;
      d.x += slant * dt;
      if (d.y >= d.floor) {
        if (d.floor < s.H && this.rings.length < 40 && chance(rand, 0.5)) this.rings.push({ x: d.x, y: d.floor, age: 0, life: range(rand, 0.35, 0.6), size: range(rand, 1.6, 3) * s.u * (0.6 + (0.4 * (d.floor - s.groundTop)) / Math.max(1, s.H - s.groundTop)) });
        if (this.drops.length > want) this.drops.splice(i, 1);
        else this.drops[i] = this.newDrop(false);
      }
    }
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.life);

    if (s.wx.precip === "storm") {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.nextStrike = range(rand, 6, 15);
        this.strike();
      }
    }
    for (const b of this.banks) {
      b.x += (b.speed + gust * 0.1) * dt;
      if (b.x > s.W + b.w / 2) b.x = -b.w / 2;
      if (b.x < -b.w / 2) b.x = s.W + b.w / 2;
    }
    for (const f of this.flakes) {
      f.y += f.v * dt;
      f.x += (Math.sin(t * 0.9 + f.phase) * 6 * s.u + s.wind + gust) * dt;
      if (f.y > s.H + 6) {
        f.y = -6;
        f.x = rand() * s.W;
      }
      if (f.x > s.W + 6) f.x = -6;
      if (f.x < -6) f.x = s.W + 6;
    }
    if (s.weather === "windy" || Math.abs(gust) > 8 * s.u) {
      this.nextStreak -= dt;
      if (this.nextStreak <= 0) {
        this.nextStreak = range(rand, 0.6, 2.2);
        const dir = Math.sign(s.wind + gust || 1);
        this.streaks.push({ x: dir > 0 ? -30 * s.u : s.W + 30 * s.u, y: range(rand, s.H * 0.1, s.H * 0.9), len: range(rand, 20, 40) * s.u, age: 0, life: range(rand, 1, 1.8), v: dir * range(rand, 110, 170) * s.u, curl: range(rand, -1, 1) });
      }
    }
    for (const k of this.streaks) {
      k.age += dt;
      k.x += k.v * dt;
    }
    this.streaks = this.streaks.filter((k) => k.age < k.life);
  }

  /** On the sky, before the clouds: the aurora and the lightning bolt. */
  drawSky(ctx: CanvasRenderingContext2D, t: number) {
    const s = this.scene;
    if (this.aurora) this.drawAurora(ctx, t);
    if (s.weather === "haze") {
      const g = ctx.createLinearGradient(0, s.horizon - 20 * s.u, 0, s.horizon + 4);
      g.addColorStop(0, css(rgb(0xffe8c0), 0));
      g.addColorStop(1, css(rgb(0xffe8c0), 0.22 + 0.04 * Math.sin(t * 0.8)));
      ctx.fillStyle = g;
      ctx.fillRect(0, s.horizon - 20 * s.u, s.W, 24 * s.u);
    }
    if (this.bolt) {
      const a = 1 - this.bolt.age / 0.35;
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      for (const [width, alpha] of [[5, 0.18], [2.4, 0.45], [1, 1]] as const) {
        ctx.strokeStyle = css(rgb(0xf4f2ff), alpha * a);
        ctx.lineWidth = width * s.u * 0.6;
        ctx.beginPath();
        this.bolt.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawAurora(ctx: CanvasRenderingContext2D, t: number) {
    const s = this.scene;
    const boost = this.auroraBoost;
    const top = Math.max(s.H * 0.02, s.y(0.02));
    const ribbons: [number, number, RGB, RGB][] = [
      [0.12, 0.9, rgb(0x5affb0), rgb(0x8a5aff)],
      [0.24, 1.3, rgb(0x7affd8), rgb(0x5a8aff)],
      [0.06, 0.7, rgb(0xb0ff8a), rgb(0xff6ad8)],
    ];
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ribbons.forEach(([yf, freq, low, high], k) => {
      const base = top + (s.horizon - top) * yf;
      const tall = (s.horizon - top) * (0.32 + 0.1 * k);
      const step = 4;
      for (let x = -step; x < s.W + step; x += step) {
        const wave = Math.sin(x * 0.012 * freq + t * 0.35 + this.auroraPhase + k) * 10 * s.u + Math.sin(x * 0.031 + t * 0.6 + k * 2) * 4 * s.u;
        const y = base + wave;
        const flicker = 0.5 + 0.5 * Math.sin(x * 0.05 + t * (1.2 + k * 0.3) + k);
        const a = (0.06 + 0.07 * flicker) * (1 + boost * 1.5);
        const g = ctx.createLinearGradient(0, y - tall, 0, y);
        g.addColorStop(0, css(high, 0));
        g.addColorStop(0.6, css(mix(high, low, 0.5), a * 0.6));
        g.addColorStop(1, css(low, a));
        ctx.fillStyle = g;
        ctx.fillRect(x, y - tall, step + 0.5, tall);
      }
    });
    ctx.restore();
  }

  /** Fog banks that sit between the far, middle and near layers. */
  drawBanks(ctx: CanvasRenderingContext2D, depth: "far" | "mid" | "front", bottom = Infinity) {
    const s = this.scene;
    const fog = s.wx.fog;
    if (!fog) return;
    if (depth !== "front") {
      // Keep the wash gradient in scene coordinates even when later scenery hides its lower rows.
      const far = depth === "far";
      const top = far ? 0 : s.horizon - 14 * s.u;
      const end = s.groundTop + 4 * s.u;
      if (bottom > top) {
        const g = ctx.createLinearGradient(0, top, 0, end);
        g.addColorStop(0, css(this.fogColor, (far ? 0.22 : 0) * fog));
        g.addColorStop(far ? 0.75 : 0.5, css(this.fogColor, (far ? 0.5 : 0.28) * fog));
        g.addColorStop(1, css(this.fogColor, (far ? 0.3 : 0.12) * fog));
        ctx.fillStyle = g;
        ctx.fillRect(-12 * s.u, top, s.W + 24 * s.u, Math.min(end, bottom) - top);
      }
    }
    for (const b of this.banks) {
      if (b.depth !== depth) continue;
      const x = b.x - b.w / 2;
      const y = b.y - b.h / 2;
      if (y >= bottom) continue;
      ctx.globalAlpha = Math.min(0.9, b.alpha * fog * 1.4);
      const clipped = y + b.h > bottom;
      if (clipped) saveClipAbove(ctx, s, bottom);
      ctx.drawImage(this.blob, x, y, b.w, b.h);
      if (clipped) ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** On the ground, behind the walkers: rain rings in the puddles. */
  drawGround(ctx: CanvasRenderingContext2D) {
    if (!this.rings.length) return;
    const tint = this.scene.light.lamps ? mix(rgb(0xdcecff), rgb(0xffe0a8), 0.35) : rgb(0xdcecff);
    ctx.lineWidth = 0.55;
    for (const r of this.rings) {
      const k = r.age / r.life;
      ctx.strokeStyle = css(tint, 0.55 * (1 - k));
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.size * (0.3 + k), r.size * 0.32 * (0.3 + k), 0, 0, TAU);
      ctx.stroke();
    }
  }

  /** Over everything: rain, big snowflakes, wind, low mist and the lightning flash. */
  drawFront(ctx: CanvasRenderingContext2D, gust: number) {
    const s = this.scene;
    if (this.drops.length) {
      const slant = ((s.wind + gust) * 0.9) / 160;
      ctx.strokeStyle = css(s.light.dark ? rgb(0xa8b8e0) : rgb(0xdceaff), s.wx.precip === "drizzle" ? 0.45 : 0.55);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (const d of this.drops) {
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - slant * d.len * 1.6, d.y - d.len);
      }
      ctx.stroke();
    }
    for (const f of this.flakes) {
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.size);
      g.addColorStop(0, css([255, 255, 255], 0.92));
      g.addColorStop(0.45, css([240, 248, 255], 0.42));
      g.addColorStop(1, css([220, 236, 255], 0));
      ctx.fillStyle = g;
      ctx.fillRect(f.x - f.size, f.y - f.size, f.size * 2, f.size * 2);
    }
    if (this.streaks.length) {
      ctx.lineCap = "round";
      ctx.lineWidth = 0.7;
      for (const k of this.streaks) {
        const a = Math.sin((k.age / k.life) * Math.PI) * 0.4;
        ctx.strokeStyle = css([255, 255, 255], a);
        ctx.beginPath();
        const dir = Math.sign(k.v);
        ctx.moveTo(k.x - dir * k.len, k.y);
        ctx.quadraticCurveTo(k.x - dir * k.len * 0.4, k.y - k.curl * 6 * s.u, k.x, k.y + k.curl * 2 * s.u);
        if (k.curl > 0.4) ctx.arc(k.x + dir * 2 * s.u, k.y, 2 * s.u, Math.PI, Math.PI * 2.6);
        ctx.stroke();
      }
    }
    this.drawBanks(ctx, "front");
    if (this.flash > 0) {
      ctx.fillStyle = css([240, 240, 255], this.flash * 0.45);
      ctx.fillRect(0, 0, s.W, s.H);
    }
  }
}
