// What a surprise is, and what it may do to the scene it plays in.

import type { RGB } from "./color";
import type { Treat, Walker } from "./crowd";
import type { BubbleKind, TreatKind } from "./figure-kit";
import { pick, rand } from "./rng";
import type { LayerName, Scene } from "./world";

/**
 * Where a surprise draws, back to front: `sky` over the sky and clouds,
 * `far` in the distance behind the walking ground, `ground` on the ground
 * behind the walkers, and `front` over everything.
 */
export type Layer = "sky" | "far" | "ground" | "front";

export type BurstOptions = {
  hue?: number;
  speed?: number;
  life?: number;
  size?: number;
  gravity?: number;
  kind?: "sparkle" | "dot" | "note" | "petal" | "confetti";
  layer?: Layer;
  up?: number;
  /** A fixed color for dots and petals instead of a hue. */
  color?: RGB;
};

export type Stage = {
  readonly scene: Scene;
  readonly walkers: Walker[];
  /** Seconds since the scene began to move. */
  readonly time: number;
  /** True when the system prefers reduced motion. */
  readonly prefersReducedMotion: boolean;
  burst: (x: number, y: number, count: number, options?: BurstOptions) => void;
  /** The calm walkers turn to x and react with a bubble. */
  lookAt: (x: number, kind?: BubbleKind) => void;
  /** A visitor walks in from a side, or appears at x. */
  join: (options: { species?: string; shiny?: boolean; side?: 1 | -1; x?: number; guest?: boolean }) => Walker;
  /** Someone shares an idea; `topic` is the surprise's id, so the idea can be about it. */
  spark: (walker: Walker | null, lead?: string, topic?: string) => void;
  /** A visiting character (Fig or Crumb) shares an idea and stays the speaker for Another idea. */
  visitorSpark: (lead: string, topic: string, x: number, y: number) => void;
  grow: (x: number, y: number) => void;
  gust: (wind: number) => void;
  /** Drops a treat at x on the ground; walkers nearby come to eat it. */
  treat: (x: number, y?: number, kind?: TreatKind) => Treat;
  /** Calm walkers walk over to x and wait there for a while. Returns who came. */
  gather: (x: number, seconds: number, spread?: number) => Walker[];
  dance: (walker: Walker, seconds: number) => void;
  /** A line in the caption for a few seconds. */
  moment: (text: string, seconds?: number) => void;
  /** Updates the active surprise's displayed caption immediately (e.g. a tapped second ending). */
  storyLine: (text: string) => void;
  /** Maps screen coordinates into a depth layer's parallax coordinates. */
  toLayer: (layer: LayerName, x: number, y: number) => [number, number];
  /** Maps a depth layer's parallax coordinates back to screen coordinates. */
  fromLayer: (layer: LayerName, x: number, y: number) => [number, number];
  /** Darkens or tints the whole scene this frame; call it from update each frame. */
  shade: (alpha: number, color?: RGB) => void;
  /** Light rain over the whole scene for a while, even in sunshine. */
  shower: (seconds: number) => void;
  /** Shakes the view a little, as thunder or a giant's step. */
  shake: (amount: number) => void;
  /** Plays a named surprise sound cue, panned near screen x when given. */
  sfx: (cue: string, x?: number) => void;
};

export type Run = {
  /** The words for this run, when they name who is in it. */
  line?: string;
  /** Returns false when the run is over. */
  update: (dt: number, t: number) => boolean;
  draw: (ctx: CanvasRenderingContext2D, layer: Layer, t: number) => void;
  /** Optional interactive tap in screen coordinates; returns true when handled. */
  tap?: (x: number, y: number) => boolean;
};

export type Surprise = {
  id: string;
  /** The caption while it plays, sentence case, no period. */
  line: string;
  fits: (scene: Scene) => boolean;
  start: (stage: Stage) => Run;
};

export const anyScene = () => true;
/** Stars are out: night surprises look their best. */
export const dark = (s: Scene) => s.light.dark;
/** A bright, open sky. */
export const lightSky = (s: Scene) => !s.light.dark && !s.light.lamps;
/** Not raining or snowing hard. */
export const dry = (s: Scene) => s.wx.precip === "none" || s.wx.precip === "drizzle";
export const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

const CALM = ["walk", "idle", "look", "sit", "react"];

export const calmWalkers = (st: Stage) => st.walkers.filter((w) => !w.guest && CALM.includes(w.state) && w.x > 12 && w.x < st.scene.W - 12);

export const calmWalker = (st: Stage) => {
  const calm = calmWalkers(st);
  return calm.length ? pick(rand, calm) : null;
};
