// Six more surprises: a leaping rainbow fish, a tea party with a teapot guest,
// a fox wedding in the sunshower, a wind spirit, a magic circle that lets a
// visitor through, and a little train riding the stars.

import { type RGB, TAU, WHITE, css, darken, hsl, lighten, mix, rgb } from "./color";
import { type Walker, say, scaleOf } from "./crowd";
import { type BubbleKind, drawSparkle } from "./figure-kit";
import { chance, pick, range, rand } from "./rng";
import { type Layer, type Stage, type Surprise, calmWalker, calmWalkers, dark, dry, ease } from "./stage";
import type { Scene } from "./world";

// --- small shared helpers ------------------------------------------------------------

const CALM = ["walk", "idle", "look", "sit", "react"];
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
/** 0 to 1, eased, over the window that starts at `from` and lasts `span` seconds. */
const win = (age: number, from: number, span: number) => ease((age - from) / span);
/**
 * True on the one frame that age first passes `at`. The mark sits a hair early, so a
 * clock that lands exactly on it (age - dt rounding past it) still fires once.
 */
const passed = (age: number, dt: number, at: number) => age >= at - 1e-9 && age - dt < at - 1e-9;

const alive = (st: Stage, w: Walker | null | undefined): w is Walker => !!w && st.walkers.includes(w);

/** Who shares the idea: the one the surprise was about if still here, else someone calm, else anyone who lives here. */
function speaker(st: Stage, prefer?: Walker | null): Walker | null {
  if (alive(st, prefer) && !prefer.guest) return prefer;
  return calmWalker(st) ?? st.walkers.find((w) => !w.guest) ?? null;
}

/** As Stage.lookAt, but leaves alone the walkers the surprise is holding. */
function watch(st: Stage, x: number, kind: BubbleKind, skip: readonly (Walker | null)[] = [], hop = 0.35) {
  const u = st.scene.u;
  for (const w of st.walkers) {
    if (w.guest || skip.includes(w) || !CALM.includes(w.state)) continue;
    w.state = "react";
    w.timer = range(rand, 2.4, 3.6);
    w.dir = x >= w.x ? 1 : -1;
    say(w, kind, 2, range(rand, 0, 0.5));
    if (chance(rand, hop)) w.vz = 45 * u;
  }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number) {
  if (a <= 0 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(c, a));
  g.addColorStop(1, css(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// --- a rainbow fish that leaps ------------------------------------------------------------

/** The fish, nose along +x, in its own units: about 1 long. */
function drawRainbowFish(ctx: CanvasRenderingContext2D, L: number, t: number, s: Scene, shine: number) {
  const h = L * 0.38;
  const tone = (c: RGB) => s.tint(c, 0.22);
  const flap = Math.sin(t * 13) * 0.22;
  // The long tail, two flowing lobes with a rainbow edge.
  ctx.save();
  ctx.translate(-L * 0.36, 0);
  ctx.rotate(flap);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-L * 0.12, side * h * 0.2, -L * 0.3, side * h * 0.55, -L * 0.42, side * h * (0.9 + Math.sin(t * 9 + side) * 0.08));
    ctx.quadraticCurveTo(-L * 0.3, side * h * 0.18, -L * 0.36, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, -L * 0.42, side * h * 0.8);
    g.addColorStop(0, css(tone(hsl(0.78, 0.7, 0.72)), 0.95));
    g.addColorStop(0.5, css(tone(hsl(0.55, 0.75, 0.78)), 0.8));
    g.addColorStop(1, css(tone(hsl(0.92, 0.8, 0.82)), 0.55));
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.strokeStyle = css(WHITE, 0.45);
  ctx.lineWidth = Math.max(0.35, L * 0.012);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-L * 0.04, 0);
    ctx.quadraticCurveTo(-L * 0.22, (i - 1) * h * 0.35, -L * 0.34, (i - 1) * h * 0.62);
    ctx.stroke();
  }
  ctx.restore();
  // The body.
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(L * 0.5, h * 0.04);
    ctx.bezierCurveTo(L * 0.46, -h * 0.48, L * 0.12, -h * 0.62, -L * 0.14, -h * 0.4);
    ctx.quadraticCurveTo(-L * 0.3, -h * 0.26, -L * 0.38, -h * 0.08);
    ctx.lineTo(-L * 0.38, h * 0.08);
    ctx.quadraticCurveTo(-L * 0.3, h * 0.26, -L * 0.14, h * 0.4);
    ctx.bezierCurveTo(L * 0.12, h * 0.6, L * 0.44, h * 0.46, L * 0.5, h * 0.04);
    ctx.closePath();
  };
  // The dorsal fin, a soft sail.
  ctx.beginPath();
  ctx.moveTo(L * 0.2, -h * 0.46);
  ctx.quadraticCurveTo(L * 0.02, -h * (1.25 + Math.sin(t * 7) * 0.08), -L * 0.26, -h * 0.95);
  ctx.quadraticCurveTo(-L * 0.16, -h * 0.5, -L * 0.2, -h * 0.34);
  ctx.closePath();
  ctx.fillStyle = css(tone(hsl(0.62, 0.7, 0.8)), 0.8);
  ctx.fill();
  body();
  const g = ctx.createLinearGradient(L * 0.5, 0, -L * 0.38, 0);
  for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, css(tone(hsl((i / 6) * 0.82 + t * 0.05, 0.85, 0.68))));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Scales, row on row, catching the light.
  ctx.strokeStyle = css(WHITE, 0.42);
  ctx.lineWidth = Math.max(0.3, L * 0.01);
  const r = L * 0.055;
  ctx.beginPath();
  for (let row = -2; row <= 2; row++) {
    for (let col = 0; col < 7; col++) {
      const cx = L * 0.24 - col * r * 1.7 + (row % 2 ? r * 0.85 : 0);
      const cy = row * r * 1.3;
      ctx.moveTo(cx - r, cy);
      ctx.arc(cx, cy, r, Math.PI, Math.PI * 1.9, true);
    }
  }
  ctx.stroke();
  // A belly of pearl, and a shine sliding along.
  ctx.beginPath();
  ctx.ellipse(L * 0.08, h * 0.36, L * 0.36, h * 0.2, 0, 0, TAU);
  ctx.fillStyle = css(WHITE, 0.4);
  ctx.fill();
  const sx = L * (0.5 - ((t * 0.7) % 1.4));
  const sg = ctx.createLinearGradient(sx - L * 0.12, 0, sx + L * 0.12, 0);
  sg.addColorStop(0, css(WHITE, 0));
  sg.addColorStop(0.5, css(WHITE, 0.55 * shine));
  sg.addColorStop(1, css(WHITE, 0));
  ctx.fillStyle = sg;
  ctx.fillRect(sx - L * 0.12, -h, L * 0.24, h * 2);
  ctx.restore();
  // Gill, side fin and eye.
  ctx.strokeStyle = css(darken(tone(hsl(0.95, 0.7, 0.6)), 0.15), 0.7);
  ctx.lineWidth = Math.max(0.4, L * 0.014);
  ctx.beginPath();
  ctx.arc(L * 0.3, 0, h * 0.34, -1.1, 1.1);
  ctx.stroke();
  ctx.save();
  ctx.translate(L * 0.16, h * 0.2);
  ctx.rotate(0.5 + Math.sin(t * 10) * 0.35);
  ctx.beginPath();
  ctx.ellipse(-L * 0.08, 0, L * 0.1, h * 0.14, 0, 0, TAU);
  ctx.fillStyle = css(tone(hsl(0.5, 0.7, 0.82)), 0.85);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(L * 0.37, -h * 0.1, h * 0.15, 0, TAU);
  ctx.fillStyle = css(WHITE);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(L * 0.385, -h * 0.1, h * 0.1, 0, TAU);
  ctx.fillStyle = css(rgb(0x1a1a3a));
  ctx.fill();
  ctx.beginPath();
  ctx.arc(L * 0.37, -h * 0.15, h * 0.04, 0, TAU);
  ctx.fillStyle = css(WHITE);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(L * 0.42, h * 0.12, h * 0.05, 0, TAU);
  ctx.fillStyle = css(rgb(0xff8aa8), 0.6);
  ctx.fill();
}

type Leap = { from: number; to: number; at: number; dur: number; height: number; kind: BubbleKind };
type Ring = { x: number; y: number; age: number; size: number };

const leapfish: Surprise = {
  id: "leapfish",
  line: "A rainbow fish is leaping",
  fits: (s) => s.wx.precip !== "storm",
  start(st) {
    const s = st.scene;
    const u = s.u;
    const wtr = s.water;
    // Where the fish lives: the place's own water, or a magic pool it opens in the ground.
    const pond = !!wtr && wtr.right - wtr.left > 50 * u;
    const layer: Layer = pond && wtr ? (wtr.layer === "front" ? "front" : wtr.layer === "far" || wtr.layer === "sky" || !wtr.layer ? "far" : "ground") : "ground";
    const k = pond && layer === "far" ? 0.72 : 1;
    const L = 30 * u * k;
    const dir: 1 | -1 = chance(rand, 0.5) ? 1 : -1;
    let y0: number;
    let marks: number[];
    if (pond && wtr) {
      y0 = wtr.top + (wtr.bottom - wtr.top) * 0.55;
      const room = wtr.right - wtr.left - 20 * u;
      const span = clamp(room / 3.6, 22 * u, 64 * u);
      const total = span * 3.2;
      const free = Math.max(0, room - total);
      const start = dir > 0 ? wtr.left + 10 * u + rand() * free : wtr.right - 10 * u - rand() * free;
      marks = [0, 0.8, 1.8, 3.2].map((f) => start + dir * f * span);
    } else {
      y0 = s.groundTop + (s.bandTop - s.groundTop) * 0.55;
      const span = clamp(s.W * 0.34, 50 * u, 120 * u);
      const a = clamp(s.W / 2 - (dir * span) / 2 + range(rand, -0.08, 0.08) * s.W, 20 * u, s.W - 20 * u - span);
      const b = a + span;
      marks = dir > 0 ? [a, b, a, b] : [b, a, b, a];
    }
    const top = Math.max(10 * u, y0 - Math.min(pond ? 62 * u * k : 74 * u, y0 - L * 0.7 - 6 * u));
    const reach = y0 - top;
    const leaps: Leap[] = [
      { from: marks[0], to: marks[1], at: 1.4, dur: 1.5, height: reach * 0.5, kind: "alert" },
      { from: marks[1], to: marks[2], at: 4.1, dur: 1.8, height: reach * 0.72, kind: "sparkle" },
      { from: marks[2], to: marks[3], at: 7.2, dur: 2.5, height: reach, kind: "heart" },
    ];
    const end = leaps[2].at + leaps[2].dur;
    const rings: Ring[] = [];
    // Magic pools on dry land, at each end of the leaps.
    const pools = pond ? [] : [marks[0], marks[1]];
    let x = marks[0];
    let y = y0 + L;
    let angle = 0;
    let facing: 1 | -1 = dir;
    let flying = false;
    let trail = 0;
    let age = 0;
    let step = 0;
    let fan: Walker | null = null;
    const splash = (px: number, big: number) => {
      rings.push({ x: px, y: y0, age: 0, size: big });
      st.sfx("splash-big", px);
      st.burst(px, y0 - 1, Math.round(8 * big), { kind: "dot", speed: 18 * u * k * big, life: 0.7, color: [225, 240, 255], size: 0.9, gravity: 90 * u * k, up: 30 * u * k * big, layer });
      st.burst(px, y0 - 2, Math.round(5 * big), { kind: "dot", speed: 14 * u * k, life: 0.9, size: 0.9, gravity: 70 * u * k, up: 26 * u * k, layer });
    };
    return {
      update(dt, t) {
        age += dt;
        flying = false;
        for (let i = 0; i < leaps.length; i++) {
          const lp = leaps[i];
          if (passed(age, dt, lp.at - 0.9)) rings.push({ x: lp.from, y: y0, age: 0, size: 0.45 });
          if (passed(age, dt, lp.at)) {
            splash(lp.from, 1);
            if (step === i) {
              step = i + 1;
              watch(st, lp.from, lp.kind, [], i === 2 ? 0.7 : 0.3);
            }
          }
          if (passed(age, dt, lp.at + lp.dur)) splash(lp.to, i === 2 ? 1.5 : 1);
          // From just under the surface, up through the air and under again, lingering at the top.
          const tau = (age - lp.at) / lp.dur;
          if (tau < -0.1 || tau > 1.12) continue;
          const p = tau + 0.07 * Math.sin(TAU * tau);
          const dx = lp.to - lp.from;
          x = lp.from + dx * p;
          y = y0 + L * 0.15 - 4 * lp.height * p * (1 - p);
          angle = Math.atan2(-4 * lp.height * (1 - 2 * p), Math.abs(dx));
          flying = true;
          facing = dx >= 0 ? 1 : -1;
          trail -= dt;
          if (trail <= 0 && tau > 0.04 && tau < 0.98) {
            trail = 0.035;
            st.burst(x - facing * Math.cos(angle) * L * 0.45, y - Math.sin(angle) * L * 0.45, 1, {
              kind: chance(rand, 0.3) ? "sparkle" : "dot",
              hue: (t * 0.9) % 1,
              speed: 6 * u * k,
              life: 0.9,
              size: i === 2 ? 2 : 1.5,
              gravity: 26 * u * k,
              layer,
            });
          }
        }
        if (passed(age, dt, leaps[2].at + leaps[2].dur * 0.5)) {
          // At the top of its biggest leap, it scatters a little rainbow over everyone.
          st.sfx("rainbow-harp", x);
          st.burst(x, y, 16, { kind: "sparkle", speed: 30 * u, life: 1.3, size: 1.8, gravity: 18 * u, layer: "front" });
        }
        if (passed(age, dt, end + 0.4)) {
          fan = calmWalker(st);
          if (fan) {
            fan.dir = marks[3] >= fan.x ? 1 : -1;
            fan.happy = 2.5;
            fan.vz = 55 * u;
            say(fan, "star", 2.4);
          }
        }
        if (passed(age, dt, end + 1.2)) st.spark(speaker(st, fan), undefined, "leapfish");
        for (const r of rings) r.age += dt;
        for (let i = rings.length - 1; i >= 0; i--) if (rings[i].age > 1.6) rings.splice(i, 1);
        return age < end + 3.2 || rings.length > 0;
      },
      draw(ctx, L0, t) {
        if (L0 !== layer) return;
        // The magic pools: a ring of rainbow light on the ground that the fish swims through.
        const poolA = win(age, 0.1, 1) * (1 - win(age, end + 0.6, 1.4));
        if (poolA > 0) {
          for (const px of pools) {
            const rx = 11 * u;
            const ry = Math.max(2.2 * u, (s.bandTop - s.groundTop) * 0.36);
            ctx.save();
            ctx.translate(px, y0);
            ctx.scale(1, ry / rx);
            const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * poolA);
            pg.addColorStop(0, css(s.tint(rgb(0xd8f4ff), 0.25), 0.9 * poolA));
            pg.addColorStop(0.6, css(s.tint(rgb(0x7ac8f0), 0.3), 0.75 * poolA));
            pg.addColorStop(1, css(s.tint(rgb(0x5a8ae0), 0.3), 0));
            ctx.fillStyle = pg;
            ctx.beginPath();
            ctx.arc(0, 0, rx * poolA, 0, TAU);
            ctx.fill();
            ctx.lineWidth = 1.2 * u;
            for (let i = 0; i < 6; i++) {
              ctx.strokeStyle = css(hsl(i / 6 + t * 0.2, 0.9, 0.72), 0.55 * poolA);
              ctx.beginPath();
              ctx.arc(0, 0, rx * poolA * 0.92, (i / 6) * TAU + t * 0.8, ((i + 1) / 6) * TAU + t * 0.8);
              ctx.stroke();
            }
            ctx.restore();
            ctx.strokeStyle = css(WHITE, 0.5 * poolA);
            ctx.lineWidth = 0.5;
            const ph = (t * 0.8) % 1;
            ctx.beginPath();
            ctx.ellipse(px, y0, rx * ph * poolA, ry * ph * poolA, 0, 0, TAU);
            ctx.stroke();
          }
        }
        for (const r of rings) {
          const q = r.age / 1.6;
          ctx.strokeStyle = css(WHITE, 0.7 * (1 - q));
          ctx.lineWidth = 0.7;
          for (const ring of [1, 0.6]) {
            ctx.beginPath();
            ctx.ellipse(r.x, r.y, (2 + q * 16 * ring) * u * k * r.size, (0.6 + q * 3.6 * ring) * u * k * r.size, 0, 0, TAU);
            ctx.stroke();
          }
        }
        if (!flying) return;
        // Only what is above the surface shows.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - L * 2, y - L * 3, L * 4, y0 + 0.5 - (y - L * 3));
        ctx.clip();
        if (s.light.dark || s.light.lamps) glow(ctx, x, y, L * 0.9, rgb(0xc8e8ff), 0.35);
        ctx.translate(x, y);
        ctx.scale(facing, 1);
        ctx.rotate(angle);
        drawRainbowFish(ctx, L, t, s, 1);
        ctx.restore();
      },
      tap(tx, ty) {
        if (!flying || Math.hypot(tx - x, ty - y) > L * 0.9) return false;
        st.sfx("rainbow-harp", x);
        st.burst(x, y, 14, { kind: "sparkle", speed: 24 * u, life: 1, layer: "front" });
        return true;
      },
    };
  },
};

// --- a tea party, poured by a teapot ----------------------------------------------------

/** Holds a walker where it is, doing nothing on its own, for as long as the surprise wants. */
function hold(w: Walker, dir?: 1 | -1) {
  w.state = "idle";
  w.timer = 99;
  w.goal = null;
  w.target = null;
  if (dir) w.dir = dir;
}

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
  w.hurry = 0;
  w.dir = w.x < st.scene.W / 2 ? -1 : 1;
}

/** Where a teapot's spout ends, with its tilt, in scene space (see drawWalker). */
function spoutOf(w: Walker, s: Scene) {
  const k = scaleOf(w, s);
  const pivot = w.sp.height * k * 0.45;
  const lx = w.dir * 11.6 * k;
  const ly = -11.8 * k + pivot;
  const c = Math.cos(w.spin);
  const n = Math.sin(w.spin);
  return { x: w.x + lx * c - ly * n, y: w.y - w.z - w.lift - pivot + lx * n + ly * c };
}

type Cup = { x: number; y: number; fill: number; seat: number; shown: number };

const teaparty: Surprise = {
  id: "teaparty",
  line: "Tea is served",
  fits: dry,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const band = s.bandBottom - s.bandTop;
    const calm = calmWalkers(st);
    const mean = calm.length ? calm.reduce((n, w) => n + w.x, 0) / calm.length : s.W / 2;
    const cx = clamp(mean + range(rand, -0.05, 0.05) * s.W, s.W * 0.3, s.W * 0.7);
    const cy = s.bandTop + band * 0.3;
    const rx = 16 * u;
    const ry = Math.max(3 * u, Math.min(4.4 * u, band * 0.22));
    const th = 6 * u;
    const top = cy - th;
    const trim = s.tint(rgb(pick(rand, [0xff9ab8, 0x8ad8c0, 0xb8a0f0, 0x8ac0f0, 0xffc86a])), 0.4);
    const cloth = s.tint(rgb(0xfffaf2), 0.4);
    const wood = s.tint(rgb(0xa8744a), 0.55);
    const china = s.tint(rgb(0xffffff), 0.35);
    const tea = s.tint(rgb(0xc8823a), 0.35);
    const seats = [
      { x: cx - rx - 7 * u, y: cy - 0.5 * u, face: 1 as const },
      { x: cx + rx + 7 * u, y: cy - 0.5 * u, face: -1 as const },
      { x: cx - rx - 18 * u, y: cy + band * 0.34, face: 1 as const },
      { x: cx + rx + 18 * u, y: cy + band * 0.34, face: -1 as const },
    ];
    const cups: Cup[] = [-0.78, -0.42, 0.42, 0.78].map((f, i) => ({ x: cx + f * rx, y: top + (i === 1 || i === 2 ? -0.9 : 0.5) * u, fill: 0, seat: f < 0 ? (i === 0 ? 2 : 0) : i === 3 ? 3 : 1, shown: 0 }));
    const guests: (Walker | null)[] = [null, null, null, null];
    const open = [0, 1, 2, 3];
    calm
      .filter((w) => Math.abs(w.x - cx) < s.W * 0.6)
      .sort((a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx))
      .slice(0, 4)
      .forEach((w, n) => {
        const left = w.x < cx;
        const i = open.find((j) => (j % 2 === 0) === left) ?? open[0];
        open.splice(open.indexOf(i), 1);
        const seat = seats[i];
        guests[i] = w;
        w.goal = { x: clamp(seat.x, 8 * u, s.W - 8 * u), y: clamp(seat.y, s.bandTop, s.bandBottom), then: "sit", seconds: 40, face: seat.face };
        w.state = "goto";
        w.target = null;
        w.hurry = 2.5;
        say(w, pick(rand, ["tea", "heart", "alert"] as const), 1.6, n * 0.25);
      });
    const sitting = (i: number) => {
      const w = guests[i];
      return alive(st, w) && w.state === "sit";
    };
    const side: 1 | -1 = cx < s.W / 2 ? -1 : 1;
    let pot: Walker | null = null;
    let phase = 0;
    let since = 0;
    let order: number[] = [];
    let pouring = -1;
    let age = 0;
    let gone = 0;
    let stream = 0;
    return {
      update(dt) {
        age += dt;
        since += dt;
        if (passed(age, dt, 0.05)) st.burst(cx, top, 14, { kind: "sparkle", speed: 22 * u, life: 0.8, hue: 0.95, layer: "front" });
        for (let i = 0; i < cups.length; i++) {
          const c = cups[i];
          if (passed(age, dt, 1.2 + i * 0.3)) st.burst(c.x, c.y - 2 * u, 4, { kind: "sparkle", speed: 10 * u, life: 0.6, hue: 0.12, layer: "front" });
          if (age > 1.2 + i * 0.3) c.shown = Math.min(1, c.shown + dt * 4);
        }
        if (passed(age, dt, 0.5)) {
          pot = st.join({ species: "teapot", guest: true, side });
          pot.goal = { x: cx, y: cy + 1.5 * u, then: "idle", seconds: 99, face: side > 0 ? -1 : 1 };
          pot.state = "goto";
          say(pot, "tea", 2, 0.6);
        }
        const p = pot;
        const here = alive(st, p);
        if (phase === 0 && here && p.state === "goto") {
          p.hurry = 1;
          if (age > 7) p.x += (cx - p.x) * Math.min(1, dt * 4);
        }
        if (phase === 0 && age > 0.6 && (!here || (p.state === "idle" && Math.abs(p.x - cx) < 4 * u))) {
          phase = 1;
          since = 0;
          if (here) hold(p);
        }
        if (phase === 1) {
          // A hop up onto the table.
          const q = Math.min(1, since / 0.7);
          if (here) {
            hold(p);
            p.x += (cx - p.x) * Math.min(1, dt * 6);
            p.y += (cy - 0.6 * u - p.y) * Math.min(1, dt * 8);
            p.lift = th * ease(q) + Math.sin(q * Math.PI) * 7 * u;
          }
          if (q >= 1) {
            phase = 2;
            since = 0;
            order = [0, 1, 2, 3].sort((a, b) => Number(!sitting(cups[a].seat)) - Number(!sitting(cups[b].seat)));
            if (here) say(p, "note", 1.6);
          }
        }
        if (phase === 2) {
          // Turn to each cup, tip, pour, and right itself again.
          const each = 1.5;
          const n = Math.floor(since / each);
          const q = (since - n * each) / each;
          pouring = n < order.length ? order[n] : -1;
          stream = 0;
          if (pouring >= 0) {
            const c = cups[pouring];
            const face: 1 | -1 = c.x >= cx ? 1 : -1;
            const tip = win(q, 0.08, 0.2) * (1 - win(q, 0.78, 0.2));
            if (here) {
              hold(p, face);
              p.lift = th + Math.abs(Math.sin(q * Math.PI)) * (q < 0.1 ? 1.5 * u : 0);
              p.spin = face * 0.62 * tip;
            }
            stream = tip > 0.7 ? Math.min(1, (tip - 0.7) / 0.3) : 0;
            if (stream > 0) c.fill = Math.min(1, c.fill + dt / 0.75);
            if (passed(q, dt / each, 0.8)) {
              c.fill = 1;
              st.sfx("tea-pour", c.x);
              const w = guests[c.seat];
              if (sitting(c.seat) && w) {
                say(w, "tea", 2.6);
                w.happy = 3;
              }
              st.burst(c.x, c.y - 3 * u, 3, { kind: "sparkle", speed: 8 * u, life: 0.6, hue: 0.1, layer: "front" });
            }
          } else {
            if (here) {
              hold(p, side > 0 ? -1 : 1);
              p.spin = 0;
              p.lift = th;
              p.happy = 3;
              say(p, "heart", 2);
            }
            for (const c of cups) c.fill = 1;
            phase = 3;
            since = 0;
          }
        }
        if (phase === 3) {
          if (here) {
            hold(p);
            // A happy little bounce on the table while everyone sips.
            p.lift = th + Math.abs(Math.sin(since * 5)) * 1.6 * u * (since < 2.4 ? 1 : 0);
          }
          for (let i = 0; i < 4; i++) {
            const w = guests[i];
            if (passed(since, dt, 0.4 + i * 0.5) && sitting(i) && w) {
              say(w, pick(rand, ["heart", "yum", "flower", "tea"] as const), 2.2);
              st.burst(w.x, w.y - 16 * u, 3, { kind: "sparkle", speed: 10 * u, life: 0.7, hue: 0.95, layer: "front" });
            }
          }
          if (passed(since, dt, 2.6)) st.spark(speaker(st, guests.find((w, i) => sitting(i) && w) ?? guests.find((w) => alive(st, w))), undefined, "teaparty");
          if (since > 4.6) {
            phase = 4;
            since = 0;
          }
        }
        if (phase === 4) {
          // Down from the table, a bow, and off it goes; the party packs itself away.
          const q = Math.min(1, since / 0.6);
          if (here && p.state === "idle") {
            p.lift = th * (1 - ease(q)) + Math.sin(q * Math.PI) * 5 * u;
            p.y += (cy + 3 * u - p.y) * Math.min(1, dt * 6);
            p.x += side * 10 * u * dt;
          }
          if (q >= 1) {
            phase = 5;
            since = 0;
            st.burst(cx, top, 16, { kind: "sparkle", speed: 22 * u, life: 0.9, hue: 0.95, layer: "front" });
            if (here) {
              p.spin = (side > 0 ? -1 : 1) * 0.3;
              say(p, "heart", 1.6);
            }
            for (let i = 0; i < 4; i++) release(st, guests[i], "heart");
          }
        }
        if (phase === 5) {
          gone = Math.min(1, gone + dt * 2.2);
          if (here && p.state === "idle") p.spin = (side > 0 ? -1 : 1) * 0.3 * (1 - win(since, 0.5, 0.3));
          if (passed(since, dt, 0.9)) {
            sendOff(st, p);
            if (here) p.hurry = 8;
          }
          if (since > 2.2) return false;
        }
        // Steam drifts up from full cups.
        if (chance(rand, dt * 2) && phase >= 2 && phase < 5) {
          const c = pick(rand, cups);
          if (c.fill > 0.9) st.burst(c.x, c.y - 3 * u, 1, { kind: "dot", color: [255, 255, 255], size: 0.7, speed: 2 * u, up: 6 * u, life: 1.2, layer: "front" });
        }
        return age < 40;
      },
      draw(ctx, layer, t) {
        const pop = Math.min(1, age / 0.7);
        const sc = (pop < 1 ? ease(pop) * (1 + Math.sin(pop * Math.PI) * 0.18) : 1) * (1 - ease(gone));
        if (sc <= 0.01) return;
        if (layer === "ground") {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(sc, sc);
          ctx.translate(-cx, -cy);
          ctx.fillStyle = css([10, 14, 30], 0.18);
          ctx.beginPath();
          ctx.ellipse(cx, cy + 0.5 * u, rx * 1.05, ry * 0.75, 0, 0, TAU);
          ctx.fill();
          // Little curved legs under the cloth.
          ctx.strokeStyle = css(wood);
          ctx.lineWidth = 1.3 * u;
          ctx.lineCap = "round";
          for (const f of [-0.7, 0.7, -0.25, 0.25]) {
            const lx = cx + f * rx;
            ctx.beginPath();
            ctx.moveTo(lx, top + 2 * u);
            ctx.quadraticCurveTo(lx + Math.sign(f) * 1.2 * u, cy - 1.5 * u, lx + Math.sign(f) * 0.6 * u, cy + (Math.abs(f) < 0.5 ? 0.7 : -0.4) * u);
            ctx.stroke();
          }
          // The cloth: a top, and a skirt with a scalloped hem.
          const drop = 3.2 * u;
          ctx.beginPath();
          ctx.ellipse(cx, top, rx, ry, 0, 0, Math.PI);
          const hem = 9;
          for (let i = hem; i >= 0; i--) {
            const a = (i / hem) * Math.PI;
            const hx = cx + Math.cos(a) * rx * 1.02;
            const hy = top + Math.sin(a) * ry + drop;
            if (i === hem) ctx.lineTo(hx, hy);
            else {
              const a0 = ((i + 0.5) / hem) * Math.PI;
              ctx.quadraticCurveTo(cx + Math.cos(a0) * rx * 1.04, top + Math.sin(a0) * ry + drop + 1.3 * u, hx, hy);
            }
          }
          ctx.closePath();
          ctx.fillStyle = css(darken(cloth, 0.06));
          ctx.fill();
          ctx.strokeStyle = css(trim);
          ctx.lineWidth = 0.9 * u;
          ctx.beginPath();
          ctx.ellipse(cx, top + drop * 0.75, rx * 1.01, ry, 0, 0.12, Math.PI - 0.12);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(cx, top, rx, ry, 0, 0, TAU);
          ctx.fillStyle = css(cloth);
          ctx.fill();
          ctx.strokeStyle = css(trim, 0.7);
          ctx.lineWidth = 0.6 * u;
          ctx.beginPath();
          ctx.ellipse(cx, top, rx * 0.8, ry * 0.7, 0, 0, TAU);
          ctx.stroke();
          // The cups, each on a saucer, filling with tea.
          for (const c of cups) {
            if (c.shown <= 0) continue;
            const k = u * c.shown;
            ctx.fillStyle = css(darken(china, 0.08));
            ctx.beginPath();
            ctx.ellipse(c.x, c.y, 2.6 * k, 0.8 * k, 0, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = css(china);
            ctx.lineWidth = 0.6 * k;
            ctx.beginPath();
            ctx.arc(c.x + 1.9 * k, c.y - 1.4 * k, 0.8 * k, -1.2, 1.2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(c.x - 1.8 * k, c.y - 2.4 * k);
            ctx.lineTo(c.x + 1.8 * k, c.y - 2.4 * k);
            ctx.quadraticCurveTo(c.x + 1.6 * k, c.y - 0.2 * k, c.x, c.y - 0.2 * k);
            ctx.quadraticCurveTo(c.x - 1.6 * k, c.y - 0.2 * k, c.x - 1.8 * k, c.y - 2.4 * k);
            ctx.fillStyle = css(china);
            ctx.fill();
            ctx.fillStyle = css(trim);
            ctx.fillRect(c.x - 1.6 * k, c.y - 1.7 * k, 3.2 * k, 0.5 * k);
            ctx.beginPath();
            ctx.ellipse(c.x, c.y - 2.4 * k, 1.8 * k, 0.5 * k, 0, 0, TAU);
            ctx.fillStyle = c.fill > 0 ? css(mix(darken(china, 0.25), tea, Math.min(1, c.fill * 1.4))) : css(darken(china, 0.22));
            ctx.fill();
          }
          ctx.restore();
          return;
        }
        if (layer === "front") {
          // The tea, streaming from the spout into the cup.
          const p = pot;
          if (stream > 0 && pouring >= 0 && alive(st, p)) {
            const c = cups[pouring];
            const sp = spoutOf(p, s);
            ctx.strokeStyle = css(tea, 0.85 * stream);
            ctx.lineWidth = 0.9 * u;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y);
            ctx.quadraticCurveTo(c.x + (sp.x - c.x) * 0.15, sp.y, c.x, c.y - 2.4 * u);
            ctx.stroke();
            ctx.fillStyle = css(lighten(tea, 0.5), 0.6 * stream);
            ctx.beginPath();
            ctx.arc(c.x + Math.sin(t * 20) * 0.5 * u, c.y - 2.6 * u, 0.6 * u, 0, TAU);
            ctx.fill();
          }
          // Steam curls over the full cups.
          ctx.strokeStyle = css(WHITE, 0.4 * sc);
          ctx.lineWidth = 0.5 * u;
          ctx.beginPath();
          for (const c of cups) {
            if (c.fill < 0.9) continue;
            for (let j = 0; j < 2; j++) {
              const x0 = c.x + (j - 0.5) * 1.2 * u;
              const y0 = c.y - 3 * u;
              ctx.moveTo(x0, y0);
              for (let q = 1; q <= 4; q++) ctx.lineTo(x0 + Math.sin(t * 3 + q + j * 2) * 0.8 * u, y0 - q * 1.2 * u);
            }
          }
          ctx.stroke();
        }
      },
      tap(tx, ty) {
        if (Math.abs(tx - cx) > rx * 1.4 || Math.abs(ty - top) > th * 1.8) return false;
        st.sfx("tea-pour", cx);
        st.burst(cx, top - 4 * u, 10, { kind: "sparkle", speed: 14 * u, life: 0.8, hue: 0.12, layer: "front" });
        return true;
      },
    };
  },
};

// --- a fox wedding in the sunshower ------------------------------------------------------

type FoxRole = "lantern" | "groom" | "bride" | "parasol" | "gift";
type Fox = { role: FoxRole; robe: RGB; phase: number };

/** One fox spirit walking upright in its robe, feet at the origin, facing +x, about 18 units tall. */
function drawFox(ctx: CanvasRenderingContext2D, f: Fox, t: number, s: Scene, walk: number) {
  const fur = s.tint(rgb(0xfff8ee), 0.3);
  const shade = s.tint(rgb(0xe8d8c4), 0.35);
  const mark = s.tint(rgb(0xe04a3a), 0.25);
  const ink = s.tint(rgb(0x3a2a2a), 0.3);
  const robe = s.tint(f.robe, 0.35);
  const step = Math.sin(walk + f.phase);
  const bob = Math.abs(Math.cos(walk + f.phase)) * 0.5;
  ctx.save();
  ctx.translate(0, -bob);
  // The great tail, sweeping behind with a golden tip.
  ctx.save();
  ctx.translate(-2.6, -6);
  ctx.rotate(-0.85 + Math.sin(t * 2 + f.phase) * 0.12);
  ctx.scale(0.8, 0.8);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-3, 2, -9, 1, -10.5, -4);
  ctx.bezierCurveTo(-11.5, -8, -8, -10, -6.5, -8.5);
  ctx.bezierCurveTo(-6, -5, -3, -3, 0, -2.6);
  ctx.closePath();
  ctx.fillStyle = css(fur);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-9.6, -6.8);
  ctx.bezierCurveTo(-11.2, -8.6, -8, -10.2, -6.5, -8.5);
  ctx.quadraticCurveTo(-7.4, -7.2, -9.6, -6.8);
  ctx.fillStyle = css(s.tint(rgb(0xffc86a), 0.3));
  ctx.fill();
  ctx.restore();
  // Feet stepping under the hem.
  ctx.fillStyle = css(ink);
  ctx.fillRect(-1.6 + step * 1.1, -1.2, 1.6, 1.2);
  ctx.fillRect(0.2 - step * 1.1, -1.2, 1.6, 1.2);
  // The robe, with its sash.
  ctx.beginPath();
  ctx.moveTo(-2.4, -11.4);
  ctx.lineTo(2.4, -11.4);
  ctx.lineTo(3.6, -1);
  ctx.lineTo(-3.8, -1);
  ctx.closePath();
  ctx.fillStyle = css(robe);
  ctx.fill();
  ctx.fillStyle = css(f.role === "bride" ? s.tint(rgb(0xffc8d0), 0.3) : s.tint(rgb(0xffd86a), 0.3));
  ctx.fillRect(-2.9, -7.4, 5.9, 1.3);
  ctx.strokeStyle = css(lighten(robe, 0.4));
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(-1.6, -11.4);
  ctx.lineTo(0.6, -7.4);
  ctx.lineTo(2.2, -11.4);
  ctx.stroke();
  if (f.role === "groom") {
    ctx.fillStyle = css(fur, 0.9);
    for (const [x, y] of [[-1.4, -9.6], [1.5, -9.6], [-2.4, -4]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, 0.45, 0, TAU);
      ctx.fill();
    }
  }
  // Arm and paw reaching forward to hold what it carries.
  ctx.strokeStyle = css(robe);
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0.4, -10);
  ctx.lineTo(3.2, -8.6);
  ctx.stroke();
  ctx.fillStyle = css(fur);
  ctx.beginPath();
  ctx.arc(3.6, -8.6, 0.75, 0, TAU);
  ctx.fill();
  // The head: a pointed snout, tall ears, red marks over closed, serene eyes.
  ctx.save();
  ctx.translate(0.6, -13.6);
  ctx.rotate(Math.sin(walk + f.phase) * 0.04);
  if (f.role !== "bride") {
    for (const ex of [-1.6, 1.2]) {
      ctx.beginPath();
      ctx.moveTo(ex - 1.2, -1.4);
      ctx.lineTo(ex + 0.1, -5.4);
      ctx.lineTo(ex + 1.3, -1.2);
      ctx.closePath();
      ctx.fillStyle = css(fur);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ex - 0.5, -1.6);
      ctx.lineTo(ex + 0.1, -4);
      ctx.lineTo(ex + 0.7, -1.5);
      ctx.closePath();
      ctx.fillStyle = css(mark, 0.8);
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.moveTo(-2.6, 0);
  ctx.quadraticCurveTo(-2.6, -2.8, 0, -2.8);
  ctx.quadraticCurveTo(2, -2.8, 2.8, -0.8);
  ctx.lineTo(5, 0.4);
  ctx.quadraticCurveTo(2.4, 2, 0, 2);
  ctx.quadraticCurveTo(-2.6, 2, -2.6, 0);
  ctx.closePath();
  ctx.fillStyle = css(fur);
  ctx.fill();
  ctx.fillStyle = css(shade, 0.7);
  ctx.beginPath();
  ctx.ellipse(-1, 1.2, 1.4, 0.6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(ink);
  ctx.beginPath();
  ctx.arc(5, 0.35, 0.45, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = css(ink);
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.arc(1.4, -0.6, 0.7, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.strokeStyle = css(mark);
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(0.4, -1.6);
  ctx.quadraticCurveTo(1.6, -2.4, 2.6, -1.4);
  ctx.stroke();
  if (f.role === "bride") {
    // The white wedding hood, wide and soft.
    ctx.beginPath();
    ctx.moveTo(-3.4, 1.8);
    ctx.quadraticCurveTo(-4, -4.4, 0.4, -4.2);
    ctx.quadraticCurveTo(4.2, -4, 3.6, -0.6);
    ctx.quadraticCurveTo(1.8, -1.6, 0, -1.4);
    ctx.quadraticCurveTo(-1.6, -1.2, -2, 1.8);
    ctx.closePath();
    ctx.fillStyle = css(s.tint(rgb(0xffffff), 0.25));
    ctx.fill();
    ctx.strokeStyle = css(shade);
    ctx.lineWidth = 0.35;
    ctx.stroke();
  }
  ctx.restore();
  // What it carries.
  if (f.role === "lantern") {
    const sw = Math.sin(t * 2.6 + f.phase) * 0.25;
    ctx.strokeStyle = css(s.tint(rgb(0x6a4a2a), 0.4));
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(3.4, -7.4);
    ctx.lineTo(7.2, -17);
    ctx.stroke();
    ctx.save();
    ctx.translate(7.2, -17);
    ctx.rotate(sw);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 1.4);
    ctx.stroke();
    const flick = 0.85 + 0.15 * Math.sin(t * 11 + f.phase * 3);
    glow(ctx, 0, 4, 7, rgb(0xffa040), 0.4 * flick);
    ctx.beginPath();
    ctx.ellipse(0, 4, 1.9, 2.6, 0, 0, TAU);
    ctx.fillStyle = css(mix(rgb(0xff6a3a), rgb(0xffd88a), flick - 0.55));
    ctx.fill();
    ctx.fillStyle = css(rgb(0x2a1a1a));
    ctx.fillRect(-1.2, 1.3, 2.4, 0.6);
    ctx.fillRect(-1.2, 6.1, 2.4, 0.6);
    ctx.strokeStyle = css(rgb(0xc83a2a), 0.5);
    ctx.lineWidth = 0.3;
    for (const dy of [3, 4, 5]) {
      ctx.beginPath();
      ctx.moveTo(-1.8, dy);
      ctx.lineTo(1.8, dy);
      ctx.stroke();
    }
    ctx.restore();
  } else if (f.role === "parasol") {
    // A tall red parasol held forward over the bride.
    ctx.strokeStyle = css(s.tint(rgb(0x6a4a2a), 0.4));
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(3.4, -8);
    ctx.lineTo(8.6, -23);
    ctx.stroke();
    ctx.save();
    ctx.translate(9, -23.5);
    ctx.rotate(0.12 + Math.sin(t * 1.6) * 0.04);
    ctx.beginPath();
    ctx.moveTo(-10, 2.4);
    ctx.quadraticCurveTo(-9, -3.6, 0, -4.4);
    ctx.quadraticCurveTo(9, -3.6, 10, 2.4);
    ctx.quadraticCurveTo(0, 0.6, -10, 2.4);
    ctx.closePath();
    const red = s.tint(rgb(0xd83a3a), 0.3);
    ctx.fillStyle = css(red);
    ctx.fill();
    ctx.strokeStyle = css(lighten(red, 0.35), 0.8);
    ctx.lineWidth = 0.35;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -4.3);
      ctx.quadraticCurveTo(i * 2.2, -2.4, i * 3.1, 1.2 + Math.abs(i) * 0.15);
      ctx.stroke();
    }
    ctx.fillStyle = css(s.tint(rgb(0xffd86a), 0.3));
    ctx.beginPath();
    ctx.arc(0, -4.6, 0.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (f.role === "gift") {
    ctx.fillStyle = css(s.tint(rgb(0x2a1a1a), 0.3));
    ctx.fillRect(2, -11.6, 4.4, 3);
    ctx.fillStyle = css(s.tint(rgb(0xc8323a), 0.3));
    ctx.fillRect(2, -12.6, 4.4, 1.2);
    ctx.fillStyle = css(s.tint(rgb(0xffd06a), 0.3));
    ctx.fillRect(3.9, -12.6, 0.6, 4);
  }
  ctx.restore();
}

const foxwedding: Surprise = {
  id: "foxwedding",
  line: "A fox wedding procession in the sunshower",
  fits: (s) => !s.light.dark && dry(s),
  start(st) {
    const s = st.scene;
    const u = s.u;
    const dir: 1 | -1 = chance(rand, 0.5) ? 1 : -1;
    const k = u * 0.74;
    const y = s.groundTop + (s.bandTop - s.groundTop) * 0.45;
    const gap = 14.5 * k;
    const roles: FoxRole[] = ["lantern", "lantern", "groom", "bride", "parasol", "gift", "lantern", "lantern"];
    const robes: Record<FoxRole, number> = { lantern: 0xe8603a, groom: 0x2a3050, bride: 0xffffff, parasol: 0x8a4ab0, gift: 0x3a8a6a };
    const foxes: Fox[] = roles.map((role, i) => ({ role, robe: rgb(role === "lantern" && i > 4 ? 0xd84a5a : robes[role]), phase: i * 1.3 }));
    // The parasol bearer walks close behind the bride.
    const offs = roles.map((r, i) => i * gap - (r === "parasol" ? 4 * k : 0) - (i > 4 ? 4 * k : 0));
    const len = offs[offs.length - 1];
    const lead0 = dir > 0 ? -12 * k : s.W + 12 * k;
    const dur = 19;
    const speed = (s.W + len + 30 * k) / dur;
    const wisps = Array.from({ length: 5 }, (_, i) => ({ off: (i + 0.5) * (len / 5), h: range(rand, 22, 32) * k, phase: rand() * TAU }));
    let lead = lead0;
    let walk = 0;
    let age = 0;
    let step = 0;
    let witness: Walker | null = null;
    st.shower(dur - 2);
    return {
      update(dt) {
        age += dt;
        lead += dir * speed * dt;
        walk += dt * 5.5;
        const env = win(age, 0, 1.5) * (1 - win(age, dur - 3, 2.5));
        // The light stays golden while it rains: a sun shower.
        st.shade(0.07 * env, [255, 214, 150]);
        if (chance(rand, dt * 7 * env)) st.burst(rand() * s.W, range(rand, 0, s.groundTop), 1, { kind: "sparkle", hue: range(rand, 0.1, 0.16), size: 1.1, speed: 3 * u, life: 0.6, layer: "front" });
        const mid = lead - dir * len / 2;
        if (step === 0 && age > 1.2) {
          step = 1;
          watch(st, s.W / 2, "rain", [], 0.2);
        }
        if (step === 1 && (dir > 0 ? lead > s.W * 0.3 : lead < s.W * 0.7)) {
          step = 2;
          watch(st, lead, "sparkle", [], 0);
        }
        const bride = lead - dir * offs[3];
        if (step === 2 && Math.abs(bride - s.W / 2) < s.W * 0.1) {
          step = 3;
          st.sfx("suzu-bell", bride);
          witness = calmWalker(st);
          watch(st, bride, "flower", [], 0);
          if (witness) witness.happy = 3;
        }
        if (step === 3 && (dir > 0 ? mid > s.W * 0.75 : mid < s.W * 0.25)) {
          step = 4;
          st.spark(speaker(st, witness), undefined, "foxwedding");
        }
        const tail = lead - dir * len;
        return dir > 0 ? tail < s.W + 14 * k : tail > -14 * k;
      },
      draw(ctx, layer, t) {
        if (layer !== "ground") return;
        // Fox fire: pale flames floating along above the procession.
        for (const w of wisps) {
          const wx = lead - dir * w.off + Math.sin(t * 1.3 + w.phase) * 3 * k;
          const wy = y - w.h + Math.sin(t * 2 + w.phase) * 2 * k;
          if (wx < -10 || wx > s.W + 10) continue;
          const fl = 0.75 + 0.25 * Math.sin(t * 9 + w.phase);
          glow(ctx, wx, wy, 6 * k, rgb(0xa8d8ff), 0.35 * fl);
          ctx.fillStyle = css(rgb(0xe8f6ff), 0.75 * fl);
          ctx.beginPath();
          ctx.moveTo(wx, wy - 2.6 * k * fl);
          ctx.quadraticCurveTo(wx + 1.3 * k, wy, wx, wy + 1.2 * k);
          ctx.quadraticCurveTo(wx - 1.3 * k, wy, wx, wy - 2.6 * k * fl);
          ctx.fill();
        }
        // Drawn back to front, so the parasol bearer's arm falls behind the bride.
        for (let i = foxes.length - 1; i >= 0; i--) {
          const fx = lead - dir * offs[i];
          if (fx < -30 * k || fx > s.W + 30 * k) continue;
          ctx.fillStyle = css([10, 14, 30], 0.14);
          ctx.beginPath();
          ctx.ellipse(fx, y, 4 * k, 1 * k, 0, 0, TAU);
          ctx.fill();
          ctx.save();
          ctx.translate(fx, y);
          ctx.scale(k * dir, k);
          drawFox(ctx, foxes[i], t, s, walk);
          ctx.restore();
        }
      },
      tap(tx, ty) {
        const hit = foxes.some((_, i) => {
          const fx = lead - dir * offs[i];
          return Math.abs(tx - fx) < 12 * k && ty >= y - 24 * k && ty <= y + 4 * k;
        });
        if (!hit) return false;
        st.sfx("suzu-bell", tx);
        st.burst(tx, ty - 6 * k, 10, { kind: "sparkle", speed: 16 * u, life: 0.9, hue: 0.12, layer: "front" });
        return true;
      },
    };
  },
};

// --- a wind spirit ---------------------------------------------------------------------------

type Pt = { x: number; y: number };
type Leaf = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; age: number; life: number; c: RGB; size: number };

/** A point on the smooth curve through the points, at u from 0 to points.length - 1. */
function along(pts: readonly Pt[], u: number): Pt {
  const n = pts.length - 1;
  const i = Math.max(0, Math.min(n - 1, Math.floor(u)));
  const f = Math.max(0, Math.min(1, u - i));
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(n, i + 2)];
  const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
  return { x: cr(p0.x, p1.x, p2.x, p3.x), y: cr(p0.y, p1.y, p2.y, p3.y) };
}

/** What the wind carries here: petals, leaves or flakes in the place's own colors. */
function windColors(s: Scene): number[] {
  const p = s.place.toLowerCase();
  if (s.climate === "cold" || s.wx.precip === "snow" || p.includes("snow")) return [0xffffff, 0xe8f4ff, 0xd8ecff];
  if (p.includes("sakura") || p.includes("cherry")) return [0xffc8dc, 0xffb0cc, 0xffe4ee];
  if (p.includes("maple") || p.includes("autumn")) return [0xe8603a, 0xf29a3a, 0xd8402a, 0xffc04a];
  if (p.includes("ginkgo")) return [0xffd23a, 0xf2c02a, 0xffe07a];
  return [0x7ac85a, 0x9ad870, 0x5aa84a, 0xffc8dc, 0xfff0a0];
}

const windspirit: Surprise = {
  id: "windspirit",
  line: "A wind spirit is rushing through",
  fits: (s) => s.wx.precip !== "storm",
  start(st) {
    const s = st.scene;
    const u = s.u;
    const dir: 1 | -1 = s.wind > 0.5 ? 1 : s.wind < -0.5 ? -1 : chance(rand, 0.5) ? 1 : -1;
    const target = calmWalker(st);
    const tx = target ? target.x : s.W * range(rand, 0.35, 0.65);
    const ty = target ? target.y - 12 * u : s.bandTop - 10 * u;
    const hi = Math.max(12 * u, s.horizon * 0.3);
    const low = Math.max(hi + 10 * u, s.horizon * 0.8);
    const orbit: Pt[] = [];
    // Around the one it chose, one and a quarter turns, passing behind and in front.
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * TAU * 1.1;
      orbit.push({ x: tx - dir * Math.cos(a) * 16 * u, y: ty + Math.sin(a) * 9 * u });
    }
    const pts: Pt[] = [
      { x: dir > 0 ? -40 * u : s.W + 40 * u, y: hi },
      { x: tx - dir * s.W * 0.3, y: low },
      { x: tx - dir * 22 * u, y: ty + 2 * u },
      ...orbit,
      { x: tx + dir * s.W * 0.22, y: low },
      { x: tx + dir * s.W * 0.38, y: hi * 0.8 },
      { x: dir > 0 ? s.W + 60 * u : -60 * u, y: hi * 0.6 },
    ];
    const D = 10.5;
    const trail: Pt[] = [];
    const N = 40;
    const leaves: Leaf[] = [];
    const colors = windColors(s).map((c) => s.tint(rgb(c), 0.35));
    const touched = new Set<Walker>();
    const ribbon = s.tint(rgb(0xc8f8e8), 0.25);
    const ribbon2 = s.tint(rgb(0xb8ccff), 0.25);
    const edge = s.tint(rgb(0x6ab8c8), 0.3);
    let head: Pt = pts[0];
    let vx = 0;
    let age = 0;
    let shed = 0;
    let step = 0;
    return {
      update(dt, t) {
        age += dt;
        const q = Math.min(1, age / D);
        // Slower around its friend, quick on the way in and out.
        const warp = q < 0.25 ? (q / 0.25) * 0.24 : q < 0.62 ? 0.24 + ((q - 0.25) / 0.37) * 0.5 : 0.74 + ((q - 0.62) / 0.38) * 0.26;
        const next = along(pts, warp * (pts.length - 1));
        vx = (next.x - head.x) / Math.max(dt, 1e-3);
        head = next;
        if (age < D + 0.2) trail.unshift({ x: head.x, y: head.y });
        if (trail.length > N || (age > D && trail.length)) trail.pop();
        const strength = win(age, 0.5, 1.5) * (1 - win(age, D - 1.5, 1.5));
        if (strength > 0) st.gust(Math.sign(vx || dir) * 26 * u * strength);
        if (step === 0 && age > 0.8) {
          step = 1;
          watch(st, head.x, "alert", [target], 0.2);
        }
        if (step === 1 && warp > 0.27) {
          step = 2;
          if (alive(st, target) && CALM.includes(target.state)) {
            st.dance(target, 3.4);
            say(target, "swirl", 2.6);
            target.happy = 4;
            touched.add(target);
          }
        }
        // Everyone it brushes past is lifted off their feet a little.
        if (head.y > s.horizon && strength > 0.2) {
          for (const w of st.walkers) {
            if (w.guest || touched.has(w) || !CALM.includes(w.state) || Math.abs(w.x - head.x) > 14 * u) continue;
            touched.add(w);
            w.state = "react";
            w.timer = range(rand, 1.8, 2.6);
            w.dir = vx > 0 ? -1 : 1;
            w.vz = 70 * u;
            w.spin = Math.sign(vx || 1) * 0.35;
            say(w, "swirl", 2);
          }
        }
        if (step === 2 && age > D - 1.2) {
          step = 3;
          st.spark(speaker(st, target), undefined, "windspirit");
        }
        // Petals and leaves stream along behind it.
        shed -= dt;
        if (shed <= 0 && age < D - 0.6 && head.x > -10 && head.x < s.W + 10) {
          shed = 0.035;
          const tp = trail[Math.min(trail.length - 1, 6)] ?? head;
          leaves.push({ x: tp.x + range(rand, -5, 5) * u, y: tp.y + range(rand, -5, 5) * u, vx: vx * 0.35 + range(rand, -10, 10) * u, vy: range(rand, -12, 6) * u, rot: rand() * TAU, vr: range(rand, -6, 6), age: 0, life: range(rand, 1.4, 2.4), c: pick(rand, colors), size: range(rand, 1, 1.6) * u });
        }
        for (const l of leaves) {
          l.age += dt;
          l.vx *= 1 - dt * 0.6;
          l.vy += (8 * u - l.vy) * dt * 0.8;
          l.x += l.vx * dt + Math.sin(t * 3 + l.rot) * 6 * u * dt;
          l.y += l.vy * dt;
          l.rot += l.vr * dt;
        }
        for (let i = leaves.length - 1; i >= 0; i--) if (leaves[i].age > leaves[i].life) leaves.splice(i, 1);
        return age < D || trail.length > 0 || leaves.length > 0;
      },
      draw(ctx, layer, t) {
        if (layer !== "front") return;
        for (const l of leaves) {
          const a = Math.min(1, (l.life - l.age) / 0.5);
          ctx.save();
          ctx.translate(l.x, l.y);
          ctx.rotate(l.rot);
          ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(l.rot * 1.7)));
          ctx.fillStyle = css(l.c, a);
          ctx.beginPath();
          ctx.moveTo(-l.size, 0);
          ctx.quadraticCurveTo(0, -l.size * 0.8, l.size, 0);
          ctx.quadraticCurveTo(0, l.size * 0.8, -l.size, 0);
          ctx.fill();
          ctx.restore();
        }
        if (trail.length < 3) return;
        const n = trail.length;
        if (s.light.dark) glow(ctx, trail[0].x, trail[0].y, 14 * u, rgb(0xc8f0ff), 0.25);
        // Two ribbons, twisting around each other, thinning to nothing.
        for (const [col, phase, wid, alpha] of [[ribbon, 0, 8, 0.62], [ribbon2, Math.PI, 5, 0.55]] as const) {
          for (let i = 0; i < n - 1; i++) {
            const a = trail[i];
            const b = trail[i + 1];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1;
            const nx = -dy / d;
            const ny = dx / d;
            const f0 = i / (n - 1);
            const f1 = (i + 1) / (n - 1);
            const tw0 = Math.sin(t * 6 - i * 0.45 + phase) * 3 * u * f0;
            const tw1 = Math.sin(t * 6 - (i + 1) * 0.45 + phase) * 3 * u * f1;
            const w0 = wid * u * Math.pow(1 - f0, 0.8) * (0.7 + 0.3 * Math.sin(t * 4 - i * 0.6));
            const w1 = wid * u * Math.pow(1 - f1, 0.8) * (0.7 + 0.3 * Math.sin(t * 4 - (i + 1) * 0.6));
            ctx.fillStyle = css(col, alpha * (1 - f0 * 0.8));
            ctx.beginPath();
            ctx.moveTo(a.x + nx * (tw0 + w0), a.y + ny * (tw0 + w0));
            ctx.lineTo(b.x + nx * (tw1 + w1), b.y + ny * (tw1 + w1));
            ctx.lineTo(b.x + nx * (tw1 - w1 * 0.3), b.y + ny * (tw1 - w1 * 0.3));
            ctx.lineTo(a.x + nx * (tw0 - w0 * 0.3), a.y + ny * (tw0 - w0 * 0.3));
            ctx.closePath();
            ctx.fill();
          }
        }
        // A fine line of its body, so it reads against a pale sky too.
        ctx.strokeStyle = css(edge, 0.35);
        ctx.lineWidth = 0.6 * u;
        ctx.beginPath();
        for (let i = 0; i < Math.min(n, 26); i++) {
          const p = trail[i];
          const y = p.y + Math.sin(t * 6 - i * 0.45) * 3 * u * (i / (n - 1));
          if (i === 0) ctx.moveTo(p.x, y);
          else ctx.lineTo(p.x, y);
        }
        ctx.stroke();
        // Little curls of air peeling off.
        ctx.strokeStyle = css(WHITE, 0.6);
        ctx.lineWidth = 0.6 * u;
        ctx.beginPath();
        for (let i = 6; i < n; i += 8) {
          const p = trail[i];
          const r = (2.5 + (i / n) * 2) * u;
          ctx.moveTo(p.x + r, p.y);
          ctx.arc(p.x, p.y, r, 0, Math.PI * 1.4);
        }
        ctx.stroke();
        // The face at the front: a soft round head, closed happy eyes, a small smile.
        const h = trail[0];
        const back = trail[Math.min(3, n - 1)];
        const ang = Math.atan2(h.y - back.y, h.x - back.x);
        const flip = Math.cos(ang) < 0 ? -1 : 1;
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(ang);
        ctx.scale(1.35 * u, 1.35 * u * flip);
        ctx.beginPath();
        ctx.moveTo(5.2, 0);
        ctx.bezierCurveTo(5.2, -4.6, -1.5, -5.2, -5, -2.2);
        ctx.quadraticCurveTo(-7, 0, -5, 2.2);
        ctx.bezierCurveTo(-1.5, 5.2, 5.2, 4.6, 5.2, 0);
        ctx.fillStyle = css(lighten(ribbon, 0.45), 0.92);
        ctx.fill();
        ctx.strokeStyle = css(edge, 0.55);
        ctx.lineWidth = 0.5;
        ctx.stroke();
        ctx.strokeStyle = css(rgb(0x3a5a6a), 0.85);
        ctx.lineWidth = 0.55;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(1.2, -1.1, 0.8, Math.PI + 0.3, TAU - 0.3);
        ctx.moveTo(4.1, -1.1);
        ctx.arc(3.3, -1.1, 0.8, Math.PI + 0.3, TAU - 0.3);
        ctx.moveTo(1.6, 1.3);
        ctx.quadraticCurveTo(2.4, 2.2, 3.2, 1.3);
        ctx.stroke();
        ctx.fillStyle = css(rgb(0xffa8c0), 0.55);
        ctx.beginPath();
        ctx.arc(0.2, 0.9, 0.8, 0, TAU);
        ctx.arc(4.6, 0.8, 0.6, 0, TAU);
        ctx.fill();
        ctx.restore();
      },
      tap(tx, ty) {
        const hit = trail.some((pt) => Math.hypot(pt.x - tx, pt.y - ty) < 14 * u);
        if (!hit) return false;
        st.gust(dir * 28 * u);
        st.sfx("kite-snap", tx);
        st.burst(tx, ty, 12, { kind: "petal", speed: 20 * u, life: 1.2, hue: 0.52, layer: "front" });
        return true;
      },
    };
  },
};

// --- a magic circle that lets a visitor through ---------------------------------------------

/** A small made-up glyph for the ring of the circle, one of six shapes. */
function glyph(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, kind: number) {
  switch (kind % 6) {
    case 0:
      ctx.moveTo(x - r, y + r);
      ctx.lineTo(x, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x - r * 0.5, y);
      ctx.lineTo(x + r * 0.5, y);
      break;
    case 1:
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
      ctx.moveTo(x, y - r);
      ctx.lineTo(x, y + r);
      break;
    case 2:
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      ctx.lineTo(x + r, y + r);
      break;
    case 3:
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      break;
    case 4:
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x, y - r * 2, x + r, y);
      ctx.moveTo(x, y - r * 0.4);
      ctx.lineTo(x, y + r);
      break;
    default:
      ctx.moveTo(x + r * 0.6, y - r * 0.6);
      ctx.arc(x, y, r * 0.85, -Math.PI / 4, Math.PI * 1.25);
      ctx.moveTo(x - r, y + r);
      ctx.lineTo(x + r, y + r);
  }
}

const portal: Surprise = {
  id: "portal",
  line: "A magic circle is opening",
  fits: (s) => s.wx.precip !== "storm",
  start(st) {
    const s = st.scene;
    const u = s.u;
    const band = s.bandBottom - s.bandTop;
    // An open patch of ground, away from where everyone stands.
    let cx = s.W / 2;
    let best = -1;
    for (let i = 0; i < 8; i++) {
      const x = range(rand, s.W * 0.25, s.W * 0.75);
      const room = Math.min(...st.walkers.map((w) => Math.abs(w.x - x)), s.W);
      if (room > best) {
        best = room;
        cx = x;
      }
    }
    const cy = s.bandTop + band * 0.42;
    const R = 16 * u;
    const flat = 0.3;
    const hue = pick(rand, [0x8af0ff, 0xc8a0ff, 0xffd86a, 0x9affc8]);
    const line = s.tint(rgb(hue), 0.15);
    const core = lighten(line, 0.6);
    const colTop = Math.max(0, cy - Math.max(s.H * 0.75, 90 * u));
    let guest: Walker | null = null;
    let greeter: Walker | null = null;
    let away: 1 | -1 = 1;
    let age = 0;
    let step = 0;
    let gone = false;
    return {
      update(dt) {
        age += dt;
        if (step === 0 && age > 0.4) {
          step = 1;
          st.burst(cx, cy, 10, { kind: "sparkle", speed: 16 * u, life: 0.8, layer: "front", hue: 0.55 });
        }
        if (step === 1 && age > 2.4) {
          step = 2;
          st.shake(0.4);
          st.sfx("portal-pulse", cx);
          watch(st, cx, "alert", [], 0.4);
        }
        if (step === 2 && age > 3.6) {
          step = 3;
          guest = st.join({ x: cx, guest: true });
          guest.y = guest.laneY = cy + 1 * u;
          hold(guest, chance(rand, 0.5) ? 1 : -1);
          guest.lift = 16 * u;
          guest.flash = 1.6;
          st.burst(cx, cy - 18 * u, 14, { kind: "sparkle", speed: 26 * u, life: 1, layer: "front", hue: 0.55 });
        }
        const g = guest;
        const here = alive(st, g);
        if (step === 3) {
          if (here && g.state === "idle") {
            g.timer = 99;
            g.lift = Math.max(0, g.lift - 14 * u * dt);
          }
          if (age > 5) {
            step = 4;
            const others = st.walkers.filter((w) => !w.guest && CALM.includes(w.state));
            greeter = others.sort((a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx))[0] ?? null;
            away = greeter ? (greeter.x >= cx ? 1 : -1) : cx < s.W / 2 ? 1 : -1;
            if (here) {
              g.lift = 0;
              say(g, "sparkle", 2);
              g.dir = away;
            }
            watch(st, cx, "question", [greeter], 0.3);
          }
        }
        if (step === 4 && age > 5.6) {
          // It steps out of the light toward the nearest one.
          step = 5;
          if (here && g.state === "idle") {
            g.goal = { x: clamp(cx + away * 15 * u, 10 * u, s.W - 10 * u), y: cy + 2 * u, then: "idle", seconds: 99, face: away };
            g.state = "goto";
          }
          if (alive(st, greeter) && CALM.includes(greeter.state)) {
            greeter.goal = { x: clamp(cx + away * 31 * u, 8 * u, s.W - 8 * u), y: cy + 2 * u, then: "idle", seconds: 99, face: away > 0 ? -1 : 1 };
            greeter.state = "goto";
            greeter.target = null;
            say(greeter, "alert", 1.4);
          } else greeter = null;
        }
        if (step === 5 && age > 7.4) {
          step = 6;
          // A wave hello: a hop and a heart.
          if (here) {
            g.vz = 60 * u;
            g.happy = 3;
            say(g, "heart", 2);
          }
        }
        if (step === 6 && age > 8.6) {
          step = 7;
          if (alive(st, greeter) && greeter.state === "idle") {
            greeter.vz = 50 * u;
            greeter.happy = 3;
            say(greeter, "heart", 2);
          }
          if (here) say(g, pick(rand, ["star", "note", "flower"] as const), 2, 0.9);
        }
        if (step === 7 && age > 10.6) {
          // The light flickers: time to go home.
          step = 8;
          if (here && (g.state === "idle" || g.state === "goto")) {
            g.goal = { x: cx, y: cy + 1 * u, then: "idle", seconds: 99, face: away };
            g.state = "goto";
            say(g, "dots", 1.4);
          }
        }
        if (step === 8 && age > 12.2) {
          step = 9;
          if (here) {
            hold(g, away);
            g.vz = 50 * u;
            say(g, "heart", 1.6);
          }
        }
        if (step === 9 && age > 13) {
          step = 10;
          if (here) g.flash = 1.6;
        }
        if (step === 10) {
          if (here && g.state === "idle") {
            g.timer = 99;
            g.lift += 22 * u * dt;
            g.size = Math.max(0.15, g.size - dt * 0.7);
          }
          if (!gone && age > 14.1) {
            gone = true;
            if (here) {
              st.burst(g.x, g.y - g.lift - 6 * u, 16, { kind: "sparkle", speed: 22 * u, life: 0.9, layer: "front", hue: 0.55 });
              st.walkers.splice(st.walkers.indexOf(g), 1);
            }
            step = 11;
          }
        }
        if (step === 11 && age > 14.6) {
          step = 12;
          if (alive(st, greeter)) {
            greeter.state = "react";
            greeter.timer = 2.5;
            greeter.goal = null;
            say(greeter, "sparkle", 2);
          }
          st.spark(speaker(st, greeter), undefined, "portal");
        }
        if (step >= 5 && step < 12 && greeter && !alive(st, greeter)) greeter = null;
        if (step >= 5 && step < 11 && alive(st, greeter) && greeter.state === "idle") greeter.timer = 99;
        if (chance(rand, dt * 10 * colA())) st.burst(cx + range(rand, -0.7, 0.7) * R, cy - rand() * 8 * u, 1, { kind: "sparkle", speed: 3 * u, up: 26 * u, life: 1.2, size: 1.3, layer: "front", hue: 0.55 });
        return age < 16.8;
      },
      draw(ctx, layer, t) {
        if (layer !== "ground") return;
        const drawn = win(age, 0.3, 1.9) * (1 - win(age, 14.8, 1.8));
        if (drawn <= 0) return;
        const glyphs = win(age, 1.4, 1.2) * (1 - win(age, 14.6, 1.2));
        const star = win(age, 1.8, 0.9) * (1 - win(age, 14.4, 1.2));
        const flick = age > 10.6 && age < 13.6 ? 0.75 + 0.25 * Math.sin(age * 30) : 1;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, flat);
        // A glow pooled on the ground.
        const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.25);
        pg.addColorStop(0, css(core, 0.45 * drawn * flick));
        pg.addColorStop(1, css(line, 0));
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.25, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        // The rings draw themselves around, the outer one way, the inner the other.
        const spin = t * 0.35;
        ctx.strokeStyle = css(line, 0.9 * flick);
        ctx.lineWidth = 1.3 * u;
        ctx.beginPath();
        ctx.arc(0, 0, R, spin, spin + TAU * drawn);
        ctx.stroke();
        ctx.lineWidth = 0.7 * u;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.8, -spin * 1.4, -spin * 1.4 - TAU * win(age, 0.7, 1.6) * (1 - win(age, 14.8, 1.8)), true);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.32, 0, TAU * star);
        ctx.stroke();
        if (glyphs > 0) {
          const n = 12;
          ctx.strokeStyle = css(core, 0.85 * flick);
          ctx.lineWidth = 0.55 * u;
          ctx.beginPath();
          for (let i = 0; i < Math.round(n * glyphs); i++) {
            const a = spin + (i / n) * TAU;
            glyph(ctx, Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 1.3 * u, i);
          }
          ctx.stroke();
        }
        if (star > 0) {
          // An eight-pointed star of two squares, turning slowly the other way.
          ctx.strokeStyle = css(line, 0.85 * star * flick);
          ctx.lineWidth = 0.7 * u;
          ctx.beginPath();
          for (let sq = 0; sq < 2; sq++) {
            for (let i = 0; i <= 4; i++) {
              const a = -spin * 0.6 + (sq * Math.PI) / 4 + (i * Math.PI) / 2;
              const px = Math.cos(a) * R * 0.78;
              const py = Math.sin(a) * R * 0.78;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
          }
          ctx.stroke();
        }
        ctx.restore();
        // The column of light, rising out of it.
        const col = colA();
        if (col > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const top = cy - (cy - colTop) * Math.min(1, col * 1.3);
          const w = R * 0.92 * (0.4 + 0.6 * col);
          const gx = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
          gx.addColorStop(0, css(line, 0));
          gx.addColorStop(0.3, css(line, 0.22 * col * flick));
          gx.addColorStop(0.5, css(core, 0.5 * col * flick));
          gx.addColorStop(0.7, css(line, 0.22 * col * flick));
          gx.addColorStop(1, css(line, 0));
          ctx.fillStyle = gx;
          // In bands, each fainter than the one below, so its top melts into the sky.
          const bands = 7;
          for (let j = 0; j < bands; j++) {
            const y0 = cy - ((cy - top) * j) / bands;
            const y1 = cy - ((cy - top) * (j + 1)) / bands;
            const w0 = w * (1 - 0.3 * (j / bands));
            const w1 = w * (1 - 0.3 * ((j + 1) / bands));
            ctx.globalAlpha = Math.pow(1 - j / bands, 1.5);
            ctx.beginPath();
            ctx.moveTo(cx - w0, y0);
            ctx.lineTo(cx - w1, y1);
            ctx.lineTo(cx + w1, y1);
            ctx.lineTo(cx + w0, y0);
            if (j === 0) ctx.ellipse(cx, cy, w, w * flat, 0, 0, Math.PI);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
      },
      tap(tx, ty) {
        if (Math.abs(tx - cx) > R * 1.3 || ty < colTop || ty > cy + R * 0.6) return false;
        st.sfx("portal-pulse", cx);
        st.burst(tx, ty, 14, { kind: "sparkle", speed: 20 * u, life: 1, hue: 0.55, layer: "front" });
        return true;
      },
    };
    function colA() {
      return win(age, 2.4, 1) * (1 - win(age, 13.9, 0.9));
    }
  },
};

// --- a little train riding the stars ---------------------------------------------------------

/** A scale for things in the sky, so a short wide sky is not crowded. */
const skyScale = (s: Scene) => s.u * Math.min(1, s.horizon / (75 * s.u));

function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.48 : r;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function wheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, rim: RGB, hub: RGB) {
  ctx.fillStyle = css(rim);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = css(hub);
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * Math.PI) / 3;
    ctx.moveTo(x - Math.cos(a) * r * 0.75, y - Math.sin(a) * r * 0.75);
    ctx.lineTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75);
  }
  ctx.stroke();
}

/** The engine, facing +x, rails at y 0, about 20 units long. */
function drawEngine(ctx: CanvasRenderingContext2D, t: number, roll: number, body: RGB) {
  const gold: RGB = rgb(0xffd86a);
  const dark: RGB = rgb(0x1e1e2e);
  const lamp: RGB = rgb(0xfff0b0);
  // The headlamp's beam, reaching ahead into the dark.
  const beam = ctx.createLinearGradient(10, 0, 30, 0);
  beam.addColorStop(0, css(lamp, 0.35));
  beam.addColorStop(1, css(lamp, 0));
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(10.5, -7.8);
  ctx.lineTo(30, -12);
  ctx.lineTo(30, -2);
  ctx.lineTo(10.5, -6.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(dark);
  ctx.fillRect(-9.5, -3.6, 20, 1.6);
  ctx.beginPath();
  ctx.moveTo(10.5, -3.6);
  ctx.lineTo(13, -0.6);
  ctx.lineTo(10.5, -0.6);
  ctx.closePath();
  ctx.fill();
  for (const [x, r] of [[-6, 2.3], [-1.2, 2.3], [3.6, 2.3], [8.2, 1.5]] as const) wheel(ctx, x, -1.6 - (2.3 - r) * 0.3, r, roll / r, darken(body, 0.45), gold);
  ctx.strokeStyle = css(gold);
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(-6 + Math.cos(roll / 2.3) * 1.3, -1.6 + Math.sin(roll / 2.3) * 1.3);
  ctx.lineTo(3.6 + Math.cos(roll / 2.3) * 1.3, -1.6 + Math.sin(roll / 2.3) * 1.3);
  ctx.stroke();
  // Boiler, bands, dome and funnel.
  ctx.fillStyle = css(body);
  ctx.beginPath();
  ctx.roundRect(-2.5, -9.4, 13, 5.8, [0.5, 2.6, 2.6, 0.5]);
  ctx.fill();
  ctx.fillStyle = css(lighten(body, 0.3), 0.6);
  ctx.fillRect(-2.5, -8.8, 12.4, 1);
  ctx.fillStyle = css(gold);
  for (const x of [1, 5.2, 9]) ctx.fillRect(x, -9.4, 0.6, 5.8);
  ctx.beginPath();
  ctx.arc(3.1, -9.4, 1.5, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = css(dark);
  ctx.beginPath();
  ctx.moveTo(6.6, -9.4);
  ctx.lineTo(7, -12.6);
  ctx.lineTo(5.6, -14);
  ctx.lineTo(9.8, -14);
  ctx.lineTo(8.4, -12.6);
  ctx.lineTo(8.8, -9.4);
  ctx.closePath();
  ctx.fill();
  // The cab, its warm window, and the conductor's ears in it.
  ctx.fillStyle = css(darken(body, 0.15));
  ctx.fillRect(-9.5, -13, 7.4, 9.4);
  ctx.fillStyle = css(darken(body, 0.5));
  ctx.fillRect(-10.4, -14.2, 9.2, 1.4);
  const flick = 0.9 + 0.1 * Math.sin(t * 7);
  ctx.fillStyle = css(mix(rgb(0xffc860), lamp, 0.4), flick);
  ctx.fillRect(-8.2, -11.6, 4.8, 3.6);
  ctx.fillStyle = css(dark, 0.85);
  ctx.beginPath();
  ctx.arc(-5.6, -8.4, 1.5, Math.PI, TAU);
  ctx.moveTo(-6.9, -9);
  ctx.lineTo(-6.6, -10.9);
  ctx.lineTo(-5.9, -9.6);
  ctx.moveTo(-5.3, -9.6);
  ctx.lineTo(-4.6, -10.9);
  ctx.lineTo(-4.3, -9);
  ctx.fill();
  // The lamp itself.
  ctx.fillStyle = css(lamp);
  ctx.beginPath();
  ctx.arc(10.6, -7, 1.1, 0, TAU);
  ctx.fill();
}

/** A carriage, centered on x 0, rails at y 0, about 16 units long, windows lit. */
function drawCoach(ctx: CanvasRenderingContext2D, t: number, roll: number, body: RGB, seed: number) {
  const gold: RGB = rgb(0xffd86a);
  ctx.fillStyle = css(rgb(0x1e1e2e));
  ctx.fillRect(-7.6, -3.4, 15.2, 1.4);
  for (const x of [-4.6, 4.6]) wheel(ctx, x, -1.6, 1.7, roll / 1.7, darken(body, 0.45), gold);
  ctx.fillStyle = css(body);
  ctx.beginPath();
  ctx.roundRect(-8, -11.4, 16, 8.2, 1.2);
  ctx.fill();
  ctx.fillStyle = css(darken(body, 0.35));
  ctx.beginPath();
  ctx.moveTo(-8.6, -11);
  ctx.quadraticCurveTo(0, -14, 8.6, -11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(gold);
  ctx.fillRect(-8, -5, 16, 0.6);
  for (let i = 0; i < 3; i++) {
    const wx = -6.4 + i * 4.6;
    const on = 0.85 + 0.15 * Math.sin(t * 5 + i * 2 + seed);
    ctx.fillStyle = css(rgb(0xffd890), on);
    ctx.beginPath();
    ctx.roundRect(wx, -10, 3.4, 3.8, 0.8);
    ctx.fill();
    if ((i + seed) % 2 === 0) {
      // Someone looking out at the stars.
      ctx.fillStyle = css(rgb(0x3a2a3a), 0.8);
      ctx.beginPath();
      ctx.arc(wx + 1.7, -6.6, 1.2, Math.PI, TAU);
      ctx.fill();
    }
  }
}

type Puff = { x: number; y: number; vx: number; vy: number; age: number; life: number; rot: number; vr: number };

const startrain: Surprise = {
  id: "startrain",
  line: "A little train is riding the stars",
  fits: (s) => dark(s) && s.wx.precip !== "storm",
  start(st) {
    const s = st.scene;
    const u = s.u;
    const k = skyScale(s) * 0.95;
    const dir: 1 | -1 = chance(rand, 0.5) ? 1 : -1;
    const base = s.horizon * 0.62;
    const amp = s.horizon * 0.3;
    const ph = rand() * TAU;
    const trackY = (x: number) => base - amp * Math.sin(Math.PI * (x / s.W)) + Math.sin((x / s.W) * TAU * 1.3 + ph) * 3 * k;
    const cars = [{ len: 21, off: 0 }, { len: 16, off: 0 }, { len: 16, off: 0 }, { len: 16, off: 0 }];
    let acc = 0;
    for (let i = 0; i < cars.length; i++) {
      cars[i].off = acc + (i === 0 ? 0 : cars[i].len / 2) * k;
      acc += (i === 0 ? 10.5 : cars[i].len) * k + 1.4 * k;
      if (i === 0) cars[i].off = 0;
    }
    const tail = acc;
    const D = 15;
    const from = dir > 0 ? -30 * k : s.W + 30 * k;
    const speed = (s.W + tail + 60 * k) / D;
    const paints = [0xc83a4a, 0x2a8a8a, 0x5a4ab0, 0x2a5aa8].map((c) => s.tint(rgb(c), 0.2));
    const puffs: Puff[] = [];
    let head = from;
    let roll = 0;
    let puffIn = 0;
    let age = 0;
    let step = 0;
    let fan: Walker | null = null;
    /** Where the track is at x, and its slope as an angle, the same whichever way the train runs. */
    const pose = (x: number) => ({ y: trackY(x), a: Math.atan2(trackY(x + 1) - trackY(x - 1), 2) });
    return {
      update(dt) {
        age += dt;
        head += dir * speed * dt;
        roll += (speed / k) * dt;
        puffIn -= dt;
        if (puffIn <= 0 && age < D + 1) {
          puffIn = 0.28;
          const { y, a } = pose(head);
          // The funnel's top: (7.6, -14) on the engine, mirrored to its heading and tilted with the track.
          const cx = head + dir * 7.6 * k * Math.cos(a) + 14 * k * Math.sin(a);
          const cy = y + dir * 7.6 * k * Math.sin(a) - 14 * k * Math.cos(a);
          puffs.push({ x: cx, y: cy, vx: -dir * speed * 0.25 + range(rand, -3, 3) * k, vy: -range(rand, 7, 11) * k, age: 0, life: range(rand, 1.8, 2.4), rot: rand() * TAU, vr: range(rand, -1.2, 1.2) });
        }
        for (const p of puffs) {
          p.age += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy *= 1 - dt * 0.8;
          p.rot += p.vr * dt;
        }
        while (puffs.length && puffs[0].age > puffs[0].life) puffs.shift();
        if (step === 0 && (dir > 0 ? head > s.W * 0.12 : head < s.W * 0.88)) {
          step = 1;
          watch(st, head, "star", [], 0.4);
        }
        if (step === 1 && (dir > 0 ? head > s.W * 0.5 : head < s.W * 0.5)) {
          // A toot of the whistle as it passes overhead; someone dances to it.
          step = 2;
          const { y } = pose(head);
          st.sfx("star-train-chime", head);
          st.burst(head, y - 16 * k, 10, { kind: "sparkle", speed: 16 * u, life: 1, hue: 0.14, layer: "sky" });
          fan = calmWalker(st);
          if (fan) {
            st.dance(fan, 3.2);
            fan.dir = head >= fan.x ? 1 : -1;
          }
          watch(st, head, pick(rand, ["moon", "heart"] as const), [fan], 0.5);
        }
        if (step === 2 && (dir > 0 ? head - tail > s.W * 0.72 : head + tail < s.W * 0.28)) {
          step = 3;
          st.spark(speaker(st, fan), undefined, "startrain");
        }
        return (dir > 0 ? head - tail < s.W + 70 * k : head + tail > -70 * k) || puffs.length > 0;
      },
      draw(ctx, layer, t) {
        if (layer !== "sky") return;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        // The track of light: laid down just ahead, fading away behind.
        const ahead = head + dir * 46 * k;
        const behind = head - dir * (tail + 90 * k);
        const x0 = Math.max(-10, Math.min(ahead, behind));
        const x1 = Math.min(s.W + 10, Math.max(ahead, behind));
        if (x1 > x0) {
          const g = ctx.createLinearGradient(behind, 0, ahead, 0);
          g.addColorStop(0, "rgba(255,240,190,0)");
          g.addColorStop(0.55, "rgba(255,240,190,0.75)");
          g.addColorStop(0.9, "rgba(255,248,220,0.9)");
          g.addColorStop(1, "rgba(255,248,220,0)");
          ctx.strokeStyle = g;
          ctx.lineCap = "round";
          for (const [w, a] of [[3.2 * k, 0.25], [0.9 * k, 1]] as const) {
            ctx.globalAlpha = a;
            ctx.lineWidth = w;
            ctx.beginPath();
            for (let x = x0; x <= x1; x += 4) {
              if (x === x0) ctx.moveTo(x, trackY(x) + 0.6 * k);
              else ctx.lineTo(x, trackY(x) + 0.6 * k);
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          // Sleepers of starlight, twinkling.
          const gap = 5 * k;
          const first = Math.ceil(x0 / gap) * gap;
          for (let x = first; x <= x1; x += gap) {
            const f = (x - behind) / (ahead - behind);
            const a = f < 0.55 ? f / 0.55 : f > 0.9 ? Math.max(0, (1 - f) / 0.1) : 1;
            const tw = 0.6 + 0.4 * Math.sin(t * 6 + x * 0.7);
            ctx.fillStyle = css(rgb(0xfff4c8), 0.8 * a * tw);
            ctx.fillRect(x - 0.6 * k, trackY(x) + 0.6 * k - 1.1 * k, 1.2 * k, 2.2 * k);
          }
          const tip = trackY(ahead - dir * 6 * k);
          drawSparkle(ctx, ahead - dir * 6 * k, tip, 3 * k * (0.8 + 0.2 * Math.sin(t * 8)), 0.14, 0.9);
        }
        // Star-shaped puffs of steam.
        for (const p of puffs) {
          const q = p.age / p.life;
          const r = (1.4 + q * 3.2) * k;
          const a = (1 - q) * Math.min(1, p.age * 5);
          glow(ctx, p.x, p.y, r * 2.2, rgb(0xfff0c8), 0.25 * a);
          starPath(ctx, p.x, p.y, r, p.rot);
          ctx.fillStyle = css(rgb(0xfffaf0), 0.8 * a);
          ctx.fill();
        }
        ctx.restore();
        // The train itself, each car tilted along the track.
        for (let i = cars.length - 1; i >= 0; i--) {
          const cxp = head - dir * cars[i].off;
          if (cxp < -30 * k || cxp > s.W + 30 * k) continue;
          const { y, a } = pose(cxp);
          if (i < cars.length - 1) {
            const nx = head - dir * cars[i + 1].off;
            ctx.strokeStyle = css(rgb(0x3a3a4a));
            ctx.lineWidth = 0.6 * k;
            ctx.beginPath();
            ctx.moveTo(cxp - dir * (i === 0 ? 9.5 : 8) * k, y - 2.6 * k);
            ctx.lineTo(nx + dir * 8 * k, trackY(nx) - 2.6 * k);
            ctx.stroke();
          }
          ctx.save();
          ctx.translate(cxp, y);
          ctx.rotate(a);
          ctx.scale(k * dir, k);
          if (i === 0) drawEngine(ctx, t, roll, paints[0]);
          else drawCoach(ctx, t, roll, paints[i], i);
          ctx.restore();
          if (i > 0) glow(ctx, cxp, y - 7 * k, 12 * k, rgb(0xffd890), 0.12);
        }
      },
      tap(tx, ty) {
        const hit = cars.some((car) => {
          const cxp = head - dir * car.off;
          const { y } = pose(cxp);
          return Math.abs(tx - cxp) < 14 * k && Math.abs(ty - (y - 7 * k)) < 12 * k;
        });
        if (!hit) return false;
        st.sfx("star-train-chime", tx);
        st.burst(tx, ty - 6 * k, 12, { kind: "sparkle", speed: 18 * u, life: 1, hue: 0.14, layer: "sky" });
        return true;
      },
    };
  },
};

export const SURPRISES_C: readonly Surprise[] = [leapfish, teaparty, foxwedding, windspirit, portal, startrain];
