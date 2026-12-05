// The scene is a painting, not app chrome: its colors are numbers that mix
// with the hour's light, so they live here as RGB values rather than tokens.

export type RGB = readonly [number, number, number];

export const TAU = Math.PI * 2;

export const rgb = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

export const WHITE: RGB = [255, 255, 255];
export const BLACK: RGB = [0, 0, 0];

export function mix(a: RGB, b: RGB, t: number): RGB {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export const lighten = (c: RGB, t: number): RGB => mix(c, WHITE, t);
export const darken = (c: RGB, t: number): RGB => mix(c, BLACK, t);

export function css(c: RGB, alpha = 1): string {
  const r = Math.round(c[0]);
  const g = Math.round(c[1]);
  const b = Math.round(c[2]);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha < 0 ? 0 : alpha})`;
}

/** Hue shift for shiny and festive colors: h in turns, s and l 0..1. */
export function hsl(h: number, s: number, l: number): RGB {
  const hue = ((h % 1) + 1) % 1;
  const f = (n: number) => {
    const k = (n + hue * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}
