// What a scene is: its place, hour and weather, the light those make, and
// the layered canvases it is painted into for depth.

import { type RGB, TAU, css, darken, mix, rgb } from "./color";
import { PLACES, placeOf } from "./atlas";
import { LAYER_OF, type Paint, type Puff, paintPuffs } from "./paint-kit";
import { type Rng, chance, int, pick, range, seeded } from "./rng";

// --- hours ----------------------------------------------------------------------

export type Hour =
  | "predawn"
  | "dawn"
  | "sunrise"
  | "morning"
  | "day"
  | "afternoon"
  | "golden"
  | "sunset"
  | "violet"
  | "dusk"
  | "bluehour"
  | "evening"
  | "moonrise"
  | "night"
  | "midnight";

/** In the order the sun and moon move them, so tapping the sky's light walks through the day. */
export const HOURS: readonly Hour[] = ["predawn", "dawn", "sunrise", "morning", "day", "afternoon", "golden", "sunset", "violet", "dusk", "bluehour", "evening", "moonrise", "night", "midnight"];

const HOUR_NAME: Record<Hour, string> = {
  predawn: "before dawn",
  dawn: "at dawn",
  sunrise: "at sunrise",
  morning: "in the morning",
  day: "at midday",
  afternoon: "in the afternoon",
  golden: "at golden hour",
  sunset: "at sunset",
  violet: "in the violet hour",
  dusk: "at dusk",
  bluehour: "in the blue hour",
  evening: "in the evening",
  moonrise: "at moonrise",
  night: "at night",
  midnight: "at midnight",
};

export type Light = {
  top: RGB;
  mid: RGB;
  horizon: RGB;
  glow: RGB;
  disc: RGB;
  cloudLit: RGB;
  cloudShade: RGB;
  ambient: RGB;
  /** How strongly the ambient color tints the land, 0 to 1. */
  amount: number;
  stars: number;
  /** Street lamps and lanterns are lit. */
  lamps: boolean;
  /** House windows glow. */
  windows: boolean;
  celestial: "sun" | "moon";
  /** How high the sun or moon sits: 0 on the horizon, 1 high overhead. */
  height: number;
  /** Its radius in scene units. */
  size: number;
  /** A band of glow along the horizon under a low sun or moon, 0 to 1. */
  band: number;
  flare: boolean;
  /** A dark sky: bats and owls are about, fireflies glow. */
  dark: boolean;
};

type LightSpec = Omit<Light, "top" | "mid" | "horizon" | "glow" | "disc" | "cloudLit" | "cloudShade" | "ambient"> & {
  colors: [number, number, number, number, number, number, number, number];
};

const SPEC: Record<Hour, LightSpec> = {
  predawn: { colors: [0x0a1030, 0x232f6a, 0x6a6aa8, 0x9aa8e0, 0xe8ecff, 0x5a6098, 0x1e2450, 0x1a2050], amount: 0.55, stars: 0.7, lamps: true, windows: true, celestial: "moon", height: 0.22, size: 5.5, band: 0, flare: false, dark: true },
  dawn: { colors: [0x5a78c8, 0xc9a6d8, 0xffdcb4, 0xffe2b4, 0xfff6e0, 0xffe6d6, 0xb08ab8, 0xb48cc0], amount: 0.26, stars: 0.15, lamps: false, windows: true, celestial: "sun", height: 0.2, size: 8, band: 0.8, flare: false, dark: false },
  sunrise: { colors: [0x4a6ac0, 0xf0a07a, 0xffd08a, 0xffc070, 0xfff2d0, 0xffd0a8, 0xa0709a, 0xd08a70], amount: 0.28, stars: 0, lamps: false, windows: true, celestial: "sun", height: 0.04, size: 11, band: 1, flare: false, dark: false },
  morning: { colors: [0x3a8ae0, 0x8cc8f4, 0xe6f6ff, 0xfff6d8, 0xfffff0, 0xffffff, 0xb0cce8, 0xfff4e0], amount: 0.08, stars: 0, lamps: false, windows: false, celestial: "sun", height: 0.55, size: 7, band: 0, flare: true, dark: false },
  day: { colors: [0x2f7fd6, 0x6fb4ee, 0xd2efff, 0xfff2c0, 0xfffcec, 0xffffff, 0xa6c2e6, 0xffffff], amount: 0, stars: 0, lamps: false, windows: false, celestial: "sun", height: 0.95, size: 6.5, band: 0, flare: true, dark: false },
  afternoon: { colors: [0x2a72c8, 0x7ab4e6, 0xe0eef8, 0xfff0c8, 0xfffae0, 0xfffaf0, 0xa8bcd8, 0xffe8c0], amount: 0.1, stars: 0, lamps: false, windows: false, celestial: "sun", height: 0.68, size: 6.5, band: 0, flare: true, dark: false },
  golden: { colors: [0x34479a, 0xe68a6e, 0xffcf7a, 0xffb35c, 0xfff0c0, 0xffc890, 0x8a5a8c, 0xa0607a], amount: 0.32, stars: 0, lamps: false, windows: false, celestial: "sun", height: 0.24, size: 10.5, band: 0.9, flare: false, dark: false },
  sunset: { colors: [0x2a2a6a, 0xd8607a, 0xff9a4a, 0xff7a3a, 0xffd8a0, 0xff9a7a, 0x6a3a6a, 0xa04a5a], amount: 0.42, stars: 0.1, lamps: true, windows: true, celestial: "sun", height: 0.03, size: 12, band: 1, flare: false, dark: false },
  violet: { colors: [0x2a2460, 0x8a5aa8, 0xf0a0c0, 0xffb0d0, 0xfff0f4, 0xf0b0d0, 0x5a3a7a, 0x6a4a8a], amount: 0.42, stars: 0.25, lamps: true, windows: true, celestial: "moon", height: 0.4, size: 4, band: 0.3, flare: false, dark: false },
  dusk: { colors: [0x161e4a, 0x5a3f86, 0xf0907a, 0xff9a7a, 0xfff0dc, 0xf0a0a8, 0x4a3a70, 0x3a2f66], amount: 0.5, stars: 0.5, lamps: true, windows: true, celestial: "moon", height: 0.85, size: 4.6, band: 0, flare: false, dark: true },
  bluehour: { colors: [0x0c1a4a, 0x1e3a80, 0x5a7ac0, 0xa0c0ff, 0xf4f6ff, 0x5a70b0, 0x1a2a5a, 0x1a2a6a], amount: 0.55, stars: 0.45, lamps: true, windows: true, celestial: "moon", height: 0.5, size: 5, band: 0, flare: false, dark: true },
  evening: { colors: [0x0a0e2e, 0x2a2058, 0x7a4a7a, 0xd0a0c0, 0xf8f0e0, 0x5a4a7a, 0x1a1638, 0x221a48], amount: 0.58, stars: 0.75, lamps: true, windows: true, celestial: "moon", height: 0.62, size: 5.5, band: 0, flare: false, dark: true },
  moonrise: { colors: [0x070c26, 0x1a2258, 0x4a3a6a, 0xffc890, 0xffe0a8, 0x4a4a7a, 0x14183a, 0x141a44], amount: 0.6, stars: 0.85, lamps: true, windows: true, celestial: "moon", height: 0.07, size: 13, band: 0.6, flare: false, dark: true },
  night: { colors: [0x040818, 0x0f1a44, 0x2a3a78, 0xc8d8ff, 0xf4f1dc, 0x48548a, 0x151b42, 0x0c1440], amount: 0.64, stars: 1, lamps: true, windows: true, celestial: "moon", height: 0.8, size: 7, band: 0, flare: false, dark: true },
  midnight: { colors: [0x02040e, 0x080e2c, 0x16204e, 0xb0c8ff, 0xfaf8ec, 0x30385e, 0x0a0e26, 0x060a2a], amount: 0.7, stars: 1.15, lamps: true, windows: true, celestial: "moon", height: 0.98, size: 6, band: 0, flare: false, dark: true },
};

export const LIGHT: Record<Hour, Light> = Object.fromEntries(
  HOURS.map((h) => {
    const { colors, ...rest } = SPEC[h];
    const [top, mid, horizon, glow, disc, cloudLit, cloudShade, ambient] = colors.map(rgb);
    return [h, { top, mid, horizon, glow, disc, cloudLit, cloudShade, ambient, ...rest }];
  }),
) as Record<Hour, Light>;

// --- weather --------------------------------------------------------------------

export type Weather = "clear" | "fair" | "cloudy" | "overcast" | "drizzle" | "rain" | "storm" | "snow" | "fog" | "mist" | "windy" | "aurora" | "haze";
export const WEATHERS: readonly Weather[] = ["fair", "clear", "cloudy", "windy", "overcast", "drizzle", "rain", "storm", "snow", "fog", "mist", "aurora", "haze"];

/** Where a place sits in the world, which decides the weather it gets. */
export type Climate = "temperate" | "cold" | "warm" | "dry" | "wet" | "sky";

export type Precip = "none" | "drizzle" | "rain" | "storm" | "snow";

export type WeatherDef = {
  /** The words after the place and hour, or "" for plain fair weather. */
  name: string;
  clouds: [number, number];
  /** Darkens and greys the clouds, 0 to 1. */
  gloom: number;
  /** A grey (or warm, for haze) veil over sky and land, 0 to 1. */
  veil: number;
  precip: Precip;
  fog: number;
  /** A steady wind, in scene units per second; signs are chosen per scene. */
  wind: number;
  weight: number;
  fits: (light: Light, climate: Climate, hour: Hour) => boolean;
};

const wetOk = (c: Climate) => c !== "dry";
const early = (h: Hour) => h === "predawn" || h === "dawn" || h === "sunrise" || h === "morning";

export const WEATHER: Record<Weather, WeatherDef> = {
  fair: { name: "", clouds: [2, 5], gloom: 0, veil: 0, precip: "none", fog: 0, wind: 3, weight: 30, fits: () => true },
  clear: { name: "under a clear sky", clouds: [0, 1], gloom: 0, veil: 0, precip: "none", fog: 0, wind: 2, weight: 12, fits: () => true },
  cloudy: { name: "under drifting clouds", clouds: [6, 9], gloom: 0.08, veil: 0.06, precip: "none", fog: 0, wind: 5, weight: 9, fits: (_l, c) => c !== "dry" },
  windy: { name: "on a windy day", clouds: [4, 7], gloom: 0, veil: 0, precip: "none", fog: 0, wind: 15, weight: 7, fits: () => true },
  overcast: { name: "under grey skies", clouds: [9, 12], gloom: 0.32, veil: 0.34, precip: "none", fog: 0, wind: 3, weight: 5, fits: (_l, c) => c !== "dry" },
  drizzle: { name: "in a drizzle", clouds: [8, 11], gloom: 0.28, veil: 0.26, precip: "drizzle", fog: 0.1, wind: 3, weight: 6, fits: (_l, c) => wetOk(c) && c !== "cold" },
  rain: { name: "in the rain", clouds: [10, 13], gloom: 0.45, veil: 0.4, precip: "rain", fog: 0.12, wind: 5, weight: 6, fits: (_l, c) => wetOk(c) && c !== "cold" },
  storm: { name: "in a thunderstorm", clouds: [11, 14], gloom: 0.62, veil: 0.55, precip: "storm", fog: 0.1, wind: 10, weight: 3, fits: (_l, c) => wetOk(c) && c !== "cold" && c !== "sky" },
  snow: { name: "in falling snow", clouds: [7, 10], gloom: 0.12, veil: 0.22, precip: "snow", fog: 0.1, wind: 2, weight: 8, fits: (_l, c) => c === "cold" },
  fog: { name: "in the fog", clouds: [2, 4], gloom: 0.1, veil: 0.2, precip: "none", fog: 0.75, wind: 1, weight: 4, fits: (_l, c) => c !== "dry" },
  mist: { name: "in the morning mist", clouds: [1, 3], gloom: 0, veil: 0.08, precip: "none", fog: 0.45, wind: 1, weight: 10, fits: (_l, c, h) => early(h) && c !== "dry" },
  aurora: { name: "under the aurora", clouds: [0, 2], gloom: 0, veil: 0, precip: "none", fog: 0, wind: 2, weight: 14, fits: (l) => l.stars >= 0.7 },
  haze: { name: "in the heat haze", clouds: [0, 2], gloom: 0, veil: 0.14, precip: "none", fog: 0, wind: 2, weight: 18, fits: (l, c) => !l.dark && !l.lamps && (c === "dry" || c === "warm") },
};

export function weathersFor(hour: Hour, climate: Climate): Weather[] {
  return WEATHERS.filter((w) => WEATHER[w].fits(LIGHT[hour], climate, hour));
}

// --- the scene --------------------------------------------------------------------

export type Kind = string;

export type Drift =
  | "petals"
  | "leaves"
  | "maple"
  | "snow"
  | "fireflies"
  | "motes"
  | "seeds"
  | "bamboo"
  | "lavender"
  | "sand"
  | "spores"
  | "ginkgo"
  | "embers"
  | "bubbles"
  | "none";

export type Cloud = { img: HTMLCanvasElement; x: number; y: number; w: number; h: number; speed: number; depth: number; paint: () => void };
export type Twinkle = { x: number; y: number; r: number; phase: number };
/** The depth layers a scene is painted on, back to front; parallax moves each a different amount. */
export type LayerName = "sky" | "far" | "mid" | "near" | "front";

export type Lamp = { x: number; y: number; phase: number; color: RGB; size: number; blink: boolean; on: boolean; layer?: LayerName };

/**
 * A place the captain can tap for something to happen: a tree shakes, a house
 * lets someone out, a bell rings, water splashes. Boxes are centered on x, y.
 */
export type SpotKind = "tree" | "house" | "water" | "bell" | "lamp" | "bench" | "rock" | "flowers" | "sign" | "chime" | "fountain" | "boat";
export type Spot = { kind: SpotKind; x: number; y: number; w: number; h: number; color?: RGB; layer?: LayerName };

/** Ambient creatures a place hosts, beyond the birds; the life module knows each one. */
export type LifeKind =
  | "butterflies"
  | "dragonflies"
  | "bees"
  | "bats"
  | "owl"
  | "cat"
  | "crows"
  | "fish"
  | "ducks"
  | "koi"
  | "frogs"
  | "crabs"
  | "gulls"
  | "sails"
  | "balloons"
  | "smoke"
  | "steam"
  | "plane"
  | "satellite"
  | "moths"
  | "snail"
  | "squirrel"
  | "deer"
  | "jellies"
  | "tumbleweed"
  | "ladybugs";

/** A piece of a place that moves on its own, drawn each frame on a depth layer. */
export type Anim = { layer: LayerName; draw: (ctx: CanvasRenderingContext2D, t: number, s: Scene) => void };

/** Optional resident walker target passed into a discovery reaction when that resident is present. */
export type DiscoveryTarget = { x: number; y: number; speciesId: string; name: string };

/** One interactive discovery prop attached to a place, triggered by tap or D. */
export type Discovery = {
  id: string;
  label: string;
  afterLine: string;
  sound: "chime" | "bell" | "rock" | "boat" | "flowers";
  resident?: { speciesId: string; afterLine: string };
  x: number;
  y: number;
  w: number;
  h: number;
  layer: LayerName;
  draw: (ctx: CanvasRenderingContext2D, s: Scene, progress: number, hover: number, t: number, target?: DiscoveryTarget | null) => void;
};

export type Scene = {
  kind: Kind;
  hour: Hour;
  weather: Weather;
  seed: number;
  aspect: number;
  name: string;
  place: string;
  climate: Climate;
  light: Light;
  wx: WeatherDef;
  /** The far haze color things sink into: the horizon, under the weather's veil. */
  haze: RGB;
  W: number;
  H: number;
  /** The height of the classic frame, 0.62 of the width: scale and the ground band are measured from it. */
  H0: number;
  u: number;
  /** The y of a fraction of the classic frame, measured so the ground stays at the bottom in every layout. */
  y: (f: number) => number;
  horizon: number;
  groundTop: number;
  bandTop: number;
  bandBottom: number;
  layers: Record<LayerName, HTMLCanvasElement>;
  /** First stored row in full-frame device pixels, the same painted or not. A painted sky keeps the full grid. */
  layerTop: Record<LayerName, number>;
  /** Top of a full-width opaque backdrop painted down to the bottom, before antialias allowance. */
  opaqueFloor: Partial<Record<"far" | "near", number>>;
  clouds: Cloud[];
  /** Small pictures the animations and weather stamp each frame, released with the scene. */
  sprites: HTMLCanvasElement[];
  celestial: { x: number; y: number; r: number; kind: "sun" | "moon" };
  twinkles: Twinkle[];
  /** Sparkles on water; on the far layer unless they say. */
  glints: { x: number; y: number; w: number; phase: number; layer?: LayerName }[];
  lamps: Lamp[];
  /** A lighthouse lamp whose beam turns, on the mid layer. */
  beacon: { x: number; y: number } | null;
  drift: Drift;
  birds: boolean;
  spots: Spot[];
  /** One place-specific interactive discovery prop, tapped directly or triggered with D. */
  discovery: Discovery | null;
  /** Open water the captain can splash and fish can jump from, as a box. */
  water: { left: number; right: number; top: number; bottom: number; layer?: LayerName } | null;
  /** Points on a ledge, wire or branch where a cat, owl or crow may sit. */
  perches: { x: number; y: number; layer: "mid" | "near" }[];
  chimneys: { x: number; y: number; layer?: LayerName }[];
  life: LifeKind[];
  anims: Anim[];
  /** Steady wind, in scene units a second; drift and clouds lean with it. */
  wind: number;
  /** The hour's light on a color: k 1 is the land's full tint, smaller keeps a figure readable. */
  tint: (c: RGB, k?: number) => RGB;
};

/** What a place painter is given and fills in. */
export type PlaceDef = {
  kind: Kind;
  /** As the caption names it, such as "Bamboo grove". */
  name: string;
  climate: Climate;
  paint: (p: Paint, s: Scene, r: Rng) => void;
};

export const isDark = (s: Scene) => s.light.dark;
export const isLightSky = (s: Scene) => !s.light.dark && !s.light.lamps;
export const isWet = (s: Scene) => s.wx.precip === "rain" || s.wx.precip === "drizzle" || s.wx.precip === "storm";

type Band = [top: number, bottom: number];

/** Static paint only, in scene coordinates. Unlisted layers get the whole frame; moving art is drawn separately. */
function paintBands(kind: Kind, H: number, u: number, horizon: number, ground: number): Partial<Record<LayerName, Band | false>> {
  // cornerBranch starts at most a tenth of the way down and extends another 15 units including leaves.
  const branch: Band = [0, H * 0.1 + 17 * u];
  const tufts: Band = [H - 25 * u, H];
  switch (kind) {
    case "square":
      // Dome, weathervane to house foundations, cafe roof, street lamp.
      return { far: [horizon - 30 * u, H], mid: [H - 170 * u, ground + 6 * u], near: [ground - 84 * u, H], front: [H - 64 * u, H] };
    case "sakura":
      return { far: [horizon - 54 * u, H], mid: [ground - 16 * u, H], near: [horizon - 61 * u, H], front: branch };
    case "lake":
      // The firs and their reflection share the middle layer; the dock lamp rises above the near shore.
      return { far: [horizon - 63 * u, H], mid: [horizon - 55 * u, ground + 5 * u + 1], near: [ground - 23 * u, H], front: [0, H * 0.08 + 34 * u] };
    case "seaside":
      return { far: [horizon - 8 * u, ground + 4], mid: [horizon - 60 * u, H], near: [ground - 11 * u, H], front: [H - 54 * u, H] };
    case "rooftops":
      return { far: [horizon - 67 * u, horizon + 36], mid: [ground - 62 * u, ground + 6], near: [ground - 26 * u, H], front: [H - 145 * u, H] };
    case "meadow":
      return { far: [horizon - 11 * u, H], mid: [horizon - 48 * u, H], near: [ground - 12 * u - 4, H], front: tufts };
    case "shrine":
      return { far: [horizon - 26 * u, H], mid: [ground - 58 * u, H], near: [ground - 62 * u, H], front: tufts };
    case "snow":
      return { far: [horizon - 32 * u, H], mid: [ground - 40 * u, H], near: [ground - 18 * u, H], front: branch };
    case "autumn":
      return { far: [horizon - 49 * u, H], mid: [horizon - 19 * u, H], near: [horizon - 41 * u, H], front: branch };
    case "desert":
      return { far: [horizon - 20 * u, H], front: [H - 25 * u, H] };
    case "station": return { front: [H - 62 * u, H] };
    case "observatory": return { front: tufts };
    case "isles":
    case "lavender":
    case "jungle": return { front: false };
    case "laundry":
      return { far: [horizon - 18 * u, ground + 10 * u], mid: [ground - 46 * u, ground + 12 * u], near: [ground - 12 * u, H], front: false };
    case "post":
      return { far: [horizon - 14 * u, ground + 4], mid: [ground - 42 * u, ground + 14 * u], near: [ground - 2 * u, H], front: false };
    case "glass":
      return { far: [horizon - 16 * u, H], mid: [ground - 42 * u, H], near: [ground - 2 * u, H], front: branch };
    case "books":
      return { far: [horizon - 28 * u, H], mid: [ground - 48 * u, ground + 14 * u], near: [ground - 2 * u, H], front: branch };
    case "pear":
      return { far: [horizon - 14 * u, H], mid: [ground - 20 * u, H], near: [horizon - 54 * u, H], front: branch };
    case "ferry":
      return { far: [horizon - 24 * u, H], mid: [ground - 40 * u, ground + 16 * u], near: [ground - 2 * u, H], front: false };
    default: return {};
  }
}

function canvas(W: number, H: number, dpr: number, band?: Band | false, painted = true): [HTMLCanvasElement, CanvasRenderingContext2D, number] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W * dpr));
  const height = Math.max(1, Math.round(H * dpr));
  const dy = height / H;
  // Round outwards with room for antialiasing. Translating by whole rows keeps fractional scales and the last row intact.
  const first = band ? Math.max(0, Math.floor(band[0] * dy) - 2) : 0;
  const end = band ? Math.min(height, Math.ceil(band[1] * dy) + 2) : height;
  c.height = band === false || !painted ? 0 : Math.max(1, end - first);
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.setTransform(c.width / W, 0, 0, dy, 0, -first);
  return [c, ctx, first];
}

/** A cloud's own picture, which can be painted again after a collapsed rail has given its pixels back. */
export function cloudPicture(w: number, h: number, dpr: number, draw: (ctx: CanvasRenderingContext2D) => void, painted = true): Pick<Cloud, "img" | "paint"> {
  const img = document.createElement("canvas");
  const paint = () => {
    img.width = Math.max(1, Math.round(w * dpr));
    img.height = Math.max(1, Math.round(h * dpr));
    const ctx = img.getContext("2d") as CanvasRenderingContext2D;
    ctx.setTransform(img.width / w, 0, 0, img.height / h, 0, 0);
    draw(ctx);
  };
  if (painted) paint();
  else releasePicture(img);
  return { img, paint };
}

/** Give a picture's pixels back now rather than at the next collection. Drawing it afterwards throws. */
export function releasePicture(picture: HTMLCanvasElement) {
  picture.width = picture.height = 0;
}

export function releaseScene(s: Scene) {
  for (const layer of Object.values(s.layers)) releasePicture(layer);
  for (const cloud of s.clouds) releasePicture(cloud.img);
  for (const sprite of s.sprites) releasePicture(sprite);
}

export type SceneSpec = { kind: Kind; hour: Hour; weather: Weather; seed: number };

/** Timing, captions and handoff continue while the view has no use for painted layers. */
export function describeScene(spec: SceneSpec) {
  const { kind, hour, seed } = spec;
  const def = placeOf(kind);
  const weather: Weather = WEATHER[spec.weather].fits(LIGHT[hour], def.climate, hour) ? spec.weather : "fair";
  const suffix = WEATHER[weather].name;
  const name = `${def.name} ${HOUR_NAME[hour]}${suffix ? `, ${suffix}` : ""}`;
  return { kind, hour, seed, weather, name, climate: def.climate, celestial: { kind: LIGHT[hour].celestial } };
}

/**
 * Builds a scene and paints it. Unpainted, everything about it is the same but its layers and clouds hold no
 * pixels, which is all a collapsed rail needs; the painters still run, since they also lay out what moves.
 * Without `clouds` the scene has none, for a caller that only wants its layers.
 */
export function makeScene(spec: SceneSpec, W: number, aspect: number, dpr: number, painted = true, clouds = true): Scene {
  const { kind, hour, seed, weather, name } = describeScene(spec);
  const def = placeOf(kind);
  const wx = WEATHER[weather];
  const r = seeded(seed);
  const base = LIGHT[hour];
  const veilColor: RGB = weather === "haze" ? rgb(0xf0d8b0) : base.dark ? rgb(0x2a3048) : rgb(0xa8b0bc);
  const veil = (c: RGB) => mix(c, veilColor, wx.veil);
  const light: Light = {
    ...base,
    top: veil(base.top),
    mid: veil(base.mid),
    horizon: veil(base.horizon),
    cloudLit: mix(base.cloudLit, darken(base.cloudShade, 0.1), wx.gloom),
    cloudShade: darken(mix(base.cloudShade, veilColor, wx.gloom * 0.6), wx.gloom * 0.35),
    ambient: mix(base.ambient, veilColor, wx.veil * 0.5),
    amount: Math.min(0.82, base.amount + wx.veil * 0.3),
    stars: base.stars * (1 - Math.min(1, wx.veil * 2.2)),
  };
  const H0 = W * 0.62;
  const H = Math.round(W * aspect);
  const lift = H - H0;
  const y = (f: number) => lift + H0 * f;
  const u = H0 / 171;
  const horizon = Math.round(y(0.6));
  const groundTop = Math.round(y(0.78));
  const tint = (c: RGB, k = 1) => mix(c, light.ambient, light.amount * k);
  const celestial = placeCelestial(r, light, W, H, horizon, u);
  const [sky, skyCtx] = canvas(W, H, dpr, undefined, painted);
  const bands = paintBands(def.kind, H, u, horizon, groundTop);
  const [far, farCtx, farTop] = canvas(W, H, dpr, bands.far, painted);
  const [mid, midCtx, midTop] = canvas(W, H, dpr, bands.mid, painted);
  const [near, nearCtx, nearTop] = canvas(W, H, dpr, bands.near, painted);
  const [front, frontCtx, frontTop] = canvas(W, H, dpr, bands.front, painted);
  const scene: Scene = {
    kind,
    hour,
    weather,
    seed,
    aspect,
    place: def.name,
    name,
    climate: def.climate,
    light,
    wx,
    haze: light.horizon,
    W,
    H,
    H0,
    u,
    y,
    horizon,
    groundTop,
    bandTop: Math.round(y(0.83)),
    bandBottom: Math.round(y(0.95)),
    layers: { sky, far, mid, near, front },
    layerTop: { sky: 0, far: farTop, mid: midTop, near: nearTop, front: frontTop },
    opaqueFloor: {},
    clouds: [],
    sprites: [],
    celestial,
    twinkles: [],
    glints: [],
    lamps: [],
    beacon: null,
    drift: "none",
    birds: false,
    spots: [],
    discovery: null,
    water: null,
    perches: [],
    chimneys: [],
    life: [],
    anims: [],
    wind: wx.wind * (chance(r, 0.5) ? 1 : -1) * u,
    tint,
  };
  LAYER_OF.set(skyCtx, "sky");
  LAYER_OF.set(farCtx, "far");
  LAYER_OF.set(midCtx, "mid");
  LAYER_OF.set(nearCtx, "near");
  LAYER_OF.set(frontCtx, "front");
  paintSky(skyCtx, scene, r);
  // The place draws from its own sequence, so its trees and houses stay put when the hour or the
  // weather changes how many stars and clouds the sky took first.
  const placeR = seeded(Math.imul(seed, 0x9e3779b1) ^ 0x85ebca6b);
  def.paint({ sky: skyCtx, far: farCtx, mid: midCtx, near: nearCtx, front: frontCtx }, scene, placeR);
  if (wx.precip === "snow") scene.drift = "snow";
  if (light.dark && scene.drift === "seeds") scene.drift = "fireflies";
  if (clouds) scene.clouds = makeClouds(scene, r, dpr, painted);
  return scene;
}

/** The scene's next look, chosen at random; it avoids the place it replaces. */
export function randomSpec(avoid?: { kind: Kind }): SceneSpec {
  const kinds = PLACES.map((p) => p.kind).filter((k) => k !== avoid?.kind);
  const kind = pick(Math.random, kinds);
  const hour = pick(Math.random, HOURS);
  return { kind, hour, weather: randomWeather(hour, placeOf(kind).climate), seed: Math.floor(Math.random() * 1e9) };
}

export function randomWeather(hour: Hour, climate: Climate, avoid?: Weather): Weather {
  const fits = weathersFor(hour, climate).filter((w) => w !== avoid);
  if (!fits.length) return "fair";
  const total = fits.reduce((n, w) => n + WEATHER[w].weight, 0);
  let roll = Math.random() * total;
  for (const w of fits) {
    roll -= WEATHER[w].weight;
    if (roll <= 0) return w;
  }
  return fits[0];
}

function placeCelestial(r: Rng, L: Light, W: number, H: number, horizon: number, u: number): Scene["celestial"] {
  const side = chance(r, 0.5) ? range(r, 0.14, 0.38) : range(r, 0.62, 0.86);
  const top = H * 0.13;
  const y = horizon - L.size * u * 0.6 - (horizon - top - L.size * u) * L.height;
  return { x: W * side, y, r: L.size * u, kind: L.celestial };
}

// --- the sky ---------------------------------------------------------------------

function paintSky(ctx: CanvasRenderingContext2D, s: Scene, r: Rng) {
  const { W, H, light: L, horizon, groundTop } = s;
  const g = ctx.createLinearGradient(0, 0, 0, groundTop);
  g.addColorStop(0, css(L.top));
  g.addColorStop(0.58, css(L.mid));
  g.addColorStop(1, css(L.horizon));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (s.aspect > 0.85) {
    // Frame Tall's extra sky softly from the upper edge before painting stars and celestial glow.
    const topBand = ctx.createLinearGradient(0, 0, 0, H * 0.28);
    topBand.addColorStop(0, css(darken(L.top, L.dark ? 0.35 : 0.16), L.dark ? 0.32 : 0.18));
    topBand.addColorStop(1, css(L.top, 0));
    ctx.fillStyle = topBand;
    ctx.fillRect(0, 0, W, H * 0.28);
  }

  if (L.stars > 0) {
    const count = Math.round(110 * Math.min(1.2, L.stars) * (W / 276) * (horizon / (s.H0 * 0.6)));
    for (let i = 0; i < count; i++) {
      const x = r() * W;
      const y = Math.pow(r(), 1.5) * horizon;
      const a = range(r, 0.25, 0.95) * (1 - (y / horizon) * 0.75) * Math.min(1, L.stars);
      ctx.fillStyle = css([255, 255, 250], a);
      ctx.beginPath();
      ctx.arc(x, y, range(r, 0.3, 0.8), 0, TAU);
      ctx.fill();
    }
    if (L.stars > 1.05) {
      // The milky way: a soft diagonal river of tiny stars.
      const a0 = range(r, -0.5, 0.5);
      ctx.save();
      ctx.translate(W / 2, horizon * 0.45);
      ctx.rotate(a0);
      const band = ctx.createLinearGradient(0, -horizon * 0.18, 0, horizon * 0.18);
      band.addColorStop(0, css([200, 210, 255], 0));
      band.addColorStop(0.5, css([200, 210, 255], 0.12));
      band.addColorStop(1, css([200, 210, 255], 0));
      ctx.fillStyle = band;
      ctx.fillRect(-W, -horizon * 0.18, W * 2, horizon * 0.36);
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = css([255, 250, 240], range(r, 0.2, 0.7));
        ctx.fillRect(range(r, -W, W), (r() + r() + r() - 1.5) * horizon * 0.12, 0.5, 0.5);
      }
      ctx.restore();
    }
    for (let i = 0; i < Math.round(14 * Math.min(1, L.stars)); i++) {
      s.twinkles.push({ x: r() * W, y: Math.pow(r(), 1.3) * horizon * 0.85, r: range(r, 0.8, 1.8), phase: r() * TAU });
    }
  }

  const c = s.celestial;
  const hidden = s.wx.veil > 0.3;
  if (c.kind === "sun") {
    const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r * 9);
    glow.addColorStop(0, css(L.glow, hidden ? 0.4 : 0.8));
    glow.addColorStop(0.22, css(L.glow, hidden ? 0.16 : 0.32));
    glow.addColorStop(1, css(L.glow, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  } else {
    const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r * 7);
    glow.addColorStop(0, css(L.glow, hidden ? 0.2 : 0.45));
    glow.addColorStop(1, css(L.glow, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }
  if (L.band > 0) {
    ctx.save();
    ctx.translate(c.x, horizon);
    ctx.scale(4, 0.7);
    const band = ctx.createRadialGradient(0, 0, 0, 0, 0, 40 * s.u);
    band.addColorStop(0, css(L.glow, 0.55 * L.band));
    band.addColorStop(1, css(L.glow, 0));
    ctx.fillStyle = band;
    ctx.fillRect(-60 * s.u, -40 * s.u, 120 * s.u, 80 * s.u);
    ctx.restore();
    if (s.hour === "sunset" || s.hour === "golden" || s.hour === "sunrise") {
      const peach = ctx.createLinearGradient(0, horizon - 26 * s.u, 0, horizon + 4);
      peach.addColorStop(0, css([255, 196, 152], 0));
      peach.addColorStop(1, css([255, 196, 152], 0.24 * L.band * (1 - s.wx.veil * 0.6)));
      ctx.fillStyle = peach;
      ctx.fillRect(0, horizon - 26 * s.u, W, 26 * s.u + 4);
    }
  }
  ctx.globalAlpha = hidden ? 0.55 : 1;
  ctx.fillStyle = css(L.disc);
  ctx.beginPath();
  ctx.arc(c.x, c.y, c.r, 0, TAU);
  ctx.fill();
  if (c.kind === "moon") {
    ctx.fillStyle = css([150, 150, 170], 0.16);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(c.x + range(r, -0.5, 0.4) * c.r, c.y + range(r, -0.4, 0.5) * c.r, c.r * range(r, 0.16, 0.3), 0, TAU);
      ctx.fill();
    }
  } else if (L.flare && !hidden) {
    // A soft lens flare toward the middle, as an anime sky has.
    const dx = W / 2 - c.x;
    const dy = s.y(0.55) - c.y;
    [0.55, 0.9, 1.3].forEach((t, i) => {
      ctx.fillStyle = css(i === 1 ? [190, 230, 255] : L.glow, 0.13);
      ctx.beginPath();
      ctx.arc(c.x + dx * t, c.y + dy * t, (3 + i * 3) * s.u, 0, TAU);
      ctx.fill();
    });
  }
  ctx.globalAlpha = 1;
}

function makeClouds(s: Scene, r: Rng, dpr: number, painted: boolean): Cloud[] {
  const { W, light: L, u, wx } = s;
  const clouds: Cloud[] = [];
  const count = int(r, wx.clouds[0], wx.clouds[1]) + (s.climate === "sky" ? 2 : 0);
  const top = Math.min(s.H * 0.04, s.y(0.04));
  const bottom = Math.max(top + 10 * u, s.y(0.36));
  for (let i = 0; i < count; i++) {
    const w = range(r, 34, 96) * u * (wx.gloom > 0.3 ? 1.3 : 1);
    const h = w * range(r, 0.36, 0.5);
    const baseY = h * 0.86 + 2;
    const n = Math.max(3, Math.round(w / (12 * u)));
    const puffs: Puff[] = [];
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      const rise = Math.sin(t * Math.PI);
      const pr = h * (0.22 + 0.26 * rise) * range(r, 0.85, 1.15);
      puffs.push({ x: 2 + w * (0.12 + 0.76 * t) + range(r, -2, 2), y: baseY - pr * 0.5 - rise * h * 0.14, r: pr });
    }
    const picture = cloudPicture(w + 4, h + 4, dpr, (ctx) => paintPuffs(ctx, puffs, baseY, L.cloudLit, L.cloudShade, 2, baseY), painted);
    const speed = (range(r, 1.2, 3.6) + Math.abs(wx.wind) * 0.4) * u * Math.sign(s.wind || 1);
    clouds.push({ ...picture, x: range(r, -w * 0.3, W), y: range(r, top, bottom), w: w + 4, h: h + 4, speed, depth: 0 });
  }
  if ((L.band > 0 || s.hour === "violet") && wx.veil < 0.3) {
    for (let i = 0; i < 3; i++) {
      const w = range(r, 70, 140) * u;
      const h = 4 * u;
      const picture = cloudPicture(w, h + 2, dpr, (ctx) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, css(L.cloudLit, 0));
        g.addColorStop(0.5, css(L.cloudLit, 0.7));
        g.addColorStop(1, css(L.cloudLit, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2 + 1, w / 2, h / 2, 0, 0, TAU);
        ctx.fill();
      }, painted);
      clouds.push({ ...picture, x: range(r, -w / 2, W), y: range(r, s.horizon * 0.45, s.horizon * 0.85), w, h: h + 2, speed: range(r, 0.8, 1.6) * u * Math.sign(s.wind || 1), depth: 0 });
    }
  }
  const sorted = clouds.sort((a, b) => a.w - b.w);
  const big = Math.max(1, ...sorted.map((c) => c.w));
  for (const c of sorted) c.depth = Math.min(1, c.w / big);
  return sorted;
}

