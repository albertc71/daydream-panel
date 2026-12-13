// All 30 place discovery props and their local tap/keyboard reactions.
// Each prop anchors to its place's landmark using a separate deterministic seed so
// existing landmarks never move, stays clear of existing spots, and animates purely
// in the shared draw loop without extra canvases, timers or actors.

import { type RGB, TAU, css, darken, lighten, mix, rgb } from "./color";
import type { Discovery, LayerName, Scene } from "./world";

export type DiscoveryAnchor = {
  x: number;
  y: number;
  layer?: LayerName;
  altX?: number;
  altY?: number;
  scale?: number;
};

type Meta = {
  label: string;
  action: string;
  beforeLine: string;
  afterLine: string;
  w: number;
  h: number;
  sound: "chime" | "bell" | "rock" | "boat" | "flowers";
};

const META: Record<string, Meta> = {
  lake: { label: "the tracks", action: "Follow the tracks", beforeLine: "Two sets of tracks stop at the dock.", afterLine: "Two rabbits peek over the edge, one barely tall enough.", w: 22, h: 16, sound: "rock" },
  square: { label: "the croissant", action: "Tap the croissant", beforeLine: "The bakery window still glows.", afterLine: "The croissant smiles through the glass.", w: 18, h: 15, sound: "chime" },
  sakura: { label: "the basket", action: "Open the basket", beforeLine: "A blossom picnic has two empty cups.", afterLine: "Two rabbits claim their seats in the basket.", w: 26, h: 16, sound: "rock" },
  seaside: { label: "the deckchair", action: "Tap the deckchair", beforeLine: "A gull left its striped chair empty.", afterLine: "A crab borrows the seat and the sunhat.", w: 18, h: 18, sound: "chime" },
  rooftops: { label: "the little sock", action: "Tap the little sock", beforeLine: "Two big socks and one tiny sock hang above the city.", afterLine: "A ladybird pokes out of the smallest sock.", w: 24, h: 16, sound: "chime" },
  shrine: { label: "the wishes", action: "Nudge the wishes", beforeLine: "Two wooden wishes hang at different heights.", afterLine: "Two tiny hearts rise between them.", w: 22, h: 18, sound: "chime" },
  meadow: { label: "the crown", action: "Tap the crown", beforeLine: "A daisy crown rests on the fence.", afterLine: "A ladybird tries on a single daisy.", w: 20, h: 14, sound: "flowers" },
  snow: { label: "the mittens", action: "Tap the mittens", beforeLine: "The snowman has two spare mittens.", afterLine: "Each mitten warms a little rabbit.", w: 20, h: 16, sound: "rock" },
  isles: { label: "the ladder", action: "Tap the ladder", beforeLine: "The ladder stops one rung short.", afterLine: "A cloud volunteers to be the bottom step.", w: 16, h: 24, sound: "chime" },
  autumn: { label: "the leaf boat", action: "Rock the leaf boat", beforeLine: "An acorn has a whole leaf boat to itself.", afterLine: "Two stowaways pop up beside the captain.", w: 24, h: 16, sound: "boat" },
  bamboo: { label: "the beetle ladder", action: "Tap the beetle ladder", beforeLine: "A beetle waits on the first rung.", afterLine: "Another beetle brings a flower from the top.", w: 14, h: 22, sound: "rock" },
  lavender: { label: "the postbox", action: "Tap the postbox", beforeLine: "This postbox is barely bigger than a bee.", afterLine: "A bee delivers a daisy instead of a letter.", w: 18, h: 18, sound: "chime" },
  desert: { label: "the sunhat", action: "Tip the sunhat", beforeLine: "The cactus is shading its eyes.", afterLine: "A flower opens on each arm.", w: 18, h: 22, sound: "flowers" },
  jungle: { label: "the hammock", action: "Rock the hammock", beforeLine: "A frog rests on a leaf under the falls.", afterLine: "The frog blows two sleepy bubbles.", w: 24, h: 16, sound: "boat" },
  ginkgo: { label: "the bookmark", action: "Tap the bookmark", beforeLine: "A golden fan leaf marks the page.", afterLine: "The leaf smiles back at the reader.", w: 20, h: 15, sound: "chime" },
  observatory: { label: "the teacup", action: "Aim the teacup", beforeLine: "A telescope has a teacup for a lens.", afterLine: "Two smiling stars appear at the rim.", w: 20, h: 18, sound: "chime" },
  station: { label: "the suitcase", action: "Tap the suitcase", beforeLine: "The bench holds an acorn’s suitcase.", afterLine: "Its owner appears with a tiny wooden ticket.", w: 20, h: 16, sound: "rock" },
  onsen: { label: "the duck", action: "Tap the duck", beforeLine: "A rubber duck wears a folded towel.", afterLine: "A second duck arrives in a smaller towel.", w: 20, h: 14, sound: "boat" },
  beach: { label: "the shell", action: "Tap the shell", beforeLine: "A shell doubles as a mailbox.", afterLine: "A red crab delivers a wooden love note.", w: 20, h: 18, sound: "chime" },
  canyon: { label: "the pebble", action: "Tap the pebble", beforeLine: "A little balancing rock wears a bandanna.", afterLine: "A hat lands on the top stone.", w: 18, h: 18, sound: "rock" },
  canal: { label: "the flowerpot", action: "Tap the flowerpot", beforeLine: "A flowerpot rides a toy barge.", afterLine: "Two daisies open above the cargo.", w: 22, h: 16, sound: "boat" },
  market: { label: "the dumpling", action: "Tap the dumpling", beforeLine: "A dumpling lantern hangs between the stalls.", afterLine: "The dumpling opens its eyes and smiles.", w: 18, h: 18, sound: "chime" },
  garden: { label: "the tiny cup", action: "Tap the tiny cup", beforeLine: "Two cups sit together on the tea tray.", afterLine: "Their steam curls into a heart.", w: 22, h: 15, sound: "chime" },
  mushroom: { label: "the boots", action: "Tap the boots", beforeLine: "Two boots wait outside a mushroom door.", afterLine: "Two rabbits pop out, one per boot.", w: 18, h: 16, sound: "rock" },
  laundry: { label: "the dryer", action: "Tap the dryer", beforeLine: "Something’s still turning in the dryer.", afterLine: "A freshly washed sock lands on a peg nearby.", w: 26, h: 24, sound: "chime" },
  post: { label: "the postbox", action: "Tap the postbox", beforeLine: "The flag is up. Who sent a letter?", afterLine: "A heart-stamped letter hops into the sorting tray.", w: 20, h: 22, sound: "chime" },
  glass: { label: "the seedling", action: "Tap the seedling", beforeLine: "One sleepy bud is still folded shut.", afterLine: "A little sun flower opens its eyes.", w: 18, h: 20, sound: "flowers" },
  books: { label: "the open book", action: "Tap the open book", beforeLine: "A page is rustling outside.", afterLine: "A curious bookmark peeks over the top of the page.", w: 22, h: 18, sound: "chime" },
  pear: { label: "the basket", action: "Tap the basket", beforeLine: "Is that a pear or a very small bird?", afterLine: "The pear in the middle has a face.", w: 24, h: 18, sound: "rock" },
  ferry: { label: "the pier bell", action: "Tap the pier bell", beforeLine: "One boat is still out on the lake.", afterLine: "The bell sends a ring of starlight across the pier.", w: 20, h: 22, sound: "bell" },
};

function overlapsSpot(s: Scene, x: number, y: number, w: number, h: number): boolean {
  // Include a sideways margin so parallax pan extremes never slide a front/mid/far spot behind the prop.
  const panPad = 12 * s.u;
  for (const sp of s.spots) {
    if (Math.abs(x - sp.x) < (w + sp.w) * 0.5 + panPad && Math.abs(y - sp.y) < (h + sp.h) * 0.5 + 4 * s.u) return true;
  }
  return false;
}

function clampPos(s: Scene, x: number, y: number, w: number, h: number): [number, number] {
  const padX = Math.min(s.W * 0.25, Math.max(12 * s.u, w * 0.6));
  const padY = Math.max(8 * s.u, h * 0.55);
  return [
    Math.max(padX, Math.min(s.W - padX, x)),
    Math.max(padY, Math.min(s.H - padY, y)),
  ];
}

/** Place a discovery prop clear of older targets, using an alternate position in tight views. */
export function attachDiscovery(s: Scene, id: string, anchor: DiscoveryAnchor) {
  const m = META[id];
  if (!m) return;
  const k = anchor.scale ?? 1;
  const w = m.w * s.u * k;
  const h = m.h * s.u * k;
  const layer: LayerName = anchor.layer ?? "near";
  let [x, y] = clampPos(s, anchor.x, anchor.y, w, h);
  if (overlapsSpot(s, x, y, w, h)) {
    const candidates: [number, number][] = [];
    if (anchor.altX !== undefined) candidates.push(clampPos(s, anchor.altX, anchor.altY ?? y, w, h));
    const ys = [
      y,
      s.groundTop + 4 * s.u,
      s.bandTop + 2 * s.u,
      s.bandBottom - 3 * s.u,
      s.H - Math.max(8 * s.u, h * 0.55),
      s.groundTop - 12 * s.u,
    ];
    const xs = [0.16, 0.28, 0.4, 0.5, 0.6, 0.72, 0.84];
    for (const cy of ys) {
      for (const fx of xs) candidates.push(clampPos(s, s.W * fx, cy, w, h));
    }
    let best: [number, number] | null = null;
    let bestDist = Infinity;
    for (const [cx, cy] of candidates) {
      if (overlapsSpot(s, cx, cy, w, h)) continue;
      const dist = Math.hypot(cx - anchor.x, cy - anchor.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = [cx, cy];
      }
    }
    if (best) [x, y] = best;
  }
  s.discovery = {
    id,
    label: m.label,
    action: m.action,
    beforeLine: m.beforeLine,
    afterLine: m.afterLine,
    sound: m.sound,
    x,
    y,
    w,
    h,
    layer,
    draw: (ctx, scene, progress, hover, t) => drawDiscovery(ctx, scene, id, x, y, k, progress, hover, t),
  };
}

// --- shared mini-illustration helpers -------------------------------------------------------

const ink = (s: Scene, hex: number, k = 0.6) => css(s.tint(rgb(hex), k));

function face(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, happy: number) {
  ctx.fillStyle = "#2b1e32";
  ctx.beginPath();
  ctx.arc(x - r * 0.42, y - r * 0.1, Math.max(0.5, r * 0.16), 0, TAU);
  ctx.arc(x + r * 0.42, y - r * 0.1, Math.max(0.5, r * 0.16), 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(255,138,118,0.72)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.65, y + r * 0.18, r * 0.22, r * 0.12, 0, 0, TAU);
  ctx.ellipse(x + r * 0.65, y + r * 0.18, r * 0.22, r * 0.12, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#4d2734";
  ctx.lineWidth = Math.max(0.5, r * 0.14);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, y + r * 0.12, r * (0.24 + 0.1 * happy), 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.fillStyle = "#f05c64";
  ctx.beginPath();
  ctx.moveTo(0, r * 0.85);
  ctx.bezierCurveTo(-r * 1.3, 0, -r * 0.9, -r * 1.1, 0, -r * 0.35);
  ctx.bezierCurveTo(r * 0.9, -r * 1.1, r * 1.3, 0, 0, r * 0.85);
  ctx.fill();
  ctx.restore();
}

function rabbit(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, r: number) {
  ctx.fillStyle = ink(s, 0xfff8f2, 0.45);
  ctx.strokeStyle = ink(s, 0x5d4350, 0.65);
  ctx.lineWidth = Math.max(0.55, r * 0.18);
  for (const dx of [-0.38, 0.38]) {
    ctx.beginPath();
    ctx.ellipse(x + dx * r, y - r * 1.15, r * 0.28, r * 0.72, dx * 0.2, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink(s, 0xffb8c4, 0.4);
    ctx.beginPath();
    ctx.ellipse(x + dx * r, y - r * 1.12, r * 0.13, r * 0.44, dx * 0.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = ink(s, 0xfff8f2, 0.45);
  }
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.95, r * 0.78, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  face(ctx, x, y + r * 0.05, r * 0.75, 1);
}

function daisy(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, r: number) {
  ctx.fillStyle = ink(s, 0xfffaf0, 0.4);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.65, y + Math.sin(a) * r * 0.65, r * 0.42, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = ink(s, 0xffcc4d, 0.35);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.42, 0, TAU);
  ctx.fill();
}

function ladybird(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, r: number) {
  ctx.fillStyle = ink(s, 0xe84a42, 0.45);
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#2b1e32";
  ctx.beginPath();
  ctx.arc(x, y - r * 0.55, r * 0.38, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - r * 0.4, y - r * 0.25, r * 0.16, 0, TAU);
  ctx.arc(x + r * 0.4, y - r * 0.25, r * 0.16, 0, TAU);
  ctx.fill();
}

function crab(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, r: number, hat: boolean) {
  ctx.fillStyle = ink(s, 0xe85a3f, 0.45);
  ctx.strokeStyle = ink(s, 0x6b2824, 0.65);
  ctx.lineWidth = Math.max(0.5, r * 0.15);
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.05, r * 0.72, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + dir * r * 1.18, y - r * 0.42, r * 0.35, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  face(ctx, x, y + r * 0.05, r * 0.7, 1);
  if (hat) {
    ctx.fillStyle = ink(s, 0xf2c868, 0.45);
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.78, r * 0.95, r * 0.24, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - r * 0.85, r * 0.52, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = ink(s, 0xd84b3e, 0.5);
    ctx.fillRect(x - r * 0.52, y - r * 0.92, r * 1.04, r * 0.18);
  }
}

function acorn(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, r: number) {
  ctx.fillStyle = ink(s, 0xd49656, 0.5);
  ctx.strokeStyle = ink(s, 0x5c3624, 0.65);
  ctx.lineWidth = Math.max(0.5, r * 0.16);
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.15, r * 0.78, r * 0.88, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ink(s, 0x7d4c32, 0.55);
  ctx.beginPath();
  ctx.arc(x, y - r * 0.3, r * 0.86, Math.PI, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  face(ctx, x, y + r * 0.25, r * 0.58, 1);
}

function sock(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, sz: number, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = ink(s, 0xf26b5e, 0.45);
  ctx.strokeStyle = ink(s, 0x6c3238, 0.65);
  ctx.lineWidth = Math.max(0.5, sz * 0.12);
  ctx.beginPath();
  ctx.roundRect(-sz * 0.4, -sz * 0.8, sz * 0.8, sz * 1.15, sz * 0.2);
  ctx.roundRect(-sz * 0.4, sz * 0.1, sz * 1.25, sz * 0.62, sz * 0.28);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ink(s, 0xffe8b0, 0.4);
  ctx.fillRect(-sz * 0.36, -sz * 0.6, sz * 0.72, sz * 0.2);
  ctx.fillRect(-sz * 0.36, -sz * 0.28, sz * 0.72, sz * 0.2);
  ctx.restore();
}

function letter(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, sz: number, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = ink(s, 0xfff2cc, 0.4);
  ctx.strokeStyle = ink(s, 0x6f3d3e, 0.65);
  ctx.lineWidth = Math.max(0.5, sz * 0.1);
  ctx.fillRect(-sz, -sz * 0.62, sz * 2, sz * 1.24);
  ctx.strokeRect(-sz, -sz * 0.62, sz * 2, sz * 1.24);
  ctx.beginPath();
  ctx.moveTo(-sz, -sz * 0.62);
  ctx.lineTo(0, sz * 0.12);
  ctx.lineTo(sz, -sz * 0.62);
  ctx.stroke();
  heart(ctx, 0, sz * 0.12, sz * 0.32, 1);
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: RGB = [255, 232, 128]) {
  ctx.fillStyle = css(color);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHoverRim(ctx: CanvasRenderingContext2D, s: Scene, x: number, y: number, w: number, h: number, hover: number) {
  if (hover <= 0.02) return;
  ctx.save();
  const glow = s.light.dark ? rgb(0xffe6a8) : rgb(0xffffff);
  ctx.strokeStyle = css(glow, 0.55 * hover);
  ctx.lineWidth = Math.max(1, 1.3 * s.u);
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.58, h * 0.58, 0, 0, TAU);
  ctx.stroke();
  const rg = ctx.createRadialGradient(x, y, Math.min(w, h) * 0.15, x, y, Math.max(w, h) * 0.72);
  rg.addColorStop(0, css(glow, 0.14 * hover));
  rg.addColorStop(1, css(glow, 0));
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.72, h * 0.72, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawDiscovery(ctx: CanvasRenderingContext2D, s: Scene, id: string, x: number, y: number, k: number, p: number, hover: number, t: number) {
  const u = s.u * k;
  const m = META[id];
  if (!m) return;
  drawHoverRim(ctx, s, x, y, m.w * u, m.h * u, hover);
  ctx.save();
  ctx.translate(x, y);
  const pop = p > 0 ? p * (1 + Math.sin(p * Math.PI) * 0.12) : 0;

  switch (id) {
    case "lake": {
      // Paw tracks approaching dock edge; two rabbits peek up.
      ctx.fillStyle = ink(s, 0x5c7ca8, 0.55);
      for (let i = 0; i < 4; i++) {
        const tx = -9 * u + i * 3.2 * u;
        const ty = 4 * u - (i % 2) * 1.4 * u;
        ctx.beginPath();
        ctx.arc(tx, ty, 0.85 * u, 0, TAU);
        ctx.fill();
      }
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        rabbit(ctx, s, -1.5 * u, 2 * u - 5.2 * u * pop, 3.2 * u);
        rabbit(ctx, s, 4.5 * u, 3.4 * u - 3.6 * u * pop, 2.3 * u);
        ctx.restore();
      }
      // Dock rail bar in front so rabbits peek over it.
      ctx.fillStyle = ink(s, 0x7a4e36, 0.85);
      ctx.fillRect(-8 * u, 0.5 * u, 16 * u, 2.2 * u);
      ctx.fillRect(-6.5 * u, 2.5 * u, 1.8 * u, 3.5 * u);
      ctx.fillRect(4.7 * u, 2.5 * u, 1.8 * u, 3.5 * u);
      break;
    }
    case "square": {
      // Glowing bakery window frame with smiling croissant.
      ctx.fillStyle = ink(s, 0xffe49a, s.light.windows ? 0.15 : 0.45);
      ctx.strokeStyle = ink(s, 0x6e4334, 0.8);
      ctx.lineWidth = 1.1 * u;
      ctx.beginPath();
      ctx.roundRect(-7.5 * u, -5.5 * u, 15 * u, 11 * u, 1.8 * u);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink(s, 0xe8a048, 0.4);
      ctx.strokeStyle = ink(s, 0x7a4522, 0.65);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * u, 5.2 * u, 3.1 * u, 0, Math.PI * 0.9, TAU + 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        face(ctx, 0, 0.6 * u, 2.6 * u, p);
        heart(ctx, 0, -4.6 * u - 2.2 * u * p, 1.6 * u, p);
        ctx.restore();
      }
      break;
    }
    case "sakura": {
      // Picnic cloth, basket and two tiny cups; two rabbits pop up.
      ctx.fillStyle = ink(s, 0xe86b68, 0.65);
      ctx.beginPath();
      ctx.moveTo(-11 * u, 5 * u);
      ctx.lineTo(-8 * u, 0.5 * u);
      ctx.lineTo(8 * u, 0.5 * u);
      ctx.lineTo(11 * u, 5 * u);
      ctx.closePath();
      ctx.fill();
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        rabbit(ctx, s, -1.8 * u, -1 * u - 4.2 * u * pop, 2.5 * u);
        rabbit(ctx, s, 2.2 * u, -0.2 * u - 3.6 * u * pop, 2.1 * u);
        ctx.restore();
      }
      ctx.fillStyle = ink(s, 0xc28a52, 0.75);
      ctx.strokeStyle = ink(s, 0x6e4728, 0.8);
      ctx.lineWidth = 0.7 * u;
      ctx.fillRect(-4.5 * u, -2.5 * u, 9 * u, 5.2 * u);
      ctx.strokeRect(-4.5 * u, -2.5 * u, 9 * u, 5.2 * u);
      for (const cx of [-7.5 * u, 7.5 * u]) {
        ctx.fillStyle = ink(s, 0xfff4e0, 0.5);
        ctx.fillRect(cx - 1.4 * u, 0.8 * u, 2.8 * u, 2.2 * u);
      }
      break;
    }
    case "seaside": {
      // Striped deckchair; crab hops in wearing sunhat.
      ctx.strokeStyle = ink(s, 0x7c4e32, 0.8);
      ctx.lineWidth = 1.1 * u;
      ctx.beginPath();
      ctx.moveTo(-5.5 * u, 6.5 * u);
      ctx.lineTo(4.5 * u, -5.5 * u);
      ctx.moveTo(5 * u, 6.5 * u);
      ctx.lineTo(-3.5 * u, 0.5 * u);
      ctx.stroke();
      ctx.strokeStyle = ink(s, 0xd84c42, 0.65);
      ctx.lineWidth = 2.6 * u;
      ctx.beginPath();
      ctx.moveTo(-4.2 * u, 2.2 * u);
      ctx.lineTo(3.6 * u, -4.5 * u);
      ctx.stroke();
      ctx.strokeStyle = ink(s, 0xfff4e4, 0.55);
      ctx.lineWidth = 0.9 * u;
      ctx.stroke();
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        crab(ctx, s, -0.5 * u, 1.2 * u - 2.6 * u * pop, 3.1 * u, true);
        ctx.restore();
      }
      break;
    }
    case "rooftops": {
      // Clothesline with two big socks and one tiny sock; ladybird pokes out.
      ctx.strokeStyle = ink(s, 0x2f3348, 0.8);
      ctx.lineWidth = 0.8 * u;
      ctx.beginPath();
      ctx.moveTo(-12 * u, -4.5 * u);
      ctx.quadraticCurveTo(0, -1.5 * u, 12 * u, -4.5 * u);
      ctx.stroke();
      sock(ctx, s, -5.5 * u, 0.5 * u, 4.2 * u, 0.08);
      sock(ctx, s, 0.2 * u, 1.2 * u, 4.2 * u, -0.05);
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        ladybird(ctx, s, 6.2 * u, -1.5 * u - 2.2 * u * pop, 2.1 * u);
        heart(ctx, 9.2 * u, -4.2 * u - 1.8 * u * p, 1.3 * u, p);
        ctx.restore();
      }
      sock(ctx, s, 6.2 * u, 0.8 * u, 2.5 * u, 0.06);
      break;
    }
    case "shrine": {
      // Wooden ema rack with two hanging wish plaques; two hearts rise.
      ctx.strokeStyle = ink(s, 0x6a412c, 0.8);
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.moveTo(-10 * u, -6 * u);
      ctx.lineTo(10 * u, -6 * u);
      ctx.stroke();
      const sway = Math.sin(p * Math.PI * 2) * 0.14 * (1 - p * 0.5);
      for (const [ex, ey] of [[-4.2 * u, 0.5 * u], [4.2 * u, 3 * u]] as const) {
        ctx.save();
        ctx.translate(ex, -6 * u);
        ctx.rotate(sway);
        ctx.strokeStyle = ink(s, 0xd8452e, 0.7);
        ctx.lineWidth = 0.6 * u;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, ey + 3.5 * u);
        ctx.stroke();
        ctx.fillStyle = ink(s, 0xf2d8a8, 0.65);
        ctx.strokeStyle = ink(s, 0x7c5334, 0.8);
        ctx.beginPath();
        ctx.moveTo(-3.2 * u, ey + 3.5 * u);
        ctx.lineTo(0, ey + 1.4 * u);
        ctx.lineTo(3.2 * u, ey + 3.5 * u);
        ctx.lineTo(3.2 * u, ey + 7.5 * u);
        ctx.lineTo(-3.2 * u, ey + 7.5 * u);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        heart(ctx, 0, ey + 5.4 * u, 1.3 * u, 0.85);
        ctx.restore();
      }
      if (p > 0.01) {
        heart(ctx, 0.6 * u, -1 * u - 5 * u * p, 2.1 * u, Math.min(1, p * 2));
        heart(ctx, -1.8 * u, 1.5 * u - 4.2 * u * p, 1.4 * u, Math.min(1, p * 2));
      }
      break;
    }
    case "meadow": {
      // Daisy crown resting on the fence; ladybird tries on a daisy.
      for (let i = -3; i <= 3; i++) {
        daisy(ctx, s, i * 2.5 * u, 1.2 * u - Math.cos(i * 0.4) * 1.4 * u, 1.8 * u);
      }
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        ladybird(ctx, s, 0, -1.2 * u - 3 * u * pop, 2.4 * u);
        daisy(ctx, s, 0, -4.4 * u - 3 * u * pop, 1.5 * u);
        ctx.restore();
      }
      break;
    }
    case "snow": {
      // Two cozy red mittens; two tiny rabbits pop out.
      for (const dir of [-1, 1]) {
        const mx = dir * 5.2 * u;
        if (p > 0.01) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, p * 2);
          rabbit(ctx, s, mx, -0.5 * u - 4 * u * pop, 2.3 * u);
          ctx.restore();
        }
        ctx.fillStyle = ink(s, 0xd84a42, 0.55);
        ctx.strokeStyle = ink(s, 0x6e2422, 0.7);
        ctx.lineWidth = 0.7 * u;
        ctx.beginPath();
        ctx.ellipse(mx, 2.2 * u, 3.1 * u, 3.6 * u, dir * 0.15, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ink(s, 0xfff8f2, 0.45);
        ctx.fillRect(mx - 2.6 * u, -0.4 * u, 5.2 * u, 1.4 * u);
      }
      break;
    }
    case "isles": {
      // Rope ladder stopping one rung short; smiling cloud floats under.
      ctx.strokeStyle = ink(s, 0x8a5838, 0.75);
      ctx.lineWidth = 1.1 * u;
      ctx.beginPath();
      ctx.moveTo(-3.4 * u, -9 * u);
      ctx.lineTo(-4.4 * u, 4 * u);
      ctx.moveTo(3.4 * u, -9 * u);
      ctx.lineTo(2.4 * u, 4 * u);
      for (let i = 0; i < 4; i++) {
        const ry = -6.5 * u + i * 3.1 * u;
        ctx.moveTo(-3.6 * u - i * 0.2 * u, ry);
        ctx.lineTo(3.2 * u - i * 0.2 * u, ry);
      }
      ctx.stroke();
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        const cy = 9.5 * u - 2.8 * u * pop;
        ctx.fillStyle = ink(s, 0xfff8f2, 0.35);
        ctx.beginPath();
        ctx.arc(-3.5 * u, cy, 2.8 * u, 0, TAU);
        ctx.arc(0, cy - 1.2 * u, 3.5 * u, 0, TAU);
        ctx.arc(3.5 * u, cy, 2.8 * u, 0, TAU);
        ctx.fill();
        face(ctx, 0, cy - 0.5 * u, 2.2 * u, 1);
        ctx.restore();
      }
      break;
    }
    case "autumn": {
      // Leaf boat with sail and acorn captain; rocks and 2 stowaways pop up.
      ctx.save();
      ctx.rotate(Math.sin(p * Math.PI * 2) * 0.1);
      // Sail
      ctx.fillStyle = ink(s, 0xfff0b2, 0.5);
      ctx.beginPath();
      ctx.moveTo(1 * u, -8 * u);
      ctx.lineTo(7.5 * u, -0.5 * u);
      ctx.lineTo(1 * u, -0.5 * u);
      ctx.closePath();
      ctx.fill();
      acorn(ctx, s, -2 * u, -1.6 * u, 2.6 * u);
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        acorn(ctx, s, -6.8 * u, 0.5 * u - 2.2 * u * pop, 1.8 * u);
        acorn(ctx, s, 4.2 * u, 0.8 * u - 2.2 * u * pop, 1.7 * u);
        ctx.restore();
      }
      ctx.fillStyle = ink(s, 0xb85c32, 0.7);
      ctx.strokeStyle = ink(s, 0x5c2c1a, 0.8);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.moveTo(-10.5 * u, 0.5 * u);
      ctx.quadraticCurveTo(0, 6.2 * u, 10.5 * u, 0.5 * u);
      ctx.quadraticCurveTo(0, 2.6 * u, -10.5 * u, 0.5 * u);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case "bamboo": {
      // Mini bamboo ladder with a beetle at the bottom; second beetle brings flower from top.
      ctx.strokeStyle = ink(s, 0x7c5432, 0.8);
      ctx.lineWidth = 1.1 * u;
      ctx.beginPath();
      ctx.moveTo(-3.2 * u, -8.5 * u);
      ctx.lineTo(-3.2 * u, 8.5 * u);
      ctx.moveTo(3.2 * u, -8.5 * u);
      ctx.lineTo(3.2 * u, 8.5 * u);
      for (let i = 0; i < 5; i++) {
        const ry = -6.5 * u + i * 3.4 * u;
        ctx.moveTo(-3.2 * u, ry);
        ctx.lineTo(3.2 * u, ry);
      }
      ctx.stroke();
      ladybird(ctx, s, 0, 6.2 * u, 2.2 * u);
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        const by = -7.5 * u + 4.5 * u * p;
        ladybird(ctx, s, 0, by, 2.2 * u);
        daisy(ctx, s, 0, by - 3.2 * u, 1.7 * u);
        ctx.restore();
      }
      break;
    }
    case "lavender": {
      // Tiny red postbox; bee delivers a daisy.
      ctx.fillStyle = ink(s, 0x6b4632, 0.8);
      ctx.fillRect(-1.1 * u, 2 * u, 2.2 * u, 6.5 * u);
      ctx.fillStyle = ink(s, 0xd85852, 0.6);
      ctx.strokeStyle = ink(s, 0x6b2828, 0.75);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.roundRect(-5.6 * u, -3.5 * u, 11.2 * u, 6.4 * u, 2.4 * u);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink(s, 0x3b242a, 0.7);
      ctx.fillRect(-3.4 * u, -1.2 * u, 5.2 * u, 1.1 * u);
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        const bx = 7.5 * u - 4.2 * u * p;
        const by = -6.2 * u + Math.sin(p * Math.PI * 3) * 1.1 * u;
        ctx.fillStyle = ink(s, 0xffd242, 0.35);
        ctx.beginPath();
        ctx.ellipse(bx, by, 2.4 * u, 1.7 * u, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#2b1e32";
        ctx.fillRect(bx - 0.6 * u, by - 1.5 * u, 0.8 * u, 3 * u);
        daisy(ctx, s, bx - 3 * u, by + 1 * u, 1.7 * u);
        ctx.restore();
      }
      break;
    }
    case "desert": {
      // Saguaro cactus with straw sunhat; flowers open on each arm.
      ctx.fillStyle = ink(s, 0x4e9664, 0.7);
      ctx.strokeStyle = ink(s, 0x265238, 0.8);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.roundRect(-2.8 * u, -5 * u, 5.6 * u, 13.5 * u, 2.6 * u);
      ctx.roundRect(-7.2 * u, -1.5 * u, 3.2 * u, 6.5 * u, 1.4 * u);
      ctx.roundRect(4 * u, -2.5 * u, 3.2 * u, 6.5 * u, 1.4 * u);
      ctx.fill();
      ctx.stroke();
      face(ctx, 0, -0.5 * u, 2.2 * u, p);
      ctx.save();
      ctx.translate(0, -5.5 * u);
      ctx.rotate(-0.18 * p);
      ctx.fillStyle = ink(s, 0xf2c868, 0.55);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5 * u, 1.5 * u, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -0.5 * u, 3.1 * u, Math.PI, TAU);
      ctx.fill();
      ctx.restore();
      if (p > 0.01) {
        daisy(ctx, s, -5.6 * u, -2.5 * u, 2.1 * u * pop);
        daisy(ctx, s, 5.6 * u, -3.5 * u, 2.1 * u * pop);
      }
      break;
    }
    case "jungle": {
      // Leaf hammock with frog; rocks and blows two sleepy bubbles.
      ctx.save();
      ctx.rotate(Math.sin(p * Math.PI * 2) * 0.08);
      ctx.fillStyle = ink(s, 0x5ca85a, 0.7);
      ctx.beginPath();
      ctx.moveTo(-10 * u, -1 * u);
      ctx.quadraticCurveTo(0, 6.8 * u, 10 * u, -1 * u);
      ctx.quadraticCurveTo(0, 3.2 * u, -10 * u, -1 * u);
      ctx.fill();
      ctx.fillStyle = ink(s, 0x7cd068, 0.6);
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * u, 4.4 * u, 3.2 * u, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-2.6 * u, -2 * u, 1.6 * u, 0, TAU);
      ctx.arc(2.6 * u, -2 * u, 1.6 * u, 0, TAU);
      ctx.fill();
      face(ctx, 0, 0.5 * u, 2.6 * u, 1);
      ctx.restore();
      if (p > 0.01) {
        ctx.strokeStyle = css([232, 248, 255], 0.85 * Math.min(1, p * 2));
        ctx.fillStyle = css([210, 240, 255], 0.22 * Math.min(1, p * 2));
        ctx.lineWidth = 0.65 * u;
        for (const [bx, by, br] of [[2.8 * u, -4 * u - 3.5 * u * p, 1.9 * u], [5.4 * u, -6.2 * u - 4.8 * u * p, 1.2 * u]] as const) {
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    }
    case "ginkgo": {
      // Open book with golden ginkgo leaf bookmark; leaf smiles back.
      ctx.fillStyle = ink(s, 0xfff4d8, 0.55);
      ctx.strokeStyle = ink(s, 0x7a5234, 0.75);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.roundRect(-8.5 * u, -1.5 * u, 8.5 * u, 6.5 * u, 1 * u);
      ctx.roundRect(0, -1.5 * u, 8.5 * u, 6.5 * u, 1 * u);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(1.2 * u, -2.5 * u - 2 * u * pop);
      ctx.rotate(-0.15 + 0.2 * p);
      ctx.fillStyle = ink(s, 0xf6c83e, 0.4);
      ctx.beginPath();
      ctx.moveTo(0, 2 * u);
      ctx.arc(0, 2 * u, 4.4 * u, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.closePath();
      ctx.fill();
      if (p > 0.01) {
        face(ctx, 0, -0.5 * u, 2 * u, 1);
        heart(ctx, 4.5 * u, -2.4 * u, 1.3 * u, p);
      }
      ctx.restore();
      break;
    }
    case "observatory": {
      // Mini tripod telescope with teacup lens; two smiling stars appear.
      ctx.strokeStyle = ink(s, 0x9c7c52, 0.75);
      ctx.lineWidth = 1.1 * u;
      ctx.beginPath();
      ctx.moveTo(-4.5 * u, 7.5 * u);
      ctx.lineTo(0, 0.5 * u);
      ctx.lineTo(4.5 * u, 7.5 * u);
      ctx.stroke();
      ctx.save();
      ctx.rotate(-0.42);
      ctx.fillStyle = ink(s, 0x4c74a4, 0.65);
      ctx.fillRect(-6 * u, -2.2 * u, 9 * u, 3.6 * u);
      ctx.fillStyle = ink(s, 0xfff4e0, 0.45);
      ctx.beginPath();
      ctx.roundRect(2.4 * u, -3.2 * u, 4.2 * u, 5.4 * u, 1.4 * u);
      ctx.fill();
      ctx.restore();
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        star(ctx, 7.8 * u, -4.2 * u - 1.5 * u * p, 3.2 * u * pop);
        star(ctx, 11.4 * u, -1.6 * u - 1 * u * p, 2.1 * u * pop);
        ctx.restore();
      }
      break;
    }
    case "station": {
      // Acorn suitcase on the bench; acorn owner pops out with wooden ticket.
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        acorn(ctx, s, 5.8 * u, 1 * u - 2.6 * u * pop, 2.7 * u);
        ctx.fillStyle = ink(s, 0xf2d49a, 0.5);
        ctx.fillRect(8.4 * u, -2.4 * u - 2 * u * p, 3 * u, 2 * u);
        ctx.restore();
      }
      ctx.fillStyle = ink(s, 0xb87842, 0.7);
      ctx.strokeStyle = ink(s, 0x5c341c, 0.8);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.roundRect(-6.5 * u, -3.5 * u, 11 * u, 8 * u, 1.4 * u);
      ctx.fill();
      ctx.stroke();
      ctx.strokeRect(-2.5 * u, -5.4 * u, 3.2 * u, 2 * u);
      ctx.fillStyle = ink(s, 0x704224, 0.7);
      ctx.fillRect(-4.2 * u, -3.5 * u, 1.2 * u, 8 * u);
      ctx.fillRect(1.2 * u, -3.5 * u, 1.2 * u, 8 * u);
      break;
    }
    case "onsen": {
      // Rubber duck with folded towel; second smaller duck glides in.
      const duck = (dx: number, dy: number, r: number) => {
        ctx.fillStyle = ink(s, 0xffd242, 0.45);
        ctx.strokeStyle = ink(s, 0x8a5c1c, 0.65);
        ctx.lineWidth = 0.6 * u;
        ctx.beginPath();
        ctx.ellipse(dx, dy + r * 0.4, r * 1.15, r * 0.68, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(dx - r * 0.55, dy - r * 0.25, r * 0.68, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ink(s, 0xf27c2a, 0.45);
        ctx.beginPath();
        ctx.ellipse(dx - r * 1.25, dy - r * 0.2, r * 0.35, r * 0.18, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = ink(s, 0xfff8f0, 0.4);
        ctx.fillRect(dx - r * 0.9, dy - r * 1.05, r * 0.75, r * 0.32);
      };
      duck(-2.4 * u, 0.5 * u, 3.3 * u);
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        duck(8 * u - 3.6 * u * p, 1.6 * u, 2.2 * u);
        ctx.restore();
      }
      break;
    }
    case "beach": {
      // Pink scallop shell mailbox; red crab brings wooden love note.
      ctx.fillStyle = ink(s, 0x8a6444, 0.75);
      ctx.fillRect(-1 * u, 1.5 * u, 2 * u, 6.5 * u);
      ctx.fillStyle = ink(s, 0xf6a89a, 0.5);
      ctx.strokeStyle = ink(s, 0x9c4c48, 0.7);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.arc(0, 1.5 * u, 5.5 * u, Math.PI, TAU);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        letter(ctx, s, 0, -1.5 * u - 1.5 * u * pop, 2.4 * u, -0.06);
        crab(ctx, s, 7.2 * u - 1.5 * u * p, 5.4 * u, 2.1 * u, false);
        ctx.restore();
      }
      break;
    }
    case "canyon": {
      // Balancing stones with red bandanna; hat lands on top stone.
      ctx.fillStyle = ink(s, 0xb86842, 0.75);
      ctx.beginPath();
      ctx.ellipse(0, 4.5 * u, 6.5 * u, 2.8 * u, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = ink(s, 0xd48854, 0.65);
      ctx.beginPath();
      ctx.ellipse(0, 0.2 * u, 3.8 * u, 2.6 * u, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = ink(s, 0xd8463c, 0.6);
      ctx.fillRect(-3.6 * u, 1.5 * u, 7.2 * u, 1.4 * u);
      face(ctx, 0, 0.2 * u, 2.2 * u, p);
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        const hy = -9 * u + 6.2 * u * Math.min(1, p * 1.15);
        ctx.fillStyle = ink(s, 0xf2c868, 0.5);
        ctx.beginPath();
        ctx.ellipse(0, hy, 5.2 * u, 1.4 * u, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, hy - 0.5 * u, 2.8 * u, Math.PI, TAU);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case "canal": {
      // Toy barge with flowerpot; two daisies bloom above.
      ctx.fillStyle = ink(s, 0xc86442, 0.7);
      ctx.beginPath();
      ctx.moveTo(-9 * u, 2.2 * u);
      ctx.lineTo(-6.5 * u, 5.6 * u);
      ctx.lineTo(6.5 * u, 5.6 * u);
      ctx.lineTo(9 * u, 2.2 * u);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = ink(s, 0xd47848, 0.7);
      ctx.fillRect(-3.2 * u, -2.4 * u, 6.4 * u, 4.6 * u);
      ctx.fillStyle = ink(s, 0x4ea058, 0.7);
      ctx.fillRect(-0.7 * u, -5.2 * u, 1.4 * u, 3 * u);
      if (p > 0.01) {
        daisy(ctx, s, -2.6 * u, -6.2 * u - 1.2 * u * pop, 2.3 * u * pop);
        daisy(ctx, s, 2.6 * u, -5.4 * u - 1 * u * pop, 2 * u * pop);
      }
      break;
    }
    case "market": {
      // Dumpling lantern; opens eyes and smiles with a floating heart.
      ctx.strokeStyle = ink(s, 0x5c3424, 0.75);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.moveTo(0, -8 * u);
      ctx.lineTo(0, -4.5 * u);
      ctx.stroke();
      const rg = ctx.createRadialGradient(0, 0, 1 * u, 0, 0, 9.5 * u);
      rg.addColorStop(0, css([255, 224, 150], s.light.lamps ? 0.5 : 0.22));
      rg.addColorStop(1, css([255, 224, 150], 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5 * u, 0, TAU);
      ctx.fill();
      ctx.fillStyle = ink(s, 0xffebc2, 0.25);
      ctx.strokeStyle = ink(s, 0xb87c4a, 0.65);
      ctx.beginPath();
      ctx.moveTo(-6 * u, 1.2 * u);
      ctx.quadraticCurveTo(-5 * u, -4 * u, 0, -5.5 * u);
      ctx.quadraticCurveTo(5 * u, -4 * u, 6 * u, 1.2 * u);
      ctx.quadraticCurveTo(0, 4.8 * u, -6 * u, 1.2 * u);
      ctx.fill();
      ctx.stroke();
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        face(ctx, 0, 0.4 * u, 2.8 * u, 1);
        heart(ctx, 7.6 * u, -1.5 * u - 2.2 * u * p, 1.5 * u, p);
        ctx.restore();
      }
      break;
    }
    case "garden": {
      // Wooden tea tray with two cups; steam curls into a heart.
      ctx.fillStyle = ink(s, 0x7a4e32, 0.8);
      ctx.fillRect(-9.5 * u, 3.6 * u, 19 * u, 1.8 * u);
      ctx.fillStyle = ink(s, 0xfff2dc, 0.5);
      ctx.strokeStyle = ink(s, 0x6b4634, 0.7);
      ctx.lineWidth = 0.65 * u;
      ctx.beginPath();
      ctx.roundRect(-7 * u, -2 * u, 7.2 * u, 5.6 * u, 1.8 * u);
      ctx.roundRect(2.2 * u, 0.2 * u, 4.8 * u, 3.4 * u, 1.2 * u);
      ctx.fill();
      ctx.stroke();
      face(ctx, -3.4 * u, 0.8 * u, 2 * u, p);
      if (p > 0.01) {
        ctx.strokeStyle = css([255, 250, 240], 0.72 * Math.min(1, p * 2));
        ctx.lineWidth = 0.8 * u;
        ctx.beginPath();
        ctx.moveTo(-4.5 * u, -3 * u);
        ctx.quadraticCurveTo(-5.5 * u, -5.8 * u, -3.5 * u, -7.8 * u);
        ctx.moveTo(4.2 * u, -0.6 * u);
        ctx.quadraticCurveTo(5.2 * u, -3.2 * u, 3.6 * u, -5 * u);
        ctx.stroke();
        heart(ctx, 0.5 * u, -5.2 * u - 2.5 * u * p, 2 * u, p);
      }
      break;
    }
    case "mushroom": {
      // Pair of red rain boots; two rabbits pop out, one per boot.
      for (const bx of [-3.6 * u, 3.6 * u]) {
        if (p > 0.01) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, p * 2);
          rabbit(ctx, s, bx, -1 * u - 3.8 * u * pop, 2.2 * u);
          ctx.restore();
        }
        ctx.fillStyle = ink(s, 0xe05246, 0.55);
        ctx.strokeStyle = ink(s, 0x6b2422, 0.75);
        ctx.lineWidth = 0.65 * u;
        ctx.beginPath();
        ctx.roundRect(bx - 2.1 * u, -1.5 * u, 4.2 * u, 6.2 * u, 0.9 * u);
        ctx.roundRect(bx - 2.1 * u, 3 * u, 5.4 * u, 2.4 * u, 1.1 * u);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    // --- Six new places ---
    case "laundry": {
      // Round-window apricot dryer + peg; freshly washed sock arcs onto the peg.
      ctx.fillStyle = ink(s, 0xffb48a, 0.5);
      ctx.strokeStyle = ink(s, 0x7c4648, 0.75);
      ctx.lineWidth = 0.9 * u;
      ctx.beginPath();
      ctx.roundRect(-10.5 * u, -8.5 * u, 14.5 * u, 16 * u, 2.2 * u);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink(s, 0x62a4c8, 0.55);
      ctx.beginPath();
      ctx.arc(-3.2 * u, 0.5 * u, 4.6 * u, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // Wooden peg beside dryer.
      ctx.fillStyle = ink(s, 0xc89056, 0.7);
      ctx.fillRect(8.5 * u, -2 * u, 1.8 * u, 9.5 * u);
      if (p > 0.01) {
        const arc = Math.sin(p * Math.PI);
        const sx = -3.2 * u + 12.6 * u * p;
        const sy = 0.5 * u - 3.5 * u * p - 7 * u * arc;
        sock(ctx, s, sx, sy, 3.2 * u, p * TAU * 0.95);
      }
      break;
    }
    case "post": {
      // Coral seaside postbox + sorting tray; heart-sealed letter arcs into tray.
      ctx.fillStyle = ink(s, 0x6b4638, 0.8);
      ctx.fillRect(-6.2 * u, 1 * u, 2 * u, 8.5 * u);
      ctx.fillStyle = ink(s, 0xe05246, 0.55);
      ctx.strokeStyle = ink(s, 0x6e2624, 0.75);
      ctx.lineWidth = 0.8 * u;
      ctx.beginPath();
      ctx.roundRect(-10.5 * u, -6.5 * u, 10.6 * u, 8.2 * u, 2.4 * u);
      ctx.fill();
      ctx.stroke();
      // Flag dips on tap.
      ctx.save();
      ctx.translate(-1.2 * u, -4 * u);
      ctx.rotate(p * 1.1);
      ctx.fillStyle = ink(s, 0xffcc4d, 0.45);
      ctx.fillRect(-0.5 * u, -4.8 * u, 1 * u, 4.8 * u);
      ctx.fillRect(0, -4.8 * u, 3 * u, 2 * u);
      ctx.restore();
      // Sorting tray.
      ctx.fillStyle = ink(s, 0xc89660, 0.7);
      ctx.fillRect(3.5 * u, 5.2 * u, 7.5 * u, 2.4 * u);
      if (p > 0.01) {
        const arc = Math.sin(p * Math.PI);
        letter(ctx, s, -4.5 * u + 11.5 * u * p, -2.5 * u + 6.5 * u * p - 7.5 * u * arc, 2.8 * u, -0.25 * (1 - p));
      }
      break;
    }
    case "glass": {
      // Terracotta pot with sleepy bud; golden smiling sun flower opens.
      ctx.fillStyle = ink(s, 0xd4764a, 0.65);
      ctx.strokeStyle = ink(s, 0x6b3a28, 0.75);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.moveTo(-5 * u, 2 * u);
      ctx.lineTo(-3.8 * u, 8.2 * u);
      ctx.lineTo(3.8 * u, 8.2 * u);
      ctx.lineTo(5 * u, 2 * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = ink(s, 0x4ca662, 0.7);
      ctx.lineWidth = 1.4 * u;
      ctx.beginPath();
      ctx.moveTo(0, 2 * u);
      ctx.lineTo(0, -3.5 * u);
      ctx.stroke();
      if (p > 0.01) {
        const br = 4.6 * u * pop;
        const rg = ctx.createRadialGradient(0, -4.8 * u, 0.5 * u, 0, -4.8 * u, br * 1.9);
        rg.addColorStop(0, css([255, 236, 150], 0.55 * p));
        rg.addColorStop(1, css([255, 236, 150], 0));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, -4.8 * u, br * 1.9, 0, TAU);
        ctx.fill();
        ctx.fillStyle = ink(s, 0xffc668, 0.35);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * br * 0.72, -4.8 * u + Math.sin(a) * br * 0.72, br * 0.48, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = ink(s, 0xfff2a4, 0.25);
        ctx.beginPath();
        ctx.arc(0, -4.8 * u, br * 0.55, 0, TAU);
        ctx.fill();
        face(ctx, 0, -4.8 * u, br * 0.48, 1);
      } else {
        ctx.fillStyle = ink(s, 0x62b870, 0.65);
        ctx.beginPath();
        ctx.ellipse(0, -4.2 * u, 2.2 * u, 3.2 * u, 0, 0, TAU);
        ctx.fill();
      }
      break;
    }
    case "books": {
      // Winter book stack topped with open book; orange bookmark peeks up.
      ctx.fillStyle = ink(s, 0x8e3e46, 0.7);
      ctx.fillRect(-8.5 * u, 4 * u, 17 * u, 3 * u);
      ctx.fillStyle = ink(s, 0x3b7868, 0.7);
      ctx.fillRect(-7.2 * u, 1.2 * u, 14.4 * u, 2.8 * u);
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        const by = -2 * u - 5.2 * u * pop;
        ctx.fillStyle = ink(s, 0xf6964c, 0.4);
        ctx.strokeStyle = ink(s, 0x7a3d42, 0.7);
        ctx.lineWidth = 0.6 * u;
        ctx.beginPath();
        ctx.roundRect(0.6 * u, by, 3.6 * u, 6.2 * u, 0.9 * u);
        ctx.fill();
        ctx.stroke();
        face(ctx, 2.4 * u, by + 2.2 * u, 1.5 * u, 1);
        ctx.restore();
      }
      ctx.fillStyle = ink(s, 0xfff3cf, 0.45);
      ctx.strokeStyle = ink(s, 0x7c4a3c, 0.75);
      ctx.lineWidth = 0.7 * u;
      ctx.beginPath();
      ctx.roundRect(-8 * u, -3.5 * u, 8 * u, 5 * u, 1 * u);
      ctx.roundRect(0, -3.5 * u, 8 * u, 5 * u, 1 * u);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "pear": {
      // Woven orchard basket of pears; middle pear rises with a smiling face.
      const pearShape = (px: number, py: number, r: number, withFace: boolean) => {
        ctx.fillStyle = ink(s, 0xcad654, 0.45);
        ctx.strokeStyle = ink(s, 0x566434, 0.7);
        ctx.lineWidth = 0.65 * u;
        ctx.beginPath();
        ctx.arc(px, py + r * 0.35, r * 0.85, 0, TAU);
        ctx.arc(px, py - r * 0.45, r * 0.56, 0, TAU);
        ctx.fill();
        ctx.stroke();
        if (withFace) face(ctx, px, py + r * 0.25, r * 0.65, 1);
      };
      if (p > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        pearShape(0, -2.5 * u - 4.2 * u * pop, 3.4 * u, true);
        ctx.restore();
      }
      pearShape(-4.2 * u, -2 * u, 2.6 * u, false);
      pearShape(4.2 * u, -1.8 * u, 2.6 * u, false);
      ctx.fillStyle = ink(s, 0xa8683e, 0.75);
      ctx.strokeStyle = ink(s, 0x623828, 0.8);
      ctx.lineWidth = 0.75 * u;
      ctx.beginPath();
      ctx.moveTo(-8.5 * u, -0.5 * u);
      ctx.lineTo(-6.8 * u, 6.8 * u);
      ctx.lineTo(6.8 * u, 6.8 * u);
      ctx.lineTo(8.5 * u, -0.5 * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "ferry": {
      // Pier bell on timber post; ring of starlight glints expands on tap.
      ctx.fillStyle = ink(s, 0x3b3048, 0.8);
      ctx.fillRect(-5.5 * u, -8.5 * u, 2 * u, 18 * u);
      ctx.fillRect(-5.5 * u, -8.5 * u, 10.5 * u, 1.8 * u);
      ctx.save();
      ctx.translate(1.5 * u, -6.7 * u);
      ctx.rotate(Math.sin(p * Math.PI * 3) * 0.22 * (1 - p * 0.4));
      ctx.fillStyle = ink(s, 0xffd26a, 0.35);
      ctx.strokeStyle = ink(s, 0x8a5c28, 0.7);
      ctx.lineWidth = 0.65 * u;
      ctx.beginPath();
      ctx.moveTo(-3.2 * u, 5.2 * u);
      ctx.quadraticCurveTo(-2.6 * u, 0, 0, 0);
      ctx.quadraticCurveTo(2.6 * u, 0, 3.2 * u, 5.2 * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (p > 0.01) {
        const ringR = (3.5 + 8.5 * p) * u;
        const a = Math.min(1, p * 2) * (1 - Math.max(0, p - 0.75) * 1.4);
        ctx.strokeStyle = css([255, 242, 168], 0.85 * a);
        ctx.lineWidth = 0.9 * u;
        ctx.beginPath();
        ctx.ellipse(1.5 * u, -2.5 * u, ringR, ringR * 0.68, 0, 0, TAU);
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const ang = t * 1.2 + (i * TAU) / 3;
          star(ctx, 1.5 * u + Math.cos(ang) * ringR, -2.5 * u + Math.sin(ang) * ringR * 0.68, 1.8 * u, [255, 246, 178]);
        }
      }
      break;
    }
  }
  ctx.restore();
}
