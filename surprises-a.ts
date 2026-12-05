// Twelve more surprises: sky koi, giant bubbles, a comet, a hot air balloon,
// kites, a giant dandelion, a shaken snow globe, a picnic, a little concert,
// will-o'-wisps, a letter by bird, and the moon rabbit making mochi.

import { BLACK, type RGB, TAU, WHITE, css, darken, hsl, lighten, mix, rgb } from "./color";
import { type Treat, type Walker, headOf, say, scaleOf } from "./crowd";
import { type BubbleKind, COLD_TREATS, TREATS, type TreatKind, drawSparkle, drawTreat } from "./figure-kit";
import { chance, pick, range, rand } from "./rng";
import { type Layer, type Stage, type Surprise, anyScene, calmWalker, calmWalkers, dark, dry, ease, lightSky } from "./stage";
import type { Scene } from "./world";

// --- small shared helpers ------------------------------------------------------------

type Pt = { x: number; y: number };

const CALM = ["walk", "idle", "look", "sit", "react"];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
/** 0 to 1, eased, over the window that starts at `from` and lasts `span` seconds. */
const win = (age: number, from: number, span: number) => ease((age - from) / span);

const alive = (st: Stage, w: Walker | null | undefined): w is Walker => !!w && st.walkers.includes(w);

/** Who shares the idea: the one the surprise was about if still here, else someone calm, else anyone who lives here. */
function speaker(st: Stage, prefer?: Walker | null): Walker | null {
  if (alive(st, prefer) && !prefer.guest) return prefer;
  return calmWalker(st) ?? st.walkers.find((w) => !w.guest) ?? null;
}

/** As Stage.lookAt, but leaves alone the walkers the surprise is holding. */
function watch(st: Stage, x: number, kind: BubbleKind, skip: readonly (Walker | null)[] = []) {
  const u = st.scene.u;
  for (const w of st.walkers) {
    if (w.guest || skip.includes(w) || !CALM.includes(w.state)) continue;
    w.state = "react";
    w.timer = range(rand, 2.4, 3.6);
    w.dir = x >= w.x ? 1 : -1;
    say(w, kind, 2, range(rand, 0, 0.5));
    if (chance(rand, 0.35)) w.vz = 45 * u;
  }
}

/** Keeps a walker standing where it is for the surprise. */
function hold(w: Walker, dir?: 1 | -1) {
  w.state = "idle";
  w.timer = 99;
  w.goal = null;
  w.target = null;
  if (dir) w.dir = dir;
}

/** Still standing where the surprise holds it, not picked up or sent off by something else. */
const holding = (st: Stage, w: Walker | null): w is Walker => alive(st, w) && w.state === "idle";

/** Hands a walker the surprise moved back to its everyday life. */
function release(st: Stage, w: Walker | null, bubble?: BubbleKind) {
  if (!alive(st, w)) return;
  w.lift = 0;
  w.spin = 0;
  if (w.state === "idle" || w.state === "sit" || w.state === "goto" || w.state === "dance") {
    w.state = "idle";
    w.timer = range(rand, 0.6, 1.4);
    w.goal = null;
  }
  if (bubble) say(w, bubble, 1.8);
}

/** A guest walks off the nearest side. */
function sendOff(st: Stage, w: Walker | null) {
  if (!alive(st, w)) return;
  w.leaving = true;
  w.state = "walk";
  w.goal = null;
  w.lift = 0;
  w.spin = 0;
  w.dir = w.x < st.scene.W / 2 ? -1 : 1;
}

/** Roughly where a walker's hand is, on the side it faces. */
function handOf(w: Walker, s: Scene, reach = 4.5, up = 0.45) {
  const k = scaleOf(w, s);
  return { x: w.x + w.dir * reach * k, y: w.y - w.z - w.lift - w.sp.height * k * up, k };
}

/** A scale for things in the sky, so a short wide sky is not crowded. */
const skyScale = (s: Scene) => s.u * Math.min(1, s.horizon / (75 * s.u));

const windDir = (s: Scene): 1 | -1 => (s.wind > 0 ? 1 : s.wind < 0 ? -1 : chance(rand, 0.5) ? 1 : -1);

/** A treat that suits the place: nothing icy in the snow. */
function treatFor(s: Scene): TreatKind {
  const cold = s.climate === "cold" || s.wx.precip === "snow";
  return pick(rand, TREATS.filter((k) => !cold || !COLD_TREATS.includes(k)));
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number) {
  if (a <= 0 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(c, a));
  g.addColorStop(1, css(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A smooth closed outline through the points. */
function smoothLoop(ctx: CanvasRenderingContext2D, pts: readonly Pt[]) {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  ctx.closePath();
}

// --- sky koi ---------------------------------------------------------------------------

const KOI_COATS: readonly (readonly [number, number, number])[] = [
  [0xfffaf2, 0xf2482a, 0xf2482a],
  [0xfffaf2, 0xee5530, 0x2a2a34],
  [0xffcf4a, 0xfff2b8, 0xffe07a],
  [0xf5873a, 0xfff6e8, 0xffb070],
  [0xdfe8f2, 0x5a7ab0, 0xf09a48],
  [0x2c2a36, 0xf2643a, 0xfff6e8],
];
/** The body's half-height along its spine, head to tail, as a share of its length. */
const KOI_BODY = [0.1, 0.16, 0.175, 0.155, 0.12, 0.08, 0.045];

type Koi = { len: number; dy: number; coat: readonly [RGB, RGB, RGB]; spots: { j: number; side: number; r: number; two: boolean }[]; phase: number; flick: number };

function drawKoi(ctx: CanvasRenderingContext2D, P: readonly Pt[], f: Koi, dir: number, t: number, night: boolean) {
  const n = P.length - 1;
  const L = f.len;
  const D: Pt[] = [];
  const N: Pt[] = [];
  for (let j = 0; j <= n; j++) {
    const a = P[Math.max(0, j - 1)];
    const b = P[Math.min(n, j + 1)];
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const m = Math.hypot(dx, dy) || 1;
    D.push({ x: dx / m, y: dy / m });
    // The top of the fish, whichever way it swims.
    N.push({ x: (dir * dy) / m, y: (-dir * dx) / m });
  }
  const at = (j: number, along: number, side: number): Pt => ({ x: P[j].x + D[j].x * along + N[j].x * side, y: P[j].y + D[j].y * along + N[j].y * side });
  const hw = (j: number) => L * KOI_BODY[j];
  const [base, spot1, spot2] = f.coat;
  const fin = lighten(base, 0.3);
  const edge = darken(base, 0.4);
  const swish = Math.sin(t * 4.2 + f.phase);
  if (night) glow(ctx, P[2].x, P[2].y, L * 0.9, lighten(base, 0.2), 0.22);

  const pectoral = (alpha: number, shift: number) => {
    const flap = Math.sin(t * 5 + f.phase + shift) * L * 0.05;
    const a = at(1, L * 0.02, -hw(1) * 0.5);
    const tip = at(1, -L * 0.2, -hw(1) - L * 0.13 + flap);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    const c1 = at(1, -L * 0.02, -hw(1) - L * 0.12 + flap);
    ctx.quadraticCurveTo(c1.x, c1.y, tip.x, tip.y);
    const c2 = at(1, -L * 0.12, -hw(1) * 0.95);
    const back = at(1, -L * 0.08, -hw(1) * 0.55);
    ctx.quadraticCurveTo(c2.x, c2.y, back.x, back.y);
    ctx.closePath();
    ctx.fillStyle = css(fin, alpha);
    ctx.fill();
  };

  // Behind the body: the far pectoral fin and the dorsal fin.
  pectoral(0.4, 1.4);
  {
    const s0 = at(1, 0, hw(1) * 0.7);
    const c0 = at(1, -L * 0.02, hw(1) + L * 0.12);
    const peak = at(2, -L * 0.05, hw(2) + L * 0.1 + swish * L * 0.015);
    const c1 = at(3, 0, hw(3) + L * 0.07);
    const e = at(4, 0, hw(4) + L * 0.015);
    const back = at(3, 0, hw(3) * 0.4);
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.quadraticCurveTo(c0.x, c0.y, peak.x, peak.y);
    ctx.quadraticCurveTo(c1.x, c1.y, e.x, e.y);
    ctx.lineTo(back.x, back.y);
    ctx.closePath();
    ctx.fillStyle = css(fin, 0.6);
    ctx.fill();
  }

  // The tail fin, long and flowing.
  {
    const ws = Math.sin(t * 3.6 + f.phase) * L * 0.07;
    const top = at(n, L * 0.02, hw(n));
    const up = at(n, -L * 0.36, L * 0.22 + ws);
    const notch = at(n, -L * 0.17, ws * 0.4);
    const lo = at(n, -L * 0.38, -L * 0.2 + ws * 0.6);
    const bot = at(n, L * 0.02, -hw(n));
    const c1 = at(n, -L * 0.12, L * 0.16 + ws * 0.5);
    const c2 = at(n, -L * 0.25, L * 0.06 + ws * 0.5);
    const c3 = at(n, -L * 0.26, -L * 0.06 + ws * 0.5);
    const c4 = at(n, -L * 0.12, -L * 0.14 + ws * 0.4);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.quadraticCurveTo(c1.x, c1.y, up.x, up.y);
    ctx.quadraticCurveTo(c2.x, c2.y, notch.x, notch.y);
    ctx.quadraticCurveTo(c3.x, c3.y, lo.x, lo.y);
    ctx.quadraticCurveTo(c4.x, c4.y, bot.x, bot.y);
    ctx.closePath();
    const g = ctx.createLinearGradient(P[n].x, P[n].y, (up.x + lo.x) / 2, (up.y + lo.y) / 2);
    g.addColorStop(0, css(fin, 0.9));
    g.addColorStop(1, css(lighten(fin, 0.4), 0.3));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = css(edge, 0.22);
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    for (const q of [up, notch, lo]) {
      ctx.moveTo(P[n].x, P[n].y);
      ctx.lineTo(lerp(P[n].x, q.x, 0.85), lerp(P[n].y, q.y, 0.85));
    }
    ctx.stroke();
  }

  // The body, its markings and its sheen.
  const outline: Pt[] = [at(0, L * 0.08, 0)];
  for (let j = 0; j <= n; j++) outline.push(at(j, 0, hw(j)));
  for (let j = n; j >= 0; j--) outline.push(at(j, 0, -hw(j)));
  smoothLoop(ctx, outline);
  ctx.fillStyle = css(base);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (const sp of f.spots) {
    const c = at(sp.j, 0, sp.side * hw(sp.j));
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, sp.r * hw(sp.j) * 1.5, sp.r * hw(sp.j), Math.atan2(D[sp.j].y, D[sp.j].x), 0, TAU);
    ctx.fillStyle = css(sp.two ? spot2 : spot1);
    ctx.fill();
  }
  const a = at(2, 0, hw(2));
  const b = at(2, 0, -hw(2));
  const sheen = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  sheen.addColorStop(0, css(WHITE, 0.32));
  sheen.addColorStop(0.35, css(WHITE, 0));
  sheen.addColorStop(0.7, css(BLACK, 0));
  sheen.addColorStop(1, css(BLACK, 0.2));
  ctx.fillStyle = sheen;
  ctx.fillRect(Math.min(P[0].x, P[n].x) - L, Math.min(P[0].y, P[n].y) - L, L * 2 + Math.abs(P[0].x - P[n].x), L * 2 + Math.abs(P[0].y - P[n].y));
  ctx.restore();
  smoothLoop(ctx, outline);
  ctx.strokeStyle = css(edge, 0.45);
  ctx.lineWidth = 0.45;
  ctx.stroke();

  // The near pectoral fin, the eye and the whiskers.
  pectoral(0.75, 0);
  const eye = at(0, -L * 0.015, hw(0) * 0.3);
  ctx.beginPath();
  ctx.arc(eye.x, eye.y, Math.max(0.55, L * 0.03), 0, TAU);
  ctx.fillStyle = css(rgb(0x1a1a24));
  ctx.fill();
  ctx.beginPath();
  ctx.arc(eye.x - 0.2, eye.y - 0.25, Math.max(0.2, L * 0.01), 0, TAU);
  ctx.fillStyle = css(WHITE, 0.9);
  ctx.fill();
  const w0 = at(0, L * 0.06, -hw(0) * 0.3);
  const w1 = at(0, L * 0.1, -hw(0) * 0.9);
  const w2 = at(0, L * 0.02, -hw(0) - L * 0.07);
  ctx.beginPath();
  ctx.moveTo(w0.x, w0.y);
  ctx.quadraticCurveTo(w1.x, w1.y, w2.x, w2.y);
  ctx.strokeStyle = css(edge, 0.55);
  ctx.lineWidth = 0.35;
  ctx.stroke();
}

const skyKoi: Surprise = {
  id: "koi",
  line: "Sky koi are swimming by",
  fits: anyScene,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const k = skyScale(s);
    const dir = windDir(s);
    const night = dark(s);
    const count = 3 + Math.floor(rand() * 3);
    const L = 21 * k;
    const fish: Koi[] = [];
    for (let i = 0; i < count; i++) {
      const raw = pick(rand, KOI_COATS);
      const spots: Koi["spots"] = [];
      const m = 2 + Math.floor(rand() * 3);
      for (let q = 0; q < m; q++) spots.push({ j: 1 + Math.floor(rand() * 4), side: range(rand, -0.1, 0.9), r: range(rand, 0.55, 1.05), two: chance(rand, 0.35) });
      fish.push({
        len: L * range(rand, 0.84, 1.08) * (i === 0 ? 1.12 : 1),
        dy: range(rand, -0.22, 0.22) * L,
        coat: [s.tint(rgb(raw[0]), 0.35), s.tint(rgb(raw[1]), 0.35), s.tint(rgb(raw[2]), 0.35)],
        spots,
        phase: rand() * TAU,
        flick: range(rand, 0.8, 2.6),
      });
    }
    const v = (s.W + L * 4) / 12;
    const lag = (L * 1.35) / v;
    const x0 = dir > 0 ? -L * 1.6 : s.W + L * 1.6;
    const amp = Math.min(8 * u, s.horizon * 0.12);
    const base = Math.max(amp + L * 0.5 + 2, s.horizon * range(rand, 0.34, 0.5));
    const om = (TAU * v) / (95 * u);
    const path = (tau: number): Pt => ({ x: x0 + dir * v * tau, y: base + amp * Math.sin(tau * om) + amp * 0.35 * Math.sin(tau * om * 0.43 + 1) });
    const SEG = 6;
    const ripples: { x: number; y: number; age: number }[] = [];
    const rippleColor = s.tint(night ? rgb(0xc8dcff) : rgb(0xffffff), 0.3);
    let age = 0;
    let looked = false;
    let dancer: Walker | null = null;
    let danced = false;
    let sparked = false;
    const spine = (i: number, t: number): Pt[] => {
      const f = fish[i];
      const tau = age - i * lag;
      const step = f.len / SEG / v;
      const pts: Pt[] = [];
      for (let j = 0; j <= SEG; j++) {
        const p = path(tau - j * step);
        const wag = Math.sin(t * 6 + f.phase - j * 0.8) * f.len * 0.035 * Math.pow(j / SEG, 1.4);
        pts.push({ x: p.x, y: p.y + f.dy + wag });
      }
      return pts;
    };
    const across = (x: number) => (dir > 0 ? x / s.W : 1 - x / s.W);
    return {
      update(dt, t) {
        age += dt;
        const lead = path(age);
        const last = path(age - (count - 1) * lag);
        if (!looked && across(lead.x) > 0.3) {
          looked = true;
          st.lookAt(lead.x, "heart");
        }
        if (!danced && across(lead.x) > 0.62) {
          danced = true;
          dancer = calmWalker(st);
          // Someone swims along in their own way.
          if (dancer) st.dance(dancer, 3.5);
        }
        if (!sparked && across(last.x) > 0.7) {
          sparked = true;
          st.spark(speaker(st, dancer), undefined, "koi");
        }
        fish.forEach((f, i) => {
          f.flick -= dt;
          if (f.flick > 0) return;
          f.flick = range(rand, 2, 4);
          const tail = spine(i, t)[SEG];
          if (tail.x > 0 && tail.x < s.W) ripples.push({ x: tail.x, y: tail.y, age: 0 });
        });
        for (const r of ripples) r.age += dt;
        while (ripples.length && ripples[0].age > 1.6) ripples.shift();
        const gone = dir > 0 ? last.x > s.W + L * 1.8 : last.x < -L * 1.8;
        return !gone || ripples.length > 0;
      },
      draw(ctx, layer, t) {
        if (layer !== "sky") return;
        ctx.lineWidth = 0.6;
        for (const r of ripples) {
          const a = 1 - r.age / 1.6;
          for (let q = 0; q < 2; q++) {
            const rr = (2 + r.age * 9 - q * 3) * u;
            if (rr <= 0) continue;
            ctx.strokeStyle = css(rippleColor, 0.45 * a);
            ctx.beginPath();
            ctx.ellipse(r.x, r.y, rr, rr * 0.4, 0, 0, TAU);
            ctx.stroke();
          }
        }
        for (let i = fish.length - 1; i >= 0; i--) {
          const sp = spine(i, t);
          if (sp[0].x < -L * 2.2 || sp[0].x > s.W + L * 2.2) continue;
          drawKoi(ctx, sp, fish[i], dir, t, night);
        }
      },
      tap(tx, ty) {
        const hit = fish.some((f, i) => {
          const sp = spine(i, age);
          return sp.some((pt) => Math.hypot(pt.x - tx, pt.y - ty) < 11 * u);
        });
        if (!hit) return false;
        ripples.push({ x: tx, y: ty, age: 0 });
        st.burst(tx, ty, 10, { kind: "sparkle", speed: 16 * u, life: 0.85, hue: 0.56, layer: "sky" });
        st.sfx("splash-big", tx);
        return true;
      },
    };
  },
};

// --- giant bubbles -----------------------------------------------------------------------

type Bubble = { x: number; y: number; r: number; vx: number; vy: number; age: number; life: number; phase: number; hue: number; front: boolean; popIn: number; popAge: number };

function drawSoapBubble(ctx: CanvasRenderingContext2D, b: Bubble, s: Scene, t: number) {
  const r = b.r;
  if (b.popAge >= 0) {
    const p = b.popAge / 0.22;
    ctx.strokeStyle = css(WHITE, 0.7 * (1 - p));
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r * (1 + p * 0.5), 0, TAU);
    ctx.stroke();
    return;
  }
  const fade = Math.min(1, b.age / 0.6);
  const wob = Math.sin(b.age * 3.1 + b.phase) * 0.06;
  const a = s.tint(hsl(b.hue, 0.9, 0.72), 0.2);
  const c = s.tint(hsl(b.hue + 0.38, 0.9, 0.7), 0.2);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.scale(1 + wob, 1 - wob);
  const g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, css(WHITE, 0.04 * fade));
  g.addColorStop(0.72, css(a, 0.07 * fade));
  g.addColorStop(0.92, css(c, 0.22 * fade));
  g.addColorStop(1, css(WHITE, 0.4 * fade));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  // A swirl of color sliding around the film.
  const spin = t * 0.7 + b.phase;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(0.5, r * 0.09);
  ctx.strokeStyle = css(a, 0.6 * fade);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.93, spin, spin + 1.8);
  ctx.stroke();
  ctx.strokeStyle = css(c, 0.5 * fade);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.93, spin + 2.5, spin + 4.3);
  ctx.stroke();
  ctx.strokeStyle = css(WHITE, 0.85 * fade);
  ctx.lineWidth = Math.max(0.6, r * 0.12);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.66, Math.PI * 1.08, Math.PI * 1.4);
  ctx.stroke();
  ctx.fillStyle = css(WHITE, 0.7 * fade);
  ctx.beginPath();
  ctx.arc(r * 0.4, r * 0.42, Math.max(0.4, r * 0.08), 0, TAU);
  ctx.fill();
  ctx.restore();
}

const giantBubbles: Surprise = {
  id: "bubbles",
  line: "Giant bubbles are floating past",
  fits: (s) => s.wx.precip !== "storm" && s.wx.precip !== "rain",
  start(st) {
    const s = st.scene;
    const u = s.u;
    const dir = windDir(s);
    const list: Bubble[] = [];
    const TOTAL = 16;
    const cool = new Map<number, number>();
    let made = 0;
    let next = 0;
    let age = 0;
    let hopper: Walker | null = null;
    let looked = false;
    let sparked = false;
    const pop = (b: Bubble) => {
      b.popAge = 0;
      const layer: Layer = b.front ? "front" : "ground";
      st.burst(b.x, b.y, 7, { kind: "sparkle", speed: 20 * u, life: 0.6, hue: b.hue, size: 1.6, layer });
      st.burst(b.x, b.y, 6, { kind: "dot", speed: 16 * u, life: 0.45, color: [225, 240, 255], size: 0.7, gravity: 50 * u, layer });
      st.sfx("bubble-pop", b.x);
    };
    return {
      update(dt) {
        age += dt;
        next -= dt;
        if (made < TOTAL && next <= 0) {
          next = range(rand, 0.35, 0.75);
          made++;
          const giant = chance(rand, 0.45);
          const r = (giant ? range(rand, 7, 12) : range(rand, 3, 6)) * u;
          list.push({
            x: dir > 0 ? -r - 2 : s.W + r + 2,
            y: range(rand, s.bandTop - 42 * u, s.bandTop - 8 * u),
            r,
            vx: dir * range(rand, 0.07, 0.11) * s.W,
            vy: -range(rand, 1.5, 4.5) * u,
            age: 0,
            life: range(rand, 7, 12),
            phase: rand() * TAU,
            hue: rand(),
            front: chance(rand, 0.5),
            popIn: -1,
            popAge: -1,
          });
        }
        if (!looked && age > 1.4) {
          looked = true;
          st.lookAt(dir > 0 ? s.W * 0.2 : s.W * 0.8, "sparkle");
        }
        // Whoever has a bubble just over its head hops at it.
        for (const w of st.walkers) {
          if (w.guest || w.z > 0 || !CALM.includes(w.state) || (cool.get(w.id) ?? 0) > age) continue;
          const top = headOf(w, s).y;
          const b = list.find((o) => o.popIn < 0 && o.popAge < 0 && o.age > 0.6 && Math.abs(o.x - w.x) < o.r + 5 * u && o.y + o.r > top - 12 * u && o.y - o.r < top + 2 * u);
          if (!b) continue;
          cool.set(w.id, age + range(rand, 1.6, 2.8));
          w.vz = 78 * u;
          w.dir = b.x >= w.x ? 1 : -1;
          hopper = w;
          if (chance(rand, 0.7)) {
            b.popIn = 0.2;
            say(w, pick(rand, ["sparkle", "heart", "star"] as const), 1.6, 0.25);
          } else say(w, "sweat", 1.4, 0.3);
        }
        for (let i = list.length - 1; i >= 0; i--) {
          const b = list[i];
          b.age += dt;
          if (b.popAge >= 0) {
            b.popAge += dt;
            if (b.popAge > 0.22) list.splice(i, 1);
            continue;
          }
          b.x += (b.vx + Math.sin(b.age * 1.3 + b.phase) * 4 * u) * dt;
          b.y += (b.vy + Math.cos(b.age * 1.7 + b.phase) * 2.5 * u) * dt;
          if (b.popIn > 0) {
            b.popIn -= dt;
            if (b.popIn <= 0) pop(b);
          } else if (b.age > b.life || age > 21) pop(b);
          else if (b.x < -b.r - 6 || b.x > s.W + b.r + 6 || b.y < -b.r - 6) list.splice(i, 1);
        }
        if (!sparked && made >= TOTAL && age > 11) {
          sparked = true;
          st.spark(speaker(st, hopper), undefined, "bubbles");
        }
        return made < TOTAL || list.length > 0;
      },
      draw(ctx, layer, t) {
        if (layer !== "ground" && layer !== "front") return;
        const front = layer === "front";
        for (const b of list) if (b.front === front) drawSoapBubble(ctx, b, s, t);
      },
      tap(tx, ty) {
        const hit = [...list].reverse().find((b) => b.popAge < 0 && Math.hypot(b.x - tx, b.y - ty) <= b.r + 5 * u);
        if (!hit) return false;
        pop(hit);
        return true;
      },
    };
  },
};

// --- a comet ------------------------------------------------------------------------------

const comet: Surprise = {
  id: "comet",
  line: "A comet is crossing the sky",
  fits: (s) => dark(s) && s.wx.veil < 0.3,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const k = skyScale(s);
    const dir = chance(rand, 0.5) ? 1 : -1;
    const T = 19;
    const tail = Math.min(s.W * 0.45, 120 * k);
    const xA = dir > 0 ? -0.04 * s.W : 1.04 * s.W;
    const xB = dir > 0 ? 1.06 * s.W : -0.06 * s.W;
    const yA = s.horizon * range(rand, 0.18, 0.3);
    const yB = s.horizon * range(rand, 0.4, 0.52);
    // The tail streams back and a little up from the way it travels.
    const tv = { x: -dir * 0.94, y: -0.34 };
    const warm = s.tint(rgb(0xfff0d2), 0.1);
    const ion = s.tint(rgb(0x9ad2ff), 0.1);
    const specks: { x: number; y: number; vx: number; vy: number; age: number; life: number }[] = [];
    let hx = xA;
    let hy = yA;
    let age = 0;
    let step = 0;
    let sitter: Walker | null = null;
    return {
      update(dt) {
        age += dt;
        const p = Math.min(1, age / T);
        hx = lerp(xA, xB, p);
        hy = lerp(yA, yB, p) - Math.sin(p * Math.PI) * s.horizon * 0.07;
        if (age < T && rand() < dt * 16) {
          const sp = range(rand, 5, 12) * k;
          specks.push({ x: hx, y: hy, vx: tv.x * sp + range(rand, -2, 2) * k, vy: tv.y * sp + range(rand, -2, 2) * k, age: 0, life: range(rand, 1.4, 2.6) });
        }
        for (const q of specks) {
          q.age += dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
        }
        for (let i = specks.length - 1; i >= 0; i--) if (specks[i].age > specks[i].life) specks.splice(i, 1);
        if (step === 0 && age > 2.2) {
          step = 1;
          st.lookAt(hx, "star");
        }
        if (step === 1 && age > 7) {
          step = 2;
          // Someone sits down to watch it go.
          sitter = calmWalker(st);
          if (sitter) {
            sitter.state = "sit";
            sitter.timer = 7.5;
            sitter.goal = null;
            sitter.dir = hx >= sitter.x ? 1 : -1;
            say(sitter, "star", 2.4);
          }
        }
        if (step === 2 && age > 11) {
          step = 3;
          watch(st, hx, "star", [sitter]);
        }
        if (step === 3 && age > 13.5) {
          step = 4;
          // And someone makes a wish.
          const w = calmWalker(st);
          if (w) {
            say(w, "heart", 2.2);
            const h = headOf(w, s);
            st.burst(h.x, h.y - 6 * u, 5, { kind: "sparkle", speed: 10 * u, life: 0.8, hue: 0.14 });
          }
        }
        if (step === 4 && age > 15.5) {
          step = 5;
          st.spark(speaker(st, sitter), undefined, "comet");
        }
        return age < T || specks.length > 0;
      },
      draw(ctx, layer) {
        if (layer !== "sky") return;
        const a = clamp(Math.min(age / 2.2, (T - age) / 2.5), 0, 1);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const q of specks) {
          ctx.fillStyle = css(warm, 0.6 * (1 - q.age / q.life));
          ctx.fillRect(q.x - 0.4, q.y - 0.4, 0.8, 0.8);
        }
        if (a > 0) {
          const bend = -dir;
          const L = tail;
          ctx.save();
          ctx.translate(hx, hy);
          ctx.rotate(Math.atan2(tv.y, tv.x));
          // The dust tail: broad, warm and gently curved.
          let g = ctx.createLinearGradient(0, 0, L, 0);
          g.addColorStop(0, css(warm, 0.55 * a));
          g.addColorStop(0.3, css(warm, 0.22 * a));
          g.addColorStop(1, css(warm, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(0, -1.4 * k);
          ctx.quadraticCurveTo(L * 0.5, -L * 0.05 + bend * L * 0.05, L, -L * 0.13 + bend * L * 0.13);
          ctx.quadraticCurveTo(L * 1.04, bend * L * 0.13, L, L * 0.13 + bend * L * 0.13);
          ctx.quadraticCurveTo(L * 0.5, L * 0.05 + bend * L * 0.05, 0, 1.4 * k);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = css(warm, 0.14 * a);
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          for (const f of [-0.06, 0, 0.06]) {
            ctx.moveTo(k, 0);
            ctx.quadraticCurveTo(L * 0.5, (f + bend * 0.05) * L, L * 0.92, (f * 1.6 + bend * 0.12) * L);
          }
          ctx.stroke();
          // The ion tail: thin, straight and blue.
          ctx.rotate(-bend * 0.08);
          g = ctx.createLinearGradient(0, 0, L * 1.2, 0);
          g.addColorStop(0, css(ion, 0.5 * a));
          g.addColorStop(1, css(ion, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(0, -0.8 * k);
          ctx.lineTo(L * 1.2, -L * 0.022);
          ctx.lineTo(L * 1.2, L * 0.022);
          ctx.lineTo(0, 0.8 * k);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          const r = 9 * k;
          const cg = ctx.createRadialGradient(hx, hy, 0, hx, hy, r);
          cg.addColorStop(0, css(WHITE, 0.95 * a));
          cg.addColorStop(0.14, css(rgb(0xd8f0ff), 0.6 * a));
          cg.addColorStop(0.45, css(ion, 0.16 * a));
          cg.addColorStop(1, css(ion, 0));
          ctx.fillStyle = cg;
          ctx.fillRect(hx - r, hy - r, r * 2, r * 2);
          ctx.fillStyle = css(WHITE, a);
          ctx.beginPath();
          ctx.arc(hx, hy, 1.1 * k, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      },
      tap(tx, ty) {
        if (Math.hypot(tx - hx, ty - hy) > 22 * k) return false;
        st.sfx("star-chime", hx);
        st.burst(hx, hy, 14, { kind: "sparkle", speed: 22 * k, life: 1, hue: 0.14, layer: "sky" });
        return true;
      },
    };
  },
};

// --- a hot air balloon -------------------------------------------------------------------

const BALLOON_COATS: readonly (readonly [number, number, number])[] = [
  [0xf25a5a, 0xfff2e0, 0x3a7ae8],
  [0x3ab8a0, 0xfff4c8, 0xf2a03a],
  [0x8a6ae8, 0xffd84a, 0xf25a8a],
  [0xf2a03a, 0xfff6e8, 0x5a9a4a],
  [0x4a8ae8, 0xfff2d8, 0xf2c83a],
];

/** The envelope's half-width at a height v, from -1.05 at the crown to 1.1 at the mouth, as a share of its radius. */
const envW = (v: number) => (v <= 0 ? Math.sqrt(Math.max(0, 1 - (v / 1.05) ** 2)) : 0.3 + 0.7 * Math.cos((v / 1.1) * (Math.PI / 2)));
const ENV_V: readonly number[] = [...Array.from({ length: 9 }, (_, i) => -1.05 * Math.cos((i / 8) * (Math.PI / 2))), ...Array.from({ length: 6 }, (_, i) => ((i + 1) / 6) * 1.1)];

function envelopePath(ctx: CanvasRenderingContext2D, R: number, fa = 1, fb = -1) {
  ctx.beginPath();
  ENV_V.forEach((v, i) => {
    const x = fa * envW(v) * R;
    if (i) ctx.lineTo(x, v * R);
    else ctx.moveTo(x, v * R);
  });
  for (let i = ENV_V.length - 1; i >= 0; i--) ctx.lineTo(fb * envW(ENV_V[i]) * R, ENV_V[i] * R);
  ctx.closePath();
}

function drawBalloon(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, coat: readonly [RGB, RGB, RGB], t: number, spin: number, burn: number, dir: number, wave: number) {
  ctx.save();
  ctx.translate(x, y);
  envelopePath(ctx, R);
  ctx.fillStyle = css(coat[0]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Gores turning slowly as the balloon rotates.
  ctx.fillStyle = css(coat[1]);
  const G = 12;
  for (let m = 0; m < G; m += 2) {
    let a = ((m / G) * TAU + spin) % TAU;
    if (a >= Math.PI) a -= TAU;
    const lo = Math.max(a, -Math.PI / 2);
    const hi = Math.min(a + TAU / G, Math.PI / 2);
    if (lo >= hi) continue;
    envelopePath(ctx, R, Math.sin(lo), Math.sin(hi));
    ctx.fill();
  }
  ctx.fillStyle = css(coat[2]);
  ctx.fillRect(-R, -1.1 * R, 2 * R, 0.24 * R);
  ctx.fillRect(-R, 0.5 * R, 2 * R, 0.11 * R);
  let g = ctx.createLinearGradient(-R, 0, R, 0);
  g.addColorStop(0, css([20, 20, 40], 0.3));
  g.addColorStop(0.28, css([20, 20, 40], 0));
  g.addColorStop(0.36, css(WHITE, 0.28));
  g.addColorStop(0.47, css(WHITE, 0));
  g.addColorStop(1, css([20, 20, 40], 0.38));
  ctx.fillStyle = g;
  ctx.fillRect(-R, -1.1 * R, 2 * R, 2.3 * R);
  g = ctx.createLinearGradient(0, 0.2 * R, 0, 1.1 * R);
  g.addColorStop(0, css([20, 20, 40], 0));
  g.addColorStop(1, css([20, 20, 40], 0.2));
  ctx.fillStyle = g;
  ctx.fillRect(-R, 0.2 * R, 2 * R, 0.9 * R);
  ctx.restore();
  envelopePath(ctx, R);
  ctx.strokeStyle = css(darken(coat[0], 0.45), 0.5);
  ctx.lineWidth = 0.5;
  ctx.stroke();
  // The skirt, the ropes and the burner.
  ctx.beginPath();
  ctx.moveTo(-0.3 * R, 1.1 * R);
  ctx.lineTo(0.3 * R, 1.1 * R);
  ctx.lineTo(0.22 * R, 1.26 * R);
  ctx.lineTo(-0.22 * R, 1.26 * R);
  ctx.closePath();
  ctx.fillStyle = css(darken(coat[0], 0.25));
  ctx.fill();
  ctx.strokeStyle = css(rgb(0x6a5040), 0.8);
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (const f of [-1, -0.3, 0.3, 1]) {
    ctx.moveTo(0.22 * R * f, 1.26 * R);
    ctx.lineTo(0.32 * R * f, 1.56 * R);
  }
  ctx.stroke();
  if (burn > 0) {
    const flick = Math.sin(t * 31) * 0.04 * R;
    glow(ctx, 0, 1.22 * R, 0.8 * R, rgb(0xffb050), 0.5 * Math.min(1, burn * 2));
    ctx.beginPath();
    ctx.moveTo(-0.07 * R, 1.42 * R);
    ctx.quadraticCurveTo(-0.08 * R, 1.22 * R, flick, 1.04 * R);
    ctx.quadraticCurveTo(0.08 * R, 1.22 * R, 0.07 * R, 1.42 * R);
    ctx.closePath();
    ctx.fillStyle = css(rgb(0xffd060), 0.9);
    ctx.fill();
  }
  // A tiny pilot, waving.
  const px = 0.06 * R;
  const py = 1.43 * R;
  const hr = 0.15 * R;
  const jacket = rgb(0x3a5aa8);
  ctx.strokeStyle = css(rgb(0xe8484a));
  ctx.lineWidth = 0.07 * R;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px - 0.05 * R, py + 0.12 * R);
  ctx.quadraticCurveTo(px - dir * 0.25 * R, py + 0.08 * R + Math.sin(t * 9) * 0.04 * R, px - dir * 0.42 * R, py + 0.14 * R + Math.sin(t * 9 + 1) * 0.06 * R);
  ctx.stroke();
  ctx.fillStyle = css(jacket);
  ctx.fillRect(px - 0.14 * R, py + 0.1 * R, 0.28 * R, 0.2 * R);
  ctx.fillStyle = css(rgb(0xffe0c8));
  ctx.beginPath();
  ctx.arc(px, py, hr, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(rgb(0x4a3a5a));
  ctx.beginPath();
  ctx.arc(px, py - 0.02 * R, hr * 1.04, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  const a = -1.3 + Math.sin(t * wave) * 0.5;
  const sx = px + 0.13 * R;
  const sy = py + 0.16 * R;
  ctx.strokeStyle = css(jacket);
  ctx.lineWidth = 0.08 * R;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + Math.cos(a) * 0.3 * R, sy + Math.sin(a) * 0.3 * R);
  ctx.stroke();
  ctx.fillStyle = css(rgb(0xffe0c8));
  ctx.beginPath();
  ctx.arc(sx + Math.cos(a) * 0.34 * R, sy + Math.sin(a) * 0.34 * R, 0.06 * R, 0, TAU);
  ctx.fill();
  // The basket, its rim and two sandbags.
  const wicker = rgb(0xb07a42);
  ctx.fillStyle = css(rgb(0xd8c8a0));
  for (const f of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(f * 0.38 * R, 1.76 * R, 0.065 * R, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = css(wicker);
  ctx.beginPath();
  ctx.roundRect(-0.34 * R, 1.56 * R, 0.68 * R, 0.4 * R, 0.07 * R);
  ctx.fill();
  ctx.strokeStyle = css(darken(wicker, 0.35), 0.45);
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  for (const yy of [1.69, 1.82]) {
    ctx.moveTo(-0.32 * R, yy * R);
    ctx.lineTo(0.32 * R, yy * R);
  }
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(i * 0.12 * R, 1.6 * R);
    ctx.lineTo(i * 0.12 * R, 1.94 * R);
  }
  ctx.stroke();
  ctx.fillStyle = css(darken(wicker, 0.3));
  ctx.beginPath();
  ctx.roundRect(-0.37 * R, 1.52 * R, 0.74 * R, 0.09 * R, 0.04 * R);
  ctx.fill();
  ctx.restore();
}

/** A little parachute bringing a treat down. */
function drawChute(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, coat: readonly [RGB, RGB, RGB], fold: number, kind: TreatKind | null) {
  const r = 4.4 * u;
  const top = y - 9 * u;
  ctx.save();
  ctx.globalAlpha = 1 - fold;
  ctx.strokeStyle = css(rgb(0xf4f0e8), 0.85);
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (const f of [-1, 0, 1]) {
    ctx.moveTo(x + f * r * 0.95, top + fold * 6 * u);
    ctx.lineTo(x, y - 2.2 * u);
  }
  ctx.stroke();
  ctx.translate(x, top + fold * 6 * u);
  ctx.scale(1, 1 - fold * 0.8);
  for (let g = 0; g < 5; g++) {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.1);
    ctx.arc(0, 0, r, Math.PI + (g * Math.PI) / 5, Math.PI + ((g + 1) * Math.PI) / 5);
    ctx.closePath();
    ctx.fillStyle = css(g % 2 ? coat[1] : coat[0]);
    ctx.fill();
  }
  ctx.strokeStyle = css(darken(coat[0], 0.4), 0.5);
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, TAU);
  ctx.stroke();
  ctx.restore();
  if (kind) drawTreat(ctx, x, y, kind, 1);
}

const balloon: Surprise = {
  id: "balloon",
  line: "A hot air balloon is drifting over",
  fits: (s) => lightSky(s) && dry(s),
  start(st) {
    const s = st.scene;
    const u = s.u;
    const k = skyScale(s);
    const dir = windDir(s);
    const R = 11 * k;
    const raw = pick(rand, BALLOON_COATS);
    const coat: readonly [RGB, RGB, RGB] = [s.tint(rgb(raw[0]), 0.35), s.tint(rgb(raw[1]), 0.35), s.tint(rgb(raw[2]), 0.35)];
    const T = 22;
    const span = R * 1.6;
    const v = (s.W + span * 2) / T;
    const low = 1.05 * R + 3;
    const base = clamp(s.horizon * range(rand, 0.32, 0.42), low, Math.max(low, s.horizon - 2.2 * R));
    type Chute = { x: number; y: number; land: number; kind: TreatKind; age: number; fold: number; treat: Treat | null };
    let chute: Chute | null = null;
    let x = dir > 0 ? -span : s.W + span;
    let y = base;
    let lift = 0;
    let burn = 0;
    let nextBurn = range(rand, 1, 2.5);
    let wave = 7;
    let age = 0;
    let step = 0;
    return {
      update(dt) {
        age += dt;
        x += dir * v * dt;
        nextBurn -= dt;
        if (nextBurn <= 0) {
          nextBurn = range(rand, 2.5, 4.5);
          burn = 0.9;
          st.sfx("balloon-burner", x);
        }
        burn = Math.max(0, burn - dt);
        lift = clamp(lift + (burn > 0 ? 4 : -1.2) * k * dt, 0, 5 * k);
        y = base - lift + Math.sin(age * 0.8) * 1.5 * k;
        const fr = dir > 0 ? x / s.W : 1 - x / s.W;
        if (step === 0 && fr > 0.12) {
          step = 1;
          st.lookAt(x, "alert");
        }
        if (step === 1 && fr > 0.44) {
          // The pilot waves hard and sends a treat down on a parachute.
          step = 2;
          wave = 13;
          const by = y + 1.7 * R;
          chute = { x: x + dir * R * 0.3, y: by, land: range(rand, s.bandTop + 2 * u, s.bandBottom - 2 * u), kind: treatFor(s), age: 0, fold: 0, treat: null };
          st.burst(x, by, 16, { kind: "confetti", speed: 20 * u, gravity: 14 * u, life: 2.6, layer: "sky", up: 6 * u });
          watch(st, x, "heart");
          for (const w of st.walkers) if (!w.guest) w.happy = Math.max(w.happy, 2.4);
        }
        if (chute) {
          const c = chute;
          c.age += dt;
          if (!c.treat) {
            c.x = clamp(c.x + (Math.sin(c.age * 2.1) * 6 + dir * 2) * u * dt, 8 * u, s.W - 8 * u);
            c.y += Math.min(11, 3 + c.age * 6) * u * dt;
            if (c.y >= c.land - 10 * u) c.treat = st.treat(c.x, c.land, c.kind);
          } else c.fold = Math.min(1, c.fold + dt * 1.4);
        }
        if (step === 2 && age > 18.5) {
          step = 3;
          st.spark(speaker(st, chute?.treat?.eater), undefined, "balloon");
        }
        const gone = dir > 0 ? x > s.W + span : x < -span;
        return age < 34 && (!gone || (chute !== null && chute.fold < 1) || step < 3);
      },
      draw(ctx, layer, t) {
        if (layer === "sky") drawBalloon(ctx, x, y, R, coat, t, age * 0.3, burn, dir, wave);
        else if (layer === "ground" && chute) drawChute(ctx, chute.x, chute.treat ? chute.land - 10 * u : chute.y, u, coat, chute.fold, chute.treat ? null : chute.kind);
      },
      tap(tx, ty) {
        if (Math.hypot(tx - x, ty - y) > R * 1.6) return false;
        burn = 1.0;
        wave = 14;
        st.sfx("balloon-burner", x);
        st.burst(x, y + R * 1.4, 10, { kind: "confetti", speed: 16 * u, gravity: 14 * u, life: 1.8, layer: "sky" });
        return true;
      },
    };
  },
};

// --- kites -----------------------------------------------------------------------------------

const KITE_COLORS = [0xf25a5a, 0xffc83a, 0x3a9ae8, 0x5ac87a, 0xb86ae8, 0xff8ab0, 0xf2843a];

type Kite = {
  w: Walker;
  style: 0 | 1;
  a: RGB;
  b: RGB;
  c: RGB;
  tx: number;
  ty: number;
  x: number;
  y: number;
  tilt: number;
  phase: number;
  mode: "wait" | "fly" | "free" | "done";
  since: number;
  vx: number;
  vy: number;
  fade: number;
  tail: Pt[];
};

function drawKite(ctx: CanvasRenderingContext2D, kt: Kite, u: number) {
  const f = kt.fade;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (kt.style === 0) {
    ctx.strokeStyle = css(kt.c, 0.9 * f);
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    kt.tail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    for (let i = 2; i < kt.tail.length; i += 2) {
      const p = kt.tail[i];
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 1.6 * u, p.y - 1 * u);
      ctx.lineTo(p.x - 1.6 * u, p.y + 1 * u);
      ctx.closePath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 1.6 * u, p.y - 1 * u);
      ctx.lineTo(p.x + 1.6 * u, p.y + 1 * u);
      ctx.closePath();
      ctx.fillStyle = css(i % 4 ? kt.a : kt.b, f);
      ctx.fill();
    }
  } else {
    const n = kt.tail.length;
    for (const [off, c] of [[-1.3, kt.a], [1.3, kt.b]] as const) {
      ctx.strokeStyle = css(c, 0.85 * f);
      ctx.lineWidth = 1 * u;
      ctx.beginPath();
      kt.tail.forEach((p, i) => {
        const x = p.x + off * u * (1 - i / n);
        if (i) ctx.lineTo(x, p.y);
        else ctx.moveTo(x, p.y);
      });
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(kt.x, kt.y);
  ctx.rotate(kt.tilt);
  const su = u * 0.95;
  ctx.scale(su, su);
  ctx.globalAlpha = f;
  if (kt.style === 0) {
    const top: Pt = { x: 0, y: -7 };
    const right: Pt = { x: 5, y: -1.8 };
    const bottom: Pt = { x: 0, y: 8 };
    const left: Pt = { x: -5, y: -1.8 };
    const mid: Pt = { x: 0, y: -1.8 };
    const tri = (p: Pt, q: Pt, c: RGB) => {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.lineTo(mid.x, mid.y);
      ctx.closePath();
      ctx.fillStyle = css(c);
      ctx.fill();
    };
    tri(top, right, kt.a);
    tri(right, bottom, kt.b);
    tri(bottom, left, kt.a);
    tri(left, top, kt.b);
    ctx.beginPath();
    ctx.arc(0, 0.6, 1.5, 0, TAU);
    ctx.fillStyle = css(kt.c);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(right.x, right.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.lineTo(left.x, left.y);
    ctx.closePath();
    ctx.strokeStyle = css(darken(kt.a, 0.45), 0.6);
    ctx.lineWidth = 0.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.strokeStyle = css(darken(kt.b, 0.5), 0.45);
    ctx.lineWidth = 0.4;
    ctx.stroke();
  } else {
    // A butterfly kite.
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sx * 3.8, -2.4, 4.4, 3.3, -sx * 0.45, 0, TAU);
      ctx.fillStyle = css(kt.a);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(sx * 2.8, 2.6, 2.9, 2.3, sx * 0.5, 0, TAU);
      ctx.fillStyle = css(kt.b);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx * 4.6, -2.8, 1.3, 0, TAU);
      ctx.fillStyle = css(kt.c);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx * 3, 3, 0.8, 0, TAU);
      ctx.fillStyle = css(lighten(kt.a, 0.5));
      ctx.fill();
    }
    const body = rgb(0x3a3040);
    ctx.beginPath();
    ctx.ellipse(0, 0.2, 0.9, 4.8, 0, 0, TAU);
    ctx.fillStyle = css(body);
    ctx.fill();
    ctx.strokeStyle = css(body);
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    for (const sx of [-1, 1]) {
      ctx.moveTo(sx * 0.4, -4.4);
      ctx.quadraticCurveTo(sx * 1.4, -6.6, sx * 2.4, -7.4);
    }
    ctx.stroke();
  }
  ctx.restore();
}

const kites: Surprise = {
  id: "kites",
  line: "Kites are up on the wind",
  fits: (s) => dry(s) && !dark(s),
  start(st) {
    const s = st.scene;
    const u = s.u;
    const wdir = windDir(s);
    const calm = calmWalkers(st).sort((a, b) => a.x - b.x);
    const flyers: Walker[] = [];
    if (calm.length) {
      const first = wdir > 0 ? calm[0] : calm[calm.length - 1];
      flyers.push(first);
      const other = calm.filter((w) => w !== first && Math.abs(w.x - first.x) > 26 * u);
      if (other.length) flyers.push(pick(rand, other));
    }
    let guest: Walker | null = null;
    if (!flyers.length) {
      // Nobody free: someone comes along with a kite.
      guest = st.join({ guest: true, side: wdir > 0 ? -1 : 1 });
      guest.goal = { x: s.W * (wdir > 0 ? 0.25 : 0.75), y: range(rand, s.bandTop, s.bandBottom), then: "idle", seconds: 99, face: wdir };
      guest.state = "goto";
      flyers.push(guest);
    }
    const colors = [...KITE_COLORS].sort(() => rand() - 0.5);
    const list: Kite[] = flyers.map((w, i) => {
      if (w !== guest) {
        hold(w, wdir);
        say(w, "alert", 1.4, i * 0.3);
      }
      const h = handOf(w, s);
      const ty = Math.max(10 * u, s.bandTop - 140 * u, s.horizon * (i ? 0.52 : 0.3) + range(rand, -0.04, 0.04) * s.horizon);
      return {
        w,
        style: (i % 2) as 0 | 1,
        a: s.tint(rgb(colors[i * 3]), 0.35),
        b: s.tint(rgb(colors[i * 3 + 1]), 0.35),
        c: s.tint(rgb(colors[i * 3 + 2]), 0.35),
        tx: clamp(h.x + wdir * range(rand, 32, 52) * u, s.W * 0.1, s.W * 0.9),
        ty,
        x: h.x,
        y: h.y,
        tilt: 0,
        phase: rand() * TAU,
        mode: "wait",
        since: 0,
        vx: 0,
        vy: 0,
        fade: 0,
        tail: Array.from({ length: 8 }, () => ({ x: h.x, y: h.y })),
      };
    });
    let age = 0;
    let gust = 0;
    let step = 0;
    let sent = false;
    const GUSTS = [5, 8.6, 12.2];
    return {
      update(dt, t) {
        age += dt;
        gust *= 1 - Math.min(1, dt * 0.9);
        if (step < GUSTS.length && age > GUSTS[step]) {
          step++;
          gust = 1;
          st.gust(wdir * 20 * u);
          st.sfx("kite-snap", list[0]?.x ?? s.W / 2);
          for (const kt of list) {
            if (kt.mode !== "fly") continue;
            kt.w.happy = 1.6;
            say(kt.w, pick(rand, ["sparkle", "note", "heart"] as const), 1.6, range(rand, 0, 0.4));
          }
        }
        if (age > 3.4 && age - dt <= 3.4) {
          const flying = list.filter((kt) => kt.mode === "fly");
          if (flying.length) watch(st, flying[0].tx, "heart", flyers);
        }
        if (age > 14.2 && age - dt <= 14.2) st.spark(speaker(st, flyers[0]), undefined, "kites");
        for (const kt of list) {
          const w = kt.w;
          if (kt.mode === "wait") {
            if (!alive(st, w) || age > 9) kt.mode = "done";
            else if (holding(st, w)) {
              kt.mode = "fly";
              kt.since = age;
              w.dir = wdir;
            }
            continue;
          }
          if (kt.mode === "fly") {
            if (!holding(st, w)) {
              // Let go: the kite sails off on its own.
              kt.mode = "free";
              kt.vx = wdir * 14 * u;
              kt.vy = -6 * u;
            } else {
              w.timer = 99;
              w.dir = wdir;
              const h = handOf(w, s);
              const up = win(age, kt.since, 3.2);
              const down = win(age, 15.4, 2.8);
              const p = up * (1 - down);
              const fx = kt.tx + Math.sin(t * 0.9 + kt.phase) * 7 * u + wdir * gust * 6 * u;
              const fy = kt.ty + Math.sin(t * 1.7 + kt.phase) * 4 * u - gust * 9 * u;
              kt.x = lerp(h.x, fx, p) + Math.sin(t * 5 + kt.phase) * 3 * u * Math.sin(up * Math.PI);
              kt.y = lerp(h.y, fy, p);
              kt.tilt = Math.sin(t * 1.9 + kt.phase) * 0.22 + wdir * 0.12 + gust * 0.18 * Math.sin(t * 9);
              kt.fade = clamp(p / 0.12, 0, 1);
              if (age > 15.4 && down >= 1) {
                kt.mode = "done";
                if (w === guest) sendOff(st, w);
                else release(st, w, "heart");
              }
            }
          }
          if (kt.mode === "free") {
            kt.x += kt.vx * dt;
            kt.y += kt.vy * dt;
            kt.tilt += dt * 1.5 * wdir;
            kt.fade -= dt * 0.35;
            if (kt.fade <= 0 || kt.y < -24 * u || kt.x < -24 * u || kt.x > s.W + 24 * u) kt.mode = "done";
          }
          if (kt.mode === "fly" || kt.mode === "free") {
            const ly = kt.style === 0 ? 8 : 5;
            const su = u * 0.95;
            const head = kt.tail[0];
            head.x = kt.x - Math.sin(kt.tilt) * ly * su;
            head.y = kt.y + Math.cos(kt.tilt) * ly * su;
            const seg = 3.2 * u;
            for (let i = 1; i < kt.tail.length; i++) {
              const p = kt.tail[i];
              const q = kt.tail[i - 1];
              p.x += (wdir * 18 * u + Math.sin(t * 6 + i * 0.8 + kt.phase) * 10 * u) * dt;
              p.y += 9 * u * dt;
              const dx = p.x - q.x;
              const dy = p.y - q.y;
              const m = Math.hypot(dx, dy) || 1;
              p.x = q.x + (dx / m) * seg;
              p.y = q.y + (dy / m) * seg;
            }
          }
        }
        if (guest && !sent && age > 18.6) {
          sent = true;
          sendOff(st, guest);
        }
        return age < 30 && (age < 4 || list.some((kt) => kt.mode !== "done"));
      },
      draw(ctx, layer, t) {
        if (layer !== "ground") return;
        for (const kt of list) {
          if (kt.mode !== "fly" && kt.mode !== "free") continue;
          ctx.strokeStyle = css(s.tint(rgb(0xf8f4ec), 0.3), 0.75 * kt.fade);
          ctx.lineWidth = 0.45;
          ctx.beginPath();
          if (kt.mode === "fly") {
            const h = handOf(kt.w, s);
            const dist = Math.hypot(kt.x - h.x, kt.y - h.y);
            const sag = dist * 0.12 * (1 - gust * 0.6);
            ctx.moveTo(h.x, h.y);
            ctx.quadraticCurveTo((h.x + kt.x) / 2, (h.y + kt.y) / 2 + sag, kt.x, kt.y);
          } else {
            ctx.moveTo(kt.x, kt.y);
            ctx.quadraticCurveTo(kt.x - wdir * 4 * u, kt.y + 14 * u, kt.x - wdir * 2 * u + Math.sin(t * 3) * 3 * u, kt.y + 26 * u);
          }
          ctx.stroke();
          drawKite(ctx, kt, u);
        }
      },
      tap(tx, ty) {
        const hit = list.find((kt) => kt.fade > 0.2 && Math.hypot(kt.x - tx, kt.y - ty) < 15 * u);
        if (!hit) return false;
        gust = 1;
        st.gust(wdir * 22 * u);
        st.sfx("kite-snap", hit.x);
        st.burst(hit.x, hit.y, 8, { kind: "sparkle", speed: 16 * u, life: 0.8, layer: "front" });
        return true;
      },
    };
  },
};

// --- a giant dandelion ------------------------------------------------------------------------

type Fluff = { x: number; y: number; vx: number; vy: number; drift: number; rise: number; age: number; phase: number; land: number; size: number };

/** Adds one floating seed to the current path: its stalk and the fan of fine hairs on top. */
function fluffPath(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number) {
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  const tx = x + 3.2 * size * sn;
  const ty = y - 3.2 * size * c;
  ctx.moveTo(x, y);
  ctx.lineTo(tx, ty);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + 0.35 + (i / 6) * (Math.PI - 0.7);
    const lx = Math.cos(a) * 2.6 * size;
    const ly = Math.sin(a) * 2.6 * size;
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + lx * c - ly * sn, ty + lx * sn + ly * c);
  }
}

function leafPath(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number) {
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const nx = -dy;
  const ny = dx;
  const pts: Pt[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const w = len * 0.17 * Math.sin(Math.PI * Math.min(1, f * 1.15)) * (i % 2 ? 1 : 0.55);
    pts.push({ x: x + dx * len * f + nx * w, y: y + dy * len * f + ny * w });
  }
  for (let i = steps - 1; i > 0; i--) {
    const f = i / steps;
    const w = len * 0.17 * Math.sin(Math.PI * Math.min(1, f * 1.15)) * (i % 2 ? 0.55 : 1);
    pts.push({ x: x + dx * len * f - nx * w, y: y + dy * len * f - ny * w });
  }
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

const dandelion: Surprise = {
  id: "dandelion",
  line: "A giant dandelion is letting go",
  fits: (s) => !dark(s) && dry(s),
  start(st) {
    const s = st.scene;
    const u = s.u;
    const wdir = windDir(s);
    // Grow where nobody is standing.
    let bx = s.W / 2;
    let best = -1;
    for (let i = 0; i < 8; i++) {
      const x = range(rand, 0.18, 0.82) * s.W;
      const d = st.walkers.reduce((m, w) => Math.min(m, Math.abs(w.x - x)), s.W);
      if (d > best) {
        best = d;
        bx = x;
      }
    }
    const by = s.bandTop + 1.5 * u;
    const stemH = Math.max(24 * u, Math.min(56 * u, by - Math.max(8 * u, s.horizon * 0.3) - 12 * u));
    const R = 11 * u;
    const seeds = Array.from({ length: 52 }, (_, i) => ({ a: (i / 52) * TAU + range(rand, -0.05, 0.05), r: range(rand, 0.72, 1), out: i % 5 < 3 ? range(rand, 8.4, 9.6) : range(rand, 9.6, 13.2), gone: false }));
    const flying: Fluff[] = [];
    const leaf = s.tint(rgb(0x5aa04a), 0.6);
    const stemC = s.tint(rgb(0x6ab05a), 0.6);
    const yellow = s.tint(rgb(0xffd23a), 0.35);
    const orange = s.tint(rgb(0xf5a623), 0.35);
    const fluffC = s.tint(rgb(0xffffff), 0.3);
    const seedC = s.tint(rgb(0x8a6a4a), 0.4);
    let age = 0;
    let gust = 0;
    let step = 0;
    let catcher: Walker | null = null;
    const headAt = (t: number) => {
      const grow = win(age, 0, 3.2);
      const wilt = win(age, 14, 2.4);
      const h = stemH * grow * (1 - wilt * 0.35);
      const sway = Math.sin(t * 0.9) * 1.6 * u + gust * wdir * 5 * u + wilt * wdir * 10 * u;
      return { x: bx + sway, y: by - h + wilt * 6 * u, grow, wilt };
    };
    const hop = () => {
      const w = calmWalker(st);
      if (!w) return;
      catcher = w;
      w.vz = 70 * u;
      say(w, pick(rand, ["star", "flower"] as const), 1.6);
      const h = headOf(w, s);
      st.burst(h.x, h.y - 4 * u, 4, { kind: "sparkle", speed: 10 * u, life: 0.7, hue: 0.15 });
    };
    return {
      update(dt, t) {
        age += dt;
        gust *= 1 - Math.min(1, dt * 0.7);
        if (step === 0 && age > 1.2) {
          step = 1;
          st.gather(bx, 6.5, 26);
        }
        if (step === 1 && age > 4.2) {
          step = 2;
          watch(st, bx, "flower");
        }
        if (step === 2 && age > 8.4) {
          step = 3;
          gust = 1;
          st.gust(wdir * 26 * u);
          watch(st, bx, "sparkle");
        }
        if (step === 3 && age > 10.6) {
          step = 4;
          hop();
        }
        if (step === 4 && age > 12.4) {
          step = 5;
          hop();
        }
        if (step === 5 && age > 14.6) {
          step = 6;
          st.spark(speaker(st, catcher), undefined, "dandelion");
        }
        const head = headAt(t);
        for (const sd of seeds) {
          if (sd.gone || age < sd.out) continue;
          sd.gone = true;
          const lander = chance(rand, 0.18);
          flying.push({
            x: head.x + Math.cos(sd.a) * sd.r * R,
            y: head.y + Math.sin(sd.a) * sd.r * R,
            vx: wdir * range(rand, 8, 18) * u + Math.cos(sd.a) * 8 * u,
            vy: Math.sin(sd.a) * 6 * u - range(rand, 3, 9) * u,
            drift: range(rand, 12, 24) * u,
            rise: lander ? range(rand, 5, 8) * u : -range(rand, 2, 7) * u,
            age: 0,
            phase: rand() * TAU,
            land: lander ? range(rand, s.groundTop + 3 * u, s.H - 2 * u) : Infinity,
            size: range(rand, 0.85, 1.25) * u,
          });
        }
        for (let i = flying.length - 1; i >= 0; i--) {
          const f = flying[i];
          f.age += dt;
          f.vx += (wdir * f.drift - f.vx) * dt * 0.7;
          f.vy += (f.rise - f.vy) * dt * 0.8;
          f.x += (f.vx + Math.sin(f.age * 3 + f.phase) * 4 * u) * dt;
          f.y += (f.vy + Math.cos(f.age * 2.3 + f.phase) * 3 * u) * dt;
          if (f.y >= f.land) {
            // A seed that came down plants a flower.
            if (f.x > 4 && f.x < s.W - 4) st.grow(f.x, f.land);
            flying.splice(i, 1);
          } else if (f.x < -10 || f.x > s.W + 10 || f.y < -10 || f.age > 16) flying.splice(i, 1);
        }
        return age < 26 && (age < 16.6 || flying.length > 0);
      },
      draw(ctx, layer, t) {
        if (layer === "front") {
          if (!flying.length) return;
          ctx.lineCap = "round";
          ctx.strokeStyle = css(fluffC, 0.85);
          ctx.lineWidth = 0.4;
          ctx.beginPath();
          for (const f of flying) fluffPath(ctx, f.x, f.y, f.size, Math.atan2(f.vy, Math.abs(f.vx) + 1) * 0.2 * Math.sign(f.vx || 1) + Math.sin(f.age * 3 + f.phase) * 0.25);
          ctx.stroke();
          ctx.strokeStyle = css(seedC, 0.9);
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          for (const f of flying) {
            ctx.moveTo(f.x, f.y);
            ctx.lineTo(f.x, f.y + 1.5 * f.size);
          }
          ctx.stroke();
          return;
        }
        if (layer !== "ground") return;
        const head = headAt(t);
        if (head.grow <= 0 || head.wilt >= 1) return;
        ctx.save();
        ctx.globalAlpha = 1 - head.wilt;
        ctx.lineCap = "round";
        // A rosette of toothed leaves.
        ctx.fillStyle = css(leaf);
        for (const [ang, len] of [[Math.PI + 0.22, 1], [Math.PI + 0.6, 0.8], [-0.22, 0.95], [-0.62, 0.75]] as const) {
          leafPath(ctx, bx, by, ang, 12 * u * len * head.grow);
          ctx.fill();
        }
        ctx.strokeStyle = css(stemC);
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + (head.x - bx) * 0.25, by - (by - head.y) * 0.55, head.x, head.y);
        ctx.stroke();
        ctx.strokeStyle = css(lighten(stemC, 0.35), 0.6);
        ctx.lineWidth = 0.4 * u;
        ctx.beginPath();
        ctx.moveTo(bx - 0.4 * u, by - 2 * u);
        ctx.quadraticCurveTo(bx + (head.x - bx) * 0.25 - 0.4 * u, by - (by - head.y) * 0.55, head.x - 0.4 * u, head.y + 2 * u);
        ctx.stroke();
        const open = win(age, 3, 1.4) * (1 - win(age, 5.6, 0.8));
        const clock = win(age, 6, 1.6);
        if (age < 4.4) {
          // The bud.
          ctx.globalAlpha = (1 - head.wilt) * (1 - open);
          ctx.fillStyle = css(darken(stemC, 0.1));
          ctx.beginPath();
          ctx.ellipse(head.x, head.y - 1.2 * u * head.grow, 1.7 * u * head.grow, 2.6 * u * head.grow, 0, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 1 - head.wilt;
        }
        if (open > 0) {
          ctx.lineWidth = 1.6 * u;
          for (const [c, len] of [[yellow, 0.62], [orange, 0.36]] as const) {
            ctx.strokeStyle = css(c);
            ctx.beginPath();
            for (let i = 0; i < 26; i++) {
              const a = (i / 26) * TAU + (len < 0.5 ? 0.12 : 0);
              const rr = R * len * open * (i % 2 ? 0.86 : 1);
              ctx.moveTo(head.x + Math.cos(a) * 1.2 * u, head.y + Math.sin(a) * 1.2 * u);
              ctx.lineTo(head.x + Math.cos(a) * rr, head.y + Math.sin(a) * rr);
            }
            ctx.stroke();
          }
        }
        if (clock > 0) {
          // The seed clock: a soft white ball of tiny parachutes.
          glow(ctx, head.x, head.y, R * 1.25, fluffC, 0.28 * clock * (1 - head.wilt));
          ctx.strokeStyle = css(fluffC, 0.5 * clock);
          ctx.lineWidth = 0.35;
          ctx.beginPath();
          for (const sd of seeds) {
            if (sd.gone) continue;
            const r = sd.r * R * clock;
            ctx.moveTo(head.x + Math.cos(sd.a) * 1.4 * u, head.y + Math.sin(sd.a) * 1.4 * u);
            ctx.lineTo(head.x + Math.cos(sd.a) * r, head.y + Math.sin(sd.a) * r);
          }
          ctx.stroke();
          ctx.strokeStyle = css(fluffC, 0.85 * clock);
          ctx.lineWidth = 0.4;
          ctx.beginPath();
          for (const sd of seeds) {
            if (sd.gone) continue;
            const r = sd.r * R * clock;
            const tx = head.x + Math.cos(sd.a) * r;
            const ty = head.y + Math.sin(sd.a) * r;
            for (let i = 0; i < 5; i++) {
              const a = sd.a + (i / 4 - 0.5) * 2;
              ctx.moveTo(tx, ty);
              ctx.lineTo(tx + Math.cos(a) * 2.4 * u * clock, ty + Math.sin(a) * 2.4 * u * clock);
            }
          }
          ctx.stroke();
          ctx.fillStyle = css(darken(stemC, 0.2));
          ctx.beginPath();
          ctx.arc(head.x, head.y, 1.4 * u, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      },
      tap(tx, ty) {
        const head = headAt(age);
        if (Math.hypot(tx - head.x, ty - head.y) > R * 1.8) return false;
        gust = 1;
        st.gust(wdir * 24 * u);
        st.sfx("paper-flutter", head.x);
        for (let i = 0; i < 6; i++) {
          const a = rand() * TAU;
          flying.push({
            x: head.x + Math.cos(a) * R * 0.6,
            y: head.y + Math.sin(a) * R * 0.6,
            vx: wdir * range(rand, 10, 20) * u,
            vy: -range(rand, 4, 10) * u,
            drift: range(rand, 12, 22) * u,
            rise: -range(rand, 2, 6) * u,
            age: 0,
            phase: rand() * TAU,
            land: Infinity,
            size: range(rand, 0.9, 1.25) * u,
          });
        }
        return true;
      },
    };
  },
};

// --- a shaken snow globe ----------------------------------------------------------------------

type Flake = { x: number; y: number; vx: number; vy: number; r: number; floor: number; phase: number; landed: number; star: boolean };

const snowGlobe: Surprise = {
  id: "globe",
  line: "Someone shook the snow globe",
  fits: anyScene,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const flakes: Flake[] = [];
    const drag = 1.6;
    const fall = s.H / 9;
    const g = fall * drag;
    const cx = s.W / 2;
    const cy = s.H * 0.5;
    const wobbled = new Set<Walker>();
    const snow = s.tint(rgb(0xffffff), 0.25);
    const glass = s.tint(rgb(0xd8ecff), 0.2);
    let age = 0;
    let step = 0;
    let catcher: Walker | null = null;
    return {
      update(dt, t) {
        age += dt;
        if (step === 0 && age > 0.5) {
          step = 1;
          watch(st, cx, "question");
        }
        if (step === 1 && age > 1.2) {
          // The shake: snow swirls up from the ground and everyone wobbles.
          step = 2;
          for (let i = 0; i < 150; i++) {
            flakes.push({
              x: rand() * s.W,
              y: range(rand, s.groundTop, s.H),
              vx: range(rand, -1, 1) * s.W * 0.6,
              vy: -range(rand, 0.5, 1.2) * s.H * drag,
              r: range(rand, 0.45, 1.25) * u,
              floor: range(rand, s.groundTop + 2, s.H - 1),
              phase: rand() * TAU,
              landed: -1,
              star: i < 12,
            });
          }
          for (const w of st.walkers) {
            if (w.guest || ["held", "fall", "beamed", "eat"].includes(w.state)) continue;
            wobbled.add(w);
            w.vz = range(rand, 30, 60) * u;
            say(w, "swirl", 2.2, range(rand, 0, 0.3));
          }
        }
        if (age > 1.2 && age < 2.8) st.shake(1.4 - (age - 1.2) * 0.6);
        const wob = age > 1.2 ? Math.max(0, 1 - (age - 1.2) / 2.6) : 0;
        for (const w of wobbled) {
          if (!alive(st, w) || ["held", "fall", "beamed"].includes(w.state)) {
            wobbled.delete(w);
            continue;
          }
          w.spin = Math.sin(t * 11 + w.id * 1.7) * 0.34 * wob;
        }
        if (step >= 2 && wob === 0) wobbled.clear();
        if (step === 2 && age > 6.5) {
          step = 3;
          watch(st, cx, "sparkle");
        }
        if (step === 3 && age > 9.5) {
          step = 4;
          // Someone catches a flake.
          catcher = calmWalker(st);
          if (catcher) {
            catcher.vz = 60 * u;
            say(catcher, "star", 1.8);
            const h = headOf(catcher, s);
            st.burst(h.x, h.y - 4 * u, 5, { kind: "sparkle", speed: 10 * u, life: 0.7, hue: 0.58 });
          }
        }
        if (step === 4 && age > 13.5) {
          step = 5;
          st.spark(speaker(st, catcher), undefined, "globe");
        }
        const sw = age > 1.2 ? Math.max(0, 1 - (age - 1.2) / 3.2) : 0;
        for (let i = flakes.length - 1; i >= 0; i--) {
          const f = flakes[i];
          if (f.landed >= 0) {
            f.landed += dt;
            if (f.landed > 2.4) flakes.splice(i, 1);
            continue;
          }
          f.vx += (-(f.y - cy) * 1.8 * sw + Math.sin(age * 1.9 + f.phase) * 14 * u) * dt;
          f.vy += ((f.x - cx) * 0.9 * sw + g) * dt;
          f.vx *= 1 - Math.min(1, drag * dt);
          f.vy *= 1 - Math.min(1, drag * dt);
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          if (f.x < -4) f.x += s.W + 8;
          else if (f.x > s.W + 4) f.x -= s.W + 8;
          if (f.vy > 0 && f.y >= f.floor && age > 3) f.landed = 0;
        }
        return age < 24 && (age < 16.6 || flakes.length > 0);
      },
      draw(ctx, layer, t) {
        if (layer !== "front") return;
        ctx.fillStyle = css(snow, 0.92);
        ctx.beginPath();
        for (const f of flakes) {
          if (f.star || f.landed >= 0) continue;
          ctx.moveTo(f.x + f.r, f.y);
          ctx.arc(f.x, f.y, f.r, 0, TAU);
        }
        ctx.fill();
        for (const f of flakes) {
          if (f.landed < 0) continue;
          ctx.fillStyle = css(snow, 0.85 * (1 - f.landed / 2.4));
          ctx.fillRect(f.x - f.r, f.y - f.r * 0.5, f.r * 2, f.r);
        }
        ctx.strokeStyle = css(snow, 0.95);
        ctx.lineWidth = 0.45;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (const f of flakes) {
          if (!f.star || f.landed >= 0) continue;
          const a0 = t * 0.8 + f.phase;
          const r = f.r * 2.6;
          for (let i = 0; i < 3; i++) {
            const a = a0 + (i * Math.PI) / 3;
            ctx.moveTo(f.x - Math.cos(a) * r, f.y - Math.sin(a) * r);
            ctx.lineTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r);
          }
        }
        ctx.stroke();
        // The curved glass all around, and its reflections.
        const gl = win(age, 0, 1) * (1 - win(age, 14.5, 2));
        if (gl <= 0) return;
        const M = Math.hypot(s.W, s.H) / 2;
        const vg = ctx.createRadialGradient(cx, s.H * 0.55, M * 0.55, cx, s.H * 0.55, M * 1.05);
        vg.addColorStop(0, css(glass, 0));
        vg.addColorStop(0.6, css(glass, 0.12 * gl));
        vg.addColorStop(1, css(WHITE, 0.42 * gl));
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, s.W, s.H);
        const ex = s.W * 0.56;
        const ey = s.H * 0.6;
        const ecy = s.H * 0.62;
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = css(WHITE, 0.16 * gl);
        ctx.lineWidth = 8 * u;
        ctx.beginPath();
        ctx.ellipse(cx, ecy, ex, ey, 0, Math.PI * 1.1, Math.PI * 1.34);
        ctx.stroke();
        ctx.strokeStyle = css(WHITE, 0.42 * gl);
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath();
        ctx.ellipse(cx, ecy, ex * 0.95, ey * 0.95, 0, Math.PI * 1.12, Math.PI * 1.3);
        ctx.stroke();
        ctx.strokeStyle = css(WHITE, 0.14 * gl);
        ctx.lineWidth = 4 * u;
        ctx.beginPath();
        ctx.ellipse(cx, ecy, ex, ey, 0, Math.PI * 1.7, Math.PI * 1.8);
        ctx.stroke();
        ctx.restore();
        drawSparkle(ctx, cx + Math.cos(Math.PI * 1.3) * ex * 0.95, ecy + Math.sin(Math.PI * 1.3) * ey * 0.95, 3.5 * u, 0.58, 0.8 * gl * (0.7 + 0.3 * Math.sin(t * 3)));
      },
      tap(tx, ty) {
        if (ty > s.groundTop) return false;
        st.shake(0.8);
        st.sfx("star-chime", tx);
        for (let i = 0; i < 16; i++) {
          flakes.push({
            x: tx + range(rand, -18, 18) * u,
            y: ty + range(rand, -10, 10) * u,
            vx: range(rand, -18, 18) * u,
            vy: -range(rand, 12, 28) * u,
            r: range(rand, 0.6, 1.3) * u,
            floor: range(rand, s.groundTop + 2, s.H - 1),
            phase: rand() * TAU,
            landed: -1,
            star: i < 3,
          });
        }
        return true;
      },
    };
  },
};

// --- a picnic -----------------------------------------------------------------------------------

type Bite = { kind: TreatKind; x: number; y: number; at: number; left: number; eater: Walker | null; eat: number };
type Seat = { x: number; y: number; face: 1 | -1 };

const picnic: Surprise = {
  id: "picnic",
  line: "Picnic time",
  fits: (s) => dry(s) && !dark(s),
  start(st) {
    const s = st.scene;
    const u = s.u;
    const calm = calmWalkers(st);
    const mean = calm.length ? calm.reduce((n, w) => n + w.x, 0) / calm.length : s.W / 2;
    const cx = clamp(mean + range(rand, -0.06, 0.06) * s.W, s.W * 0.28, s.W * 0.72);
    const band = s.bandBottom - s.bandTop;
    const cy = s.bandTop + band * 0.52;
    const bw = 21 * u;
    const bd = Math.max(7 * u, band * 0.5);
    const cloth = s.tint(rgb(pick(rand, [0xe8505a, 0x4a86e0, 0x4ab07a, 0xf0a030, 0xb070d8])), 0.45);
    const plain = s.tint(rgb(0xfff8ee), 0.45);
    const wicker = s.tint(rgb(0xc08a4a), 0.5);
    const corner = (fu: number, fv: number): Pt => ({ x: cx + (fu * 2 - 1) * bw * (0.88 + 0.12 * fv), y: cy - bd / 2 + bd * fv });
    const seats: Seat[] = [
      { x: cx - bw - 6 * u, y: cy + bd * 0.1, face: 1 },
      { x: cx + bw + 6 * u, y: cy + bd * 0.1, face: -1 },
      { x: cx - bw * 0.42, y: cy - bd * 0.5 - 1.5 * u, face: 1 },
      { x: cx + bw * 0.42, y: cy - bd * 0.5 - 1.5 * u, face: -1 },
    ];
    const open = [true, true, true, true];
    const guests: { w: Walker; seat: Seat }[] = [];
    const takeSeat = (w: Walker) => {
      const i = (w.x < cx ? [0, 2, 3, 1] : [1, 3, 2, 0]).find((j) => open[j]);
      if (i === undefined) return null;
      open[i] = false;
      return seats[i];
    };
    const invite = (w: Walker) => {
      const seat = takeSeat(w);
      if (!seat) return;
      w.goal = { x: seat.x, y: clamp(seat.y, s.bandTop, s.bandBottom), then: "sit", seconds: 40, face: seat.face };
      w.state = "goto";
      w.target = null;
      w.hurry = 2.5;
      say(w, pick(rand, ["heart", "yum", "alert"] as const), 1.4, range(rand, 0, 0.4));
      guests.push({ w, seat });
    };
    calm
      .filter((w) => Math.abs(w.x - cx) < s.W * 0.55)
      .sort((a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx))
      .slice(0, 4)
      .sort((a, b) => a.x - b.x)
      .forEach(invite);
    let visitor: Walker | null = null;
    if (!guests.length) {
      // Nobody free nearby: a visitor smells the picnic and comes over.
      visitor = st.join({ guest: true, side: cx < s.W / 2 ? -1 : 1 });
      invite(visitor);
    }
    const basket = { x: cx + bw * 0.62, y: cy + bd * 0.28 };
    const bites: Bite[] = [
      [-0.6, 0.15],
      [-0.22, -0.2],
      [0.12, 0.25],
      [0.3, -0.22],
    ].map(([fx, fy], i) => ({ kind: treatFor(s), x: cx + fx * bw, y: cy + fy * bd, at: 3.4 + i * 0.4, left: 1, eater: null, eat: 0 }));
    const busy = new Map<Walker, number>();
    const seated = (g: { w: Walker; seat: Seat }) => alive(st, g.w) && g.w.state === "sit" && Math.abs(g.w.x - g.seat.x) < 4 * u;
    let age = 0;
    let step = 0;
    return {
      update(dt) {
        age += dt;
        for (const g of guests) {
          const w = g.w;
          if (!seated(g) || (busy.get(w) ?? 0) > age || bites.some((b) => b.eater === w && b.left > 0)) continue;
          const b = bites.filter((o) => !o.eater && o.left > 0 && age > o.at + 0.6).sort((p, q) => Math.abs(p.x - w.x) - Math.abs(q.x - w.x))[0];
          if (!b) continue;
          b.eater = w;
          b.eat = 0;
          say(w, "yum", 2.2);
          w.happy = 2.6;
        }
        for (const b of bites) {
          if (!b.eater || b.left <= 0) continue;
          b.eat += dt;
          b.left = Math.max(0, 1 - b.eat / 2.4);
          if (b.left > 0) continue;
          const w = b.eater;
          busy.set(w, age + 1.2);
          if (!alive(st, w)) continue;
          say(w, chance(rand, 0.5) ? "heart" : "tea", 1.8);
          const h = headOf(w, s);
          st.burst(h.x, h.y, 5, { kind: "sparkle", speed: 12 * u, life: 0.7, hue: 0.95 });
        }
        if (step === 0 && age > 12.8) {
          step = 1;
          st.spark(speaker(st, guests.find((g) => seated(g))?.w ?? guests[0]?.w), undefined, "picnic");
        }
        if (step === 1 && age > 14.4) {
          // Time to pack up: leftovers vanish into the basket and everyone gets up.
          step = 2;
          for (const b of bites) {
            if (b.left <= 0 || age < b.at) continue;
            b.left = 0;
            st.burst(b.x, b.y - 2 * u, 3, { kind: "sparkle", speed: 8 * u, life: 0.6, hue: 0.12, layer: "ground" });
          }
          for (const g of guests) {
            if (g.w === visitor) sendOff(st, g.w);
            else if (alive(st, g.w) && (g.w.state === "sit" || g.w.state === "goto")) release(st, g.w, "heart");
          }
        }
        return age < 16.2;
      },
      draw(ctx, layer) {
        if (layer !== "ground") return;
        const unroll = win(age, 0.3, 1.2) * (1 - win(age, 14.6, 1.2));
        if (unroll <= 0) return;
        const quad = (u0: number, v0: number, u1: number, v1: number) => {
          const a = corner(u0, v0);
          const b = corner(u1, v0);
          const c = corner(u1, v1);
          const d = corner(u0, v1);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.lineTo(d.x, d.y);
          ctx.closePath();
        };
        ctx.fillStyle = css([10, 14, 30], 0.12);
        ctx.beginPath();
        ctx.save();
        ctx.translate(0, 1.2 * u);
        quad(0, 0, 1, unroll);
        ctx.restore();
        ctx.fill();
        ctx.fillStyle = css(plain);
        ctx.beginPath();
        quad(0, 0, 1, unroll);
        ctx.fill();
        // Gingham: darker where the stripes cross.
        const COLS = 10;
        const ROWS = 4;
        for (const [both, alpha] of [[false, 0.42], [true, 0.9]] as const) {
          ctx.fillStyle = css(cloth, alpha);
          ctx.beginPath();
          for (let j = 0; j < ROWS; j++) {
            const v0 = j / ROWS;
            if (v0 >= unroll) break;
            const v1 = Math.min((j + 1) / ROWS, unroll);
            for (let i = 0; i < COLS; i++) {
              const ci = i % 2 === 0;
              const rj = j % 2 === 0;
              if (both ? ci && rj : ci !== rj) quad(i / COLS, v0, (i + 1) / COLS, v1);
            }
          }
          ctx.fill();
        }
        ctx.strokeStyle = css(darken(cloth, 0.3), 0.5);
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        quad(0, 0, 1, unroll);
        ctx.stroke();
        if (unroll < 1) {
          const a = corner(0, unroll);
          const b = corner(1, unroll);
          ctx.lineCap = "round";
          ctx.strokeStyle = css(darken(cloth, 0.12));
          ctx.lineWidth = (1 - unroll) * 3 * u + 0.8 * u;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        // The basket.
        const bs = win(age, 1, 0.5) * (1 - win(age, 14.6, 0.8));
        if (bs > 0) {
          const lid = win(age, 3, 0.4) * (1 - win(age, 13.8, 0.4));
          ctx.save();
          ctx.translate(basket.x, basket.y);
          ctx.scale(u * bs, u * bs);
          ctx.strokeStyle = css(darken(wicker, 0.2));
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(-3.6, -5);
          ctx.quadraticCurveTo(0, -11, 3.6, -5);
          ctx.stroke();
          ctx.fillStyle = css(wicker);
          ctx.beginPath();
          ctx.roundRect(-4.8, -5, 9.6, 5.4, 1);
          ctx.fill();
          ctx.strokeStyle = css(darken(wicker, 0.3), 0.5);
          ctx.lineWidth = 0.4;
          ctx.beginPath();
          for (const yy of [-3.2, -1.4]) {
            ctx.moveTo(-4.4, yy);
            ctx.lineTo(4.4, yy);
          }
          for (let x = -3.6; x <= 3.7; x += 1.2) {
            ctx.moveTo(x, -4.6);
            ctx.lineTo(x, 0);
          }
          ctx.stroke();
          if (lid > 0) {
            ctx.fillStyle = css(cloth);
            ctx.beginPath();
            ctx.moveTo(-3, -5);
            ctx.lineTo(0, -5 - 2.2 * lid);
            ctx.lineTo(3, -5);
            ctx.fill();
          }
          ctx.fillStyle = css(darken(wicker, 0.18));
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(side * 4.8, -5);
            ctx.rotate(side * lid * 1.25);
            ctx.fillRect(side > 0 ? -4.8 : 0, -1.1, 4.8, 1.2);
            ctx.restore();
          }
          ctx.restore();
        }
        for (const b of bites) {
          if (age < b.at || b.left <= 0) continue;
          const p = win(age, b.at, 0.55);
          const x = lerp(basket.x, b.x, p);
          const y = lerp(basket.y - 6 * u, b.y, p) - Math.sin(p * Math.PI) * 10 * u;
          drawTreat(ctx, x, y, b.kind, b.left);
        }
      },
      tap(tx, ty) {
        if (Math.abs(tx - cx) > bw * 1.25 || Math.abs(ty - cy) > bd * 1.2) return false;
        st.sfx("tea-pour", cx);
        st.burst(cx, cy - 4 * u, 8, { kind: "sparkle", speed: 14 * u, life: 0.75, hue: 0.95, layer: "front" });
        return true;
      },
    };
  },
};

// --- a little concert ------------------------------------------------------------------------

type Instrument = "lute" | "drum" | "flute";

/** Where the music comes out of the instrument, for the notes. */
function soundOf(kind: Instrument, w: Walker, s: Scene): Pt {
  const k = scaleOf(w, s);
  const H = w.sp.height;
  const by = w.y - w.z - w.lift;
  if (kind === "lute") return { x: w.x + w.dir * 3 * k, y: by - H * 0.36 * k };
  if (kind === "drum") return { x: w.x + w.dir * 4.5 * k, y: by - H * 0.26 * k };
  return { x: w.x + w.dir * 12 * k, y: by - H * 0.66 * k };
}

function drawInstrument(ctx: CanvasRenderingContext2D, kind: Instrument, w: Walker, s: Scene, t: number, alpha: number) {
  const k = scaleOf(w, s);
  const H = w.sp.height;
  const wood = s.tint(rgb(0xc8884a), 0.4);
  const dark = s.tint(rgb(0x5a3a2a), 0.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(w.x, w.y - w.z - w.lift);
  ctx.scale(w.dir * k, k);
  if (kind === "lute") {
    ctx.translate(2.5, -H * 0.36);
    ctx.rotate(-0.55 + Math.sin(t * 9) * 0.05);
    ctx.fillStyle = css(dark);
    ctx.fillRect(1.5, -0.6, 8.5, 1.2);
    ctx.save();
    ctx.translate(10, 0);
    ctx.rotate(0.5);
    ctx.fillRect(0, -0.7, 2.4, 1.4);
    ctx.restore();
    ctx.fillStyle = css(wood);
    ctx.beginPath();
    ctx.ellipse(-0.5, 0, 3.6, 2.9, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2, 0, 2.2, 1.9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(dark);
    ctx.beginPath();
    ctx.arc(-0.2, 0, 0.8, 0, TAU);
    ctx.fill();
    ctx.fillRect(-2.8, -0.9, 0.5, 1.8);
    ctx.strokeStyle = css(rgb(0xfff2d8), 0.75);
    ctx.lineWidth = 0.2;
    ctx.beginPath();
    for (const yy of [-0.3, 0.3]) {
      ctx.moveTo(-2.6, yy);
      ctx.lineTo(10, yy);
    }
    ctx.stroke();
  } else if (kind === "drum") {
    ctx.translate(4.5, -H * 0.24);
    const red = s.tint(rgb(0xd84a4a), 0.4);
    ctx.fillStyle = css(red);
    ctx.beginPath();
    ctx.roundRect(-3, 0, 6, 3.6, 0.6);
    ctx.fill();
    ctx.strokeStyle = css(rgb(0xfff2d8), 0.8);
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(-3 + i * 1.5, 0.3);
      ctx.lineTo(-2.25 + i * 1.5, 3.3);
      ctx.lineTo(-1.5 + i * 1.5, 0.3);
    }
    ctx.stroke();
    ctx.fillStyle = css(s.tint(rgb(0xfff0d8), 0.4));
    ctx.beginPath();
    ctx.ellipse(0, 0, 3, 1, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = css(dark);
    ctx.lineWidth = 0.45;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const [sx, ph] of [[-1.2, 0], [1.2, Math.PI]] as const) {
      const lift = Math.max(0, Math.sin(t * 12 + ph)) * 2.6;
      ctx.moveTo(sx * 2.2, -3.4);
      ctx.lineTo(sx, -0.2 - lift);
    }
    ctx.stroke();
  } else {
    ctx.translate(2.5, -H * 0.66);
    ctx.rotate(0.14 + Math.sin(t * 4) * 0.05);
    ctx.fillStyle = css(s.tint(rgb(0xd8b878), 0.4));
    ctx.beginPath();
    ctx.roundRect(0, -0.55, 10, 1.1, 0.5);
    ctx.fill();
    ctx.fillStyle = css(dark);
    for (const x of [4, 5.5, 7, 8.5]) {
      ctx.beginPath();
      ctx.arc(x, 0, 0.25, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

const concert: Surprise = {
  id: "concert",
  line: "A little concert started",
  fits: dry,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const kind = pick(rand, ["lute", "drum", "flute"] as const);
    const calm = calmWalkers(st).sort((a, b) => Math.abs(a.x - s.W / 2) - Math.abs(b.x - s.W / 2));
    let player: Walker | null = calm[0] ?? null;
    const guestPlayer = !player;
    if (!player) player = st.join({ guest: true });
    const performer: Walker = player;
    const sx = clamp(performer.x, s.W * 0.22, s.W * 0.78);
    const band = s.bandBottom - s.bandTop;
    const fy = s.bandTop + band * 0.4;
    const sd = 7 * u;
    const sw = 15 * u;
    const fh = 2.6 * u;
    const ph = 30 * u;
    const spot = { x: sx, y: fy - sd * 0.45 };
    const face: 1 | -1 = sx < s.W / 2 ? 1 : -1;
    performer.goal = { x: spot.x, y: spot.y, then: "idle", seconds: 99, face };
    performer.state = "goto";
    performer.target = null;
    performer.hurry = 2;
    const plank = s.tint(rgb(0xd8a868), 0.5);
    const skirt = s.tint(rgb(pick(rand, [0xd84a5a, 0x4a7ad8, 0x8a5ad8, 0x3aa87a])), 0.45);
    const night = s.light.lamps;
    const dancers: Walker[] = [];
    let guest: Walker | null = null;
    let playing = false;
    let playedAt = 0;
    let beat = 0;
    let notes = 0;
    let age = 0;
    let step = 0;
    return {
      update(dt) {
        age += dt;
        if (!playing && age < 14.8 && alive(st, performer)) {
          const arrived = performer.state === "idle" && Math.abs(performer.x - spot.x) < 5 * u;
          const late = age > 4.5 && ["goto", "idle", "walk", "react", "look"].includes(performer.state);
          if (arrived || late) {
            hold(performer, face);
            playing = true;
            playedAt = age;
            say(performer, "music", 1.8);
          }
        }
        if (playing && holding(st, performer) && age < 14.8) {
          performer.timer = 99;
          performer.happy = 0.5;
          beat -= dt;
          if (beat <= 0) {
            beat = 1;
            performer.vz = 22 * u;
          }
          notes -= dt;
          if (notes <= 0) {
            notes = range(rand, 0.25, 0.45);
            const p = soundOf(kind, performer, s);
            st.burst(p.x, p.y, 1, { kind: "note", speed: 6 * u, life: 1.7, up: 12 * u, layer: "front" });
            if (chance(rand, 0.65)) st.sfx("concert-note", p.x);
          }
        }
        if (step === 0 && age > 2.4) {
          step = 1;
          watch(st, sx, "music", [performer]);
          calmWalkers(st)
            .filter((w) => w !== performer)
            .slice(0, 4)
            .forEach((w, i) => {
              const side = i % 2 ? 1 : -1;
              const gx = clamp(sx + side * (sw + 5 * u + Math.floor(i / 2) * 11 * u), 8 * u, s.W - 8 * u);
              w.goal = { x: gx, y: range(rand, fy + 3 * u, s.bandBottom), then: "dance", seconds: 11, face: gx < sx ? 1 : -1 };
              w.state = "goto";
              w.target = null;
              w.hurry = 1.6;
              dancers.push(w);
            });
        }
        if (step === 1 && age > 3.2) {
          step = 2;
          if (st.walkers.filter((w) => !w.guest).length < 5) {
            // A passerby hears the music and comes to dance.
            const g = st.join({ guest: true });
            const side = g.x < sx ? -1 : 1;
            const gx = clamp(sx + side * (sw + 18 * u), 8 * u, s.W - 8 * u);
            g.goal = { x: gx, y: range(rand, fy + 3 * u, s.bandBottom), then: "dance", seconds: 10, face: gx < sx ? 1 : -1 };
            g.state = "goto";
            guest = g;
          }
        }
        if (step === 2 && age > 14.8) {
          // The last chord, a bow, and applause.
          step = 3;
          playing = false;
          if (holding(st, performer)) {
            say(performer, "heart", 2);
            performer.vz = 40 * u;
          }
          st.burst(spot.x, spot.y - 22 * u, 18, { kind: "confetti", speed: 26 * u, gravity: 20 * u, life: 2, layer: "front", up: 10 * u });
          st.sfx("rainbow-harp", spot.x);
          for (const w of [...dancers, guest]) {
            if (!alive(st, w) || (w.state !== "dance" && w.state !== "goto")) continue;
            w.state = "react";
            w.timer = 1.8;
            w.goal = null;
            w.dir = sx >= w.x ? 1 : -1;
            say(w, pick(rand, ["star", "heart", "sparkle"] as const), 1.8, range(rand, 0, 0.3));
          }
        }
        if (step === 3 && age > 15.3) {
          step = 4;
          st.spark(speaker(st, performer), undefined, "concert");
        }
        if (step === 4 && age > 15.8) {
          step = 5;
          if (guestPlayer) sendOff(st, performer);
          else release(st, performer);
          sendOff(st, guest);
        }
        return age < 17;
      },
      draw(ctx, layer, t) {
        if (layer === "front") {
          if (night && playing) {
            // A soft spotlight on the stage.
            const a = win(age, playedAt, 0.6);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const g = ctx.createLinearGradient(0, 0, 0, fy);
            g.addColorStop(0, css(rgb(0xfff2c8), 0));
            g.addColorStop(1, css(rgb(0xfff2c8), 0.14 * a));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(spot.x - 3 * u, 0);
            ctx.lineTo(spot.x + 3 * u, 0);
            ctx.lineTo(spot.x + 12 * u, fy);
            ctx.lineTo(spot.x - 12 * u, fy);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          const show = playing ? win(age, playedAt, 0.3) : step >= 3 && step < 5 ? 1 : 0;
          if (show > 0 && holding(st, performer)) drawInstrument(ctx, kind, performer, s, t, show);
          return;
        }
        if (layer !== "ground") return;
        const e = win(age, 0, 0.7);
        const sc = (e + Math.sin(e * Math.PI) * 0.12) * (1 - win(age, 15.8, 1));
        if (sc <= 0) return;
        const back = fy - sd;
        ctx.save();
        ctx.translate(0, (fy + fh) * (1 - sc));
        ctx.scale(1, sc);
        ctx.fillStyle = css(plank);
        ctx.beginPath();
        ctx.moveTo(sx - sw * 0.92, back);
        ctx.lineTo(sx + sw * 0.92, back);
        ctx.lineTo(sx + sw, fy);
        ctx.lineTo(sx - sw, fy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = css(darken(plank, 0.3), 0.35);
        ctx.lineWidth = 0.4;
        ctx.beginPath();
        for (let i = 1; i < 6; i++) {
          const f = (i / 6) * 2 - 1;
          ctx.moveTo(sx + f * sw * 0.92, back);
          ctx.lineTo(sx + f * sw, fy);
        }
        ctx.stroke();
        ctx.fillStyle = css(darken(plank, 0.3));
        ctx.fillRect(sx - sw, fy, sw * 2, fh);
        ctx.fillStyle = css(skirt);
        ctx.beginPath();
        ctx.moveTo(sx - sw, fy);
        const n = 8;
        for (let i = 0; i < n; i++) {
          const x0 = sx - sw + (i * sw * 2) / n;
          ctx.quadraticCurveTo(x0 + sw / n, fy + fh * 1.3, x0 + (sw * 2) / n, fy);
        }
        ctx.closePath();
        ctx.fill();
        // Two posts with a string of lights, or of little flags by day.
        const post = darken(plank, 0.45);
        ctx.fillStyle = css(post);
        const lx = sx - sw * 0.88;
        const rx = sx + sw * 0.88;
        const top = back - ph;
        ctx.fillRect(lx - 0.5 * u, top, 1 * u, ph);
        ctx.fillRect(rx - 0.5 * u, top, 1 * u, ph);
        const sag = 7 * u;
        const along = (f: number): Pt => ({ x: lerp(lx, rx, f), y: top + 2 * (1 - f) * f * 2 * sag });
        ctx.strokeStyle = css(post, 0.8);
        ctx.lineWidth = 0.4;
        ctx.beginPath();
        ctx.moveTo(lx, top);
        ctx.quadraticCurveTo(sx, top + 2 * sag, rx, top);
        ctx.stroke();
        const count = 9;
        for (let i = 1; i < count; i++) {
          const p = along(i / count);
          const c = s.tint(hsl(i * 0.13 + 0.02, 0.85, 0.62), 0.25);
          if (night) {
            const on = 0.7 + 0.3 * Math.sin(t * 4 + i * 1.3);
            glow(ctx, p.x, p.y + 1 * u, 5 * u, c, 0.45 * on);
            ctx.fillStyle = css(lighten(c, 0.5));
            ctx.beginPath();
            ctx.arc(p.x, p.y + 1 * u, 1 * u, 0, TAU);
            ctx.fill();
          } else {
            ctx.fillStyle = css(c);
            ctx.beginPath();
            ctx.moveTo(p.x - 1.6 * u, p.y);
            ctx.lineTo(p.x + 1.6 * u, p.y);
            ctx.lineTo(p.x + Math.sin(t * 3 + i) * 0.4 * u, p.y + 3.4 * u);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      },
      tap(tx, ty) {
        if (Math.abs(tx - sx) > sw * 1.4 || ty < fy - ph || ty > fy + 8 * u) return false;
        st.sfx("concert-note", tx);
        st.burst(tx, ty - 4 * u, 5, { kind: "note", speed: 12 * u, life: 1.2, up: 12 * u, layer: "front" });
        return true;
      },
    };
  },
};

// --- will-o'-wisps -------------------------------------------------------------------------

type Wisp = { hx: number; hy: number; x: number; y: number; q: number; a: number; phase: number; hue: number; ang: number; lean: number; layer: Layer };

function drawWisp(ctx: CanvasRenderingContext2D, wp: Wisp, sz: number, t: number, s: Scene) {
  const c = s.tint(hsl(wp.hue, 0.75, 0.66), 0.12);
  const core = s.tint(hsl(wp.hue, 0.6, 0.9), 0.08);
  const { x, y, a } = wp;
  glow(ctx, x, y, sz * 5.5, c, 0.38 * a);
  const flick = Math.sin(t * 11 + wp.phase) * sz * 0.35 + wp.lean;
  ctx.beginPath();
  ctx.moveTo(x + flick, y - sz * 2.5);
  ctx.bezierCurveTo(x + sz * 1.15, y - sz * 1.1, x + sz * 1.05, y + sz * 0.95, x, y + sz);
  ctx.bezierCurveTo(x - sz * 1.05, y + sz * 0.95, x - sz * 1.15, y - sz * 1.1, x + flick, y - sz * 2.5);
  ctx.fillStyle = css(c, 0.7 * a);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y + sz * 0.1, sz * 0.5, 0, TAU);
  ctx.fillStyle = css(core, 0.95 * a);
  ctx.fill();
}

const wisps: Surprise = {
  id: "wisps",
  line: "Will-o'-wisps are dancing",
  fits: dark,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const n = 5;
    const far0 = s.horizon + 2 * u;
    const far1 = Math.max(far0 + 2 * u, s.groundTop - 3 * u);
    const list: Wisp[] = Array.from({ length: n }, (_, i) => ({
      hx: s.W * (0.12 + (0.76 * (i + rand() * 0.8)) / n),
      hy: range(rand, far0, far1),
      x: 0,
      y: 0,
      q: 0,
      a: 0,
      phase: rand() * TAU,
      hue: range(rand, 0.44, 0.54),
      ang: (i / n) * TAU,
      lean: 0,
      layer: "far" as Layer,
    }));
    let target: Walker | null = calmWalker(st);
    let center: Pt = target ? { x: target.x, y: target.y - 14 * u } : { x: s.W / 2, y: s.bandTop - 12 * u };
    let lifted = false;
    let turn = 0;
    let age = 0;
    let step = 0;
    return {
      update(dt, t) {
        age += dt;
        if (step === 0 && age > 2.6) {
          step = 1;
          st.lookAt(list.reduce((m, wp) => m + wp.hx, 0) / n, "question");
        }
        if (step === 1 && age > 7) {
          // They choose someone to dance around.
          step = 2;
          if (!(alive(st, target) && CALM.includes(target.state))) target = calmWalker(st);
          if (target) {
            hold(target, center.x >= target.x ? 1 : -1);
            say(target, "alert", 1.6);
          }
        }
        if (step === 2 && age > 10) {
          step = 3;
          if (holding(st, target)) {
            say(target, "sparkle", 2.4);
            target.happy = 6;
          }
          watch(st, center.x, "sparkle", [target]);
        }
        if (step === 3 && age > 13) {
          step = 4;
          if (holding(st, target)) say(target, "moon", 2);
        }
        if (step === 4 && age > 17) {
          step = 5;
          release(st, target, "heart");
          lifted = false;
        }
        if (step === 5 && age > 17.3) {
          step = 6;
          st.spark(speaker(st, target), undefined, "wisps");
        }
        if (step >= 2 && step < 5) {
          if (holding(st, target)) {
            // The wisps lift them a little off the ground.
            target.timer = 99;
            const env = win(age, 10, 1.6) * (1 - win(age, 15.4, 1.2));
            target.lift = env * (3.5 * u + Math.sin(age * 2.4) * 0.7 * u);
            lifted = env > 0;
            turn -= dt;
            if (turn <= 0 && age > 9.5) {
              turn = range(rand, 0.9, 1.6);
              target.dir = target.dir > 0 ? -1 : 1;
            }
          } else {
            // Not idle any more (tapped, held or gone): set them down.
            const was: Walker | null = target as Walker | null;
            if (lifted && alive(st, was)) was.lift = 0;
            lifted = false;
          }
        }
        if (alive(st, target) && step < 6) {
          const k = scaleOf(target, s);
          center = { x: target.x, y: target.y - target.z - target.lift - target.sp.height * k * 0.5 };
        }
        const rx = 13 * u;
        const ry = 4 * u;
        list.forEach((wp, i) => {
          const appear = win(age, 0.3 + i * 0.6, 1.2);
          const fx = wp.hx + Math.sin(t * 0.5 + wp.phase) * 6 * u;
          const fy = wp.hy + Math.sin(t * 1.6 + wp.phase) * 2 * u;
          const ang = wp.ang + age * 1.7;
          const ox = center.x + Math.cos(ang) * rx;
          const oy = center.y + Math.sin(ang) * ry + Math.sin(t * 3 + i) * 1.4 * u;
          const come = win(age, 6.2 + i * 0.3, 3);
          const go = win(age, 15.8 + i * 0.18, 2.6);
          const x = lerp(fx, ox, come) + Math.cos(ang) * 30 * u * go;
          const y = lerp(fy, oy, come) - Math.sin(come * Math.PI) * 10 * u - (55 + i * 8) * u * go;
          wp.lean = clamp((wp.x - x) * 0.6, -1.5 * u, 1.5 * u);
          wp.x = x;
          wp.y = y;
          wp.q = come;
          wp.a = appear * (1 - go);
          wp.layer = come < 0.4 ? "far" : Math.sin(ang) >= 0 ? "front" : "ground";
          if (come > 0.4 && wp.a > 0.3 && rand() < dt * 5) st.burst(x, y, 1, { kind: "sparkle", hue: wp.hue, speed: 4 * u, life: 0.8, size: 1.3, layer: wp.layer });
        });
        return age < 19.6;
      },
      draw(ctx, layer, t) {
        if (layer === "sky") return;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const wp of list) if (wp.layer === layer && wp.a > 0.01) drawWisp(ctx, wp, (1.1 + 2.5 * wp.q) * u, t, s);
        ctx.restore();
      },
      tap(tx, ty) {
        const hit = list.find((wp) => wp.a > 0.1 && Math.hypot(wp.x - tx, wp.y - ty) < 12 * u);
        if (!hit) return false;
        st.sfx("star-chime", hit.x);
        st.burst(hit.x, hit.y, 10, { kind: "sparkle", speed: 18 * u, life: 0.9, hue: hit.hue, layer: "front" });
        return true;
      },
    };
  },
};

// --- a letter by bird -----------------------------------------------------------------------

function drawBird(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, t: number, rate: number, body: RGB, u: number) {
  const flap = Math.sin(t * rate);
  const wing = (wx: number, wy: number, f: number, c: RGB) => {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(-0.3 - f * 0.9);
    ctx.beginPath();
    ctx.ellipse(-2.6, 0, 3.6, 1.4, 0, 0, TAU);
    ctx.fillStyle = css(c);
    ctx.fill();
    ctx.restore();
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * u * 0.9, u * 0.9);
  wing(-0.4, -1.4, Math.sin(t * rate + 0.4), darken(body, 0.25));
  ctx.beginPath();
  ctx.moveTo(-3.6, -0.4);
  ctx.lineTo(-7.6, -2);
  ctx.lineTo(-6.6, 0);
  ctx.lineTo(-7.6, 1.8);
  ctx.lineTo(-3.6, 0.8);
  ctx.closePath();
  ctx.fillStyle = css(darken(body, 0.15));
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, 4.4, 2.9, 0, 0, TAU);
  ctx.fillStyle = css(body);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0.6, 1, 3.2, 1.7, 0, 0, TAU);
  ctx.fillStyle = css(rgb(0xfff6ea));
  ctx.fill();
  ctx.beginPath();
  ctx.arc(3.4, -1.5, 2.3, 0, TAU);
  ctx.fillStyle = css(body);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5.4, -1.8);
  ctx.lineTo(7.4, -1.1);
  ctx.lineTo(5.4, -0.5);
  ctx.closePath();
  ctx.fillStyle = css(rgb(0xf2a03a));
  ctx.fill();
  ctx.beginPath();
  ctx.arc(4.1, -2, 0.55, 0, TAU);
  ctx.fillStyle = css(rgb(0x1a1a24));
  ctx.fill();
  ctx.beginPath();
  ctx.arc(3.9, -2.2, 0.2, 0, TAU);
  ctx.fillStyle = css(WHITE);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(4.3, -0.7, 0.6, 0, TAU);
  ctx.fillStyle = css(rgb(0xff8aa0), 0.55);
  ctx.fill();
  wing(-0.2, -1.2, flap, lighten(body, 0.1));
  ctx.restore();
}

function drawEnvelope(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, open: number, u: number, paper: RGB, seal: RGB, alpha: number) {
  const w = 5.4;
  const h = 3.6;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(u, u);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = css(darken(paper, 0.4), 0.7);
  ctx.lineWidth = 0.3;
  if (open > 0.5) {
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    ctx.lineTo(0, -h / 2 - h * 0.6 * (open - 0.5) * 2);
    ctx.lineTo(w / 2, -h / 2);
    ctx.closePath();
    ctx.fillStyle = css(darken(paper, 0.08));
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = css(paper);
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2);
  ctx.lineTo(0, 0.1);
  ctx.lineTo(w / 2, h / 2);
  ctx.stroke();
  if (open <= 0.5) {
    const f = 1 - open * 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    ctx.lineTo(0, -h / 2 + h * 0.62 * f);
    ctx.lineTo(w / 2, -h / 2);
    ctx.fillStyle = css(darken(paper, 0.05));
    ctx.fill();
    ctx.stroke();
    if (f > 0.6) {
      ctx.beginPath();
      ctx.arc(0, -h / 2 + h * 0.55 * f, 0.75, 0, TAU);
      ctx.fillStyle = css(seal);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The letter itself, unfolded: a few lines and a little drawn heart. */
function drawLetterCard(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, paper: RGB, seal: RGB, alpha: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06);
  ctx.scale(u, u);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = css(lighten(paper, 0.4));
  ctx.fillRect(-2.6, -3.2, 5.2, 6.4);
  ctx.strokeStyle = css(darken(paper, 0.4), 0.6);
  ctx.lineWidth = 0.25;
  ctx.strokeRect(-2.6, -3.2, 5.2, 6.4);
  ctx.strokeStyle = css(rgb(0x6a7aa0), 0.7);
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (const [yy, len] of [[-2.1, 3.6], [-1, 4], [0.1, 3], [1.2, 2]] as const) {
    ctx.moveTo(-1.9, yy);
    ctx.lineTo(-1.9 + len, yy);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1.4, 2.6);
  ctx.bezierCurveTo(0.4, 1.9, 0.9, 1.1, 1.4, 1.6);
  ctx.bezierCurveTo(1.9, 1.1, 2.4, 1.9, 1.4, 2.6);
  ctx.fillStyle = css(seal);
  ctx.fill();
  ctx.restore();
}

const letter: Surprise = {
  id: "letter",
  line: "A letter arrived by bird",
  fits: (s) => !dark(s) && s.wx.precip !== "storm",
  start(st) {
    const s = st.scene;
    const u = s.u;
    let target: Walker | null = calmWalker(st);
    const tx0 = target ? target.x : s.W / 2;
    const from = tx0 > s.W / 2 ? -14 * u : s.W + 14 * u;
    const out: 1 | -1 = from < 0 ? 1 : -1;
    const y0 = s.horizon * range(rand, 0.25, 0.4);
    const body = s.tint(rgb(pick(rand, [0x4a7ad8, 0x3aa8a0, 0xe86a5a, 0x8a6ad8])), 0.3);
    const paper = s.tint(rgb(0xfff5e2), 0.3);
    const seal = s.tint(rgb(0xe0485a), 0.3);
    let bx = from;
    let by = y0;
    let bdir: 1 | -1 = out;
    let lx = 0;
    let ly = 0;
    let birdGone = false;
    let env: "carried" | "falling" | "held" | "ground" | "gone" = "carried";
    let ex = from;
    let ey = y0;
    let erot = 0;
    let dropX = 0;
    let dropY = 0;
    let groundAt = 0;
    let age = 0;
    let step = 0;
    const hover = (): Pt => {
      if (alive(st, target)) return { x: target.x - out * 2 * u, y: headOf(target, s).y - 16 * u };
      return { x: tx0, y: s.bandTop - 30 * u };
    };
    return {
      update(dt, t) {
        age += dt;
        // The bird: in, a short hover over the one the letter is for, then up and away.
        if (age < 4.2) {
          const p = 1 - (1 - age / 4.2) ** 2;
          const hv = hover();
          bx = lerp(from, hv.x, p);
          by = lerp(y0, hv.y, p) - Math.sin(p * Math.PI) * 8 * u;
          bdir = hv.x >= from ? 1 : -1;
        } else if (age < 5) {
          const hv = hover();
          bx += (hv.x - bx) * Math.min(1, dt * 4);
          by = hv.y + Math.sin(t * 3) * 1 * u;
          lx = bx;
          ly = by;
        } else if (!birdGone) {
          const p = (age - 5) / 3.5;
          bdir = out;
          bx = lx + out * p * s.W * 0.9;
          by = ly - ease(p) * (ly + 30 * u) + Math.sin(p * Math.PI * 2) * 6 * u;
          if (p >= 1) birdGone = true;
        }
        if (step === 0 && age > 3.8) {
          step = 1;
          if (alive(st, target) && CALM.includes(target.state)) {
            hold(target, bx >= target.x ? 1 : -1);
            target.vz = 40 * u;
            say(target, "alert", 1.6);
          } else target = null;
          watch(st, bx, "question", [target]);
        }
        if (env === "carried") {
          ex = bx + bdir * 0.4 * u;
          ey = by + 3.6 * u;
          erot = Math.sin(t * 6) * 0.15;
          if (age > 4.6) {
            env = "falling";
            dropX = ex;
            dropY = ey;
          }
        } else if (env === "falling") {
          const fp = Math.min(1, (age - 4.6) / 1.3);
          const end = holding(st, target) ? handOf(target, s, 3.5, 0.42) : { x: dropX, y: s.bandTop + 2 * u };
          ex = lerp(dropX, end.x, fp) + Math.sin(age * 6) * 3 * u * (1 - fp);
          ey = lerp(dropY, end.y, fp * fp);
          erot = Math.sin(age * 6) * 0.6 * (1 - fp);
          if (fp >= 1) {
            if (holding(st, target)) {
              env = "held";
              target.vz = 30 * u;
              say(target, "question", 1.4);
            } else {
              env = "ground";
              groundAt = age;
              target = null;
            }
          }
        } else if (env === "held") {
          if (!holding(st, target)) {
            env = "gone";
            st.burst(ex, ey, 5, { kind: "sparkle", speed: 10 * u, life: 0.6, hue: 0.12 });
          } else {
            target.timer = 99;
            const h = handOf(target, s, 3.5, 0.42);
            ex = h.x;
            ey = h.y;
            erot = 0;
            if (step === 1 && age > 7.6) {
              step = 2;
              say(target, "book", 3);
            }
            if (step === 2 && age > 10.8) {
              // Good news.
              step = 3;
              say(target, "heart", 2.4);
              target.happy = 3;
              target.vz = 55 * u;
              const hd = headOf(target, s);
              st.burst(hd.x, hd.y, 8, { kind: "sparkle", speed: 16 * u, life: 0.9, hue: 0.95 });
              watch(st, target.x, "heart", [target]);
            }
          }
        } else if (env === "ground" && age - groundAt > 3) env = "gone";
        if (step < 4 && age > 11.4) {
          step = 4;
          st.spark(speaker(st, target), undefined, "letter");
        }
        if (step === 4 && age > 13.9) {
          step = 5;
          release(st, target, "heart");
          env = "gone";
        }
        return age < 14.2 || !birdGone;
      },
      draw(ctx, layer, t) {
        if (layer !== "front") return;
        if (env !== "gone") {
          if (env === "held" && age > 7) {
            const slide = win(age, 7, 0.6);
            const fold = 1 - win(age, 13.2, 0.6);
            drawEnvelope(ctx, ex, ey + 1 * u, 0, 1, u, paper, seal, 1 - slide);
            drawLetterCard(ctx, ex, ey - 2.4 * u * slide, u * (0.55 + 0.45 * slide), paper, seal, Math.min(1, slide * 2) * fold);
          } else {
            const open = env === "held" ? win(age, 6.4, 0.6) : 0;
            const a = env === "ground" ? clamp(1 - (age - groundAt) / 3, 0, 1) : 1;
            if (env === "ground") glow(ctx, ex, ey, 6 * u, rgb(0xfff2c8), 0.3 * a);
            drawEnvelope(ctx, ex, ey, erot, open, u, paper, seal, a);
          }
        }
        if (!birdGone) {
          const rate = age > 4.2 && age < 5 ? 26 : 15;
          drawBird(ctx, bx, by, bdir, t, rate, body, u);
        }
      },
      tap(tx, ty) {
        const hitBird = !birdGone && Math.hypot(tx - bx, ty - by) < 14 * u;
        const hitEnv = env !== "gone" && Math.hypot(tx - ex, ty - ey) < 12 * u;
        if (!hitBird && !hitEnv) return false;
        st.sfx("paper-flutter", tx);
        st.burst(tx, ty, 8, { kind: "sparkle", speed: 14 * u, life: 0.8, hue: 0.12, layer: "front" });
        return true;
      },
    };
  },
};

// --- the moon rabbit -------------------------------------------------------------------------

type Mochi = { x: number; y: number; vx: number; vy: number; age: number; phase: number; c: RGB; r: number; land: number; catcher: Walker | null; landed: number; treat: boolean };

function drawMoonRabbit(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, swing: number, squish: number, ink: RGB, rice: RGB, a: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.fillStyle = css(ink, 0.82 * a);
  ctx.strokeStyle = css(ink, 0.82 * a);
  ctx.lineCap = "round";
  // The mortar and the mochi in it.
  ctx.beginPath();
  ctx.moveTo(0.06, 0.4);
  ctx.lineTo(0.38, 0.4);
  ctx.lineTo(0.33, 0.62);
  ctx.lineTo(0.11, 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0.22, 0.4, 0.17, 0.045, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(rice, a);
  ctx.beginPath();
  ctx.ellipse(0.22, 0.385, 0.12 * (2 - squish), 0.065 * squish, 0, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = css(ink, 0.82 * a);
  // The rabbit: body, head, ears, tail and feet.
  ctx.beginPath();
  ctx.ellipse(-0.22, 0.38, 0.15, 0.2, -0.15, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-0.14, 0.12, 0.11, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-0.21, -0.07, 0.036, 0.14, -0.38, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-0.13, -0.08, 0.036, 0.14, -0.1, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-0.37, 0.45, 0.055, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-0.13, 0.58, 0.09, 0.03, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(rice, 0.8 * a);
  ctx.beginPath();
  ctx.arc(-0.09, 0.1, 0.018, 0, TAU);
  ctx.fill();
  // The arm and the mallet.
  ctx.save();
  ctx.translate(-0.1, 0.28);
  ctx.rotate(swing);
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0.12, 0);
  ctx.stroke();
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0.36, 0);
  ctx.stroke();
  ctx.fillStyle = css(ink, 0.82 * a);
  ctx.beginPath();
  ctx.roundRect(0.31, -0.085, 0.11, 0.17, 0.03);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

const MOCHI_COLORS = [0xfffaf4, 0xffd0dc, 0xd8f0c8];

const moonRabbit: Surprise = {
  id: "moonrabbit",
  line: "The moon rabbit is making mochi",
  fits: (s) => dark(s) && s.celestial.kind === "moon" && s.wx.veil < 0.3,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const c = s.celestial;
    // Where the moon is on screen while the view rests: the sky layer is drawn a touch wider.
    const kSky = 1 + (10 * u) / s.W;
    const mx = s.W / 2 + (c.x - s.W / 2) * kSky;
    const my = c.y;
    let R = Math.min(Math.max(c.r * 2.4, 15 * u), s.H * 0.2, 26 * u);
    R = Math.max(c.r, Math.min(R, (s.horizon - 8 * u) / 2));
    const bxT = clamp(mx, R + 4 * u, s.W - R - 4 * u);
    const byT = clamp(Math.min(my, s.horizon - R - 5 * u), R + 3 * u, Math.max(R + 3 * u, s.horizon - R - 5 * u));
    const disc = s.light.disc;
    const ink = mix(disc, rgb(0x5a5880), 0.55);
    const rice = lighten(disc, 0.6);
    const fallSpeed = Math.max(10 * u, (s.bandTop - byT) / 6.5);
    const HIT = 0.155;
    const UP = -1.9;
    const CYCLE = 1.25;
    const mochi: Mochi[] = [];
    const taken = new Set<Walker>();
    let age = 0;
    let lastPh = 0;
    let pounds = 0;
    let treatMade = false;
    let lastCatcher: Walker | null = null;
    let step = 0;
    let mox = mx;
    let moy = my;
    let mr = c.r;
    let grow = 0;
    const pound = () => {
      pounds++;
      st.sfx("mochi-pon", mox);
      st.burst(mox + 0.22 * mr, moy + 0.36 * mr, 4, { kind: "sparkle", speed: 8 * u, life: 0.6, hue: 0.12, size: 1.2, layer: "sky" });
      const n = chance(rand, 0.4) ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const free = calmWalkers(st).filter((w) => !taken.has(w));
        const catcher = free.length && chance(rand, 0.55) ? pick(rand, free) : null;
        if (catcher) taken.add(catcher);
        const last = !treatMade && age > 13.5;
        if (last) treatMade = true;
        mochi.push({
          x: mox + range(rand, -0.2, 0.3) * mr,
          y: moy + 0.3 * mr,
          vx: range(rand, -10, 10) * u,
          vy: -range(rand, 2, 8) * u,
          age: 0,
          phase: rand() * TAU,
          c: s.tint(rgb(pick(rand, MOCHI_COLORS)), 0.12),
          r: range(rand, 1.3, 2) * u,
          land: range(rand, s.bandTop + 1 * u, s.bandBottom - 1 * u),
          catcher: last ? null : catcher,
          landed: -1,
          treat: last,
        });
      }
    };
    const swingAt = (ph: number) => {
      if (ph < 0.5) return lerp(HIT, UP, ease(ph / 0.5));
      if (ph < 0.68) return UP;
      if (ph < 0.78) return lerp(UP, HIT, ((ph - 0.68) / 0.1) ** 2);
      return HIT;
    };
    return {
      update(dt) {
        age += dt;
        grow = win(age, 0, 2.2) * (1 - win(age, 16.2, 2.2));
        mr = lerp(c.r, R, grow);
        mox = lerp(mx, bxT, grow);
        moy = lerp(my, byT, grow);
        if (age > 2.4 && age < 15.6) {
          const ph = ((age - 2.4) % CYCLE) / CYCLE;
          if (lastPh < 0.78 && ph >= 0.78) pound();
          lastPh = ph;
        }
        if (step === 0 && age > 1) {
          step = 1;
          st.lookAt(bxT, "moon");
        }
        if (step === 1 && age > 5.5) {
          step = 2;
          watch(st, bxT, "star");
        }
        if (step === 2 && age > 15.8) {
          step = 3;
          st.spark(speaker(st, lastCatcher), undefined, "moonrabbit");
        }
        for (let i = mochi.length - 1; i >= 0; i--) {
          const m = mochi[i];
          m.age += dt;
          if (m.landed >= 0) {
            m.landed += dt;
            if (m.landed > 2) mochi.splice(i, 1);
            continue;
          }
          const cw = m.catcher;
          if (alive(st, cw)) m.vx += ((cw.x - m.x) * 0.6 - m.vx) * dt * 0.8;
          else m.vx *= 1 - Math.min(1, dt * 0.5);
          m.vy = Math.min(m.vy + 9 * u * dt, fallSpeed);
          m.x = clamp(m.x + (m.vx + Math.sin(m.age * 1.8 + m.phase) * 6 * u) * dt, 4, s.W - 4);
          m.y += m.vy * dt;
          if (alive(st, cw) && CALM.includes(cw.state) && cw.z === 0) {
            const h = headOf(cw, s);
            if (m.y > h.y - 8 * u && Math.abs(m.x - cw.x) < 9 * u) {
              // Caught, and eaten on the spot.
              cw.vz = 60 * u;
              cw.happy = 1.6;
              say(cw, chance(rand, 0.7) ? "yum" : "heart", 1.8);
              lastCatcher = cw;
              taken.delete(cw);
              st.burst(m.x, m.y, 6, { kind: "sparkle", speed: 12 * u, life: 0.7, hue: 0.95, layer: "front" });
              mochi.splice(i, 1);
              continue;
            }
          }
          if (m.y >= m.land) {
            if (cw) taken.delete(cw);
            if (m.treat) {
              // The last one lands whole, as a skewer of dango for whoever gets there first.
              st.treat(m.x, m.land, "dango");
              mochi.splice(i, 1);
            } else m.landed = 0;
          }
        }
        return age < 26 && (age < 18.5 || mochi.length > 0);
      },
      draw(ctx, layer, t) {
        if (layer === "sky") {
          if (grow <= 0) return;
          glow(ctx, mox, moy, mr * 2.8, disc, 0.32 * grow);
          const dg = ctx.createRadialGradient(mox - mr * 0.35, moy - mr * 0.35, mr * 0.1, mox, moy, mr);
          dg.addColorStop(0, css(lighten(disc, 0.4)));
          dg.addColorStop(0.7, css(disc));
          dg.addColorStop(1, css(darken(disc, 0.12)));
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.arc(mox, moy, mr, 0, TAU);
          ctx.fill();
          ctx.fillStyle = css(darken(disc, 0.25), 0.1 * grow);
          for (const [fx, fy, fr] of [[-0.45, -0.35, 0.18], [0.42, -0.42, 0.13], [0.5, 0.1, 0.1]] as const) {
            ctx.beginPath();
            ctx.arc(mox + fx * mr, moy + fy * mr, fr * mr, 0, TAU);
            ctx.fill();
          }
          if (grow > 0.35) {
            const ph = age > 2.4 && age < 15.6 ? ((age - 2.4) % CYCLE) / CYCLE : 0;
            const squish = ph >= 0.78 ? 1 - 0.35 * (1 - (ph - 0.78) / 0.22) : 1;
            drawMoonRabbit(ctx, mox, moy, mr, swingAt(ph), squish, ink, rice, (grow - 0.35) / 0.65);
          }
          return;
        }
        if (layer !== "ground" || !mochi.length) return;
        ctx.save();
        for (const m of mochi) {
          const a = m.landed >= 0 ? 1 - m.landed / 2 : Math.min(1, m.age * 2);
          ctx.globalCompositeOperation = "lighter";
          glow(ctx, m.x, m.y, m.r * 3.4, m.c, 0.35 * a * (0.8 + 0.2 * Math.sin(t * 4 + m.phase)));
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = css(m.c, a);
          ctx.beginPath();
          ctx.ellipse(m.x, m.y, m.r, m.r * 0.86, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = css(WHITE, 0.8 * a);
          ctx.beginPath();
          ctx.arc(m.x - m.r * 0.35, m.y - m.r * 0.35, m.r * 0.25, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      },
      tap(tx, ty) {
        if (grow > 0.2 && Math.hypot(tx - mox, ty - moy) <= mr * 1.2) {
          pound();
          return true;
        }
        const hit = mochi.find((m) => m.landed < 0 && Math.hypot(m.x - tx, m.y - ty) < 10 * u);
        if (!hit) return false;
        st.sfx("star-chime", hit.x);
        st.burst(hit.x, hit.y, 7, { kind: "sparkle", speed: 14 * u, life: 0.7, hue: 0.95, layer: "front" });
        return true;
      },
    };
  },
};

export const SURPRISES_A: readonly Surprise[] = [skyKoi, giantBubbles, comet, balloon, kites, dandelion, snowGlobe, picnic, concert, wisps, letter, moonRabbit];
