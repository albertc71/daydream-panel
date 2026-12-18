// A small seeded random source, so one scene draws the same way every time
// it is painted, and plain helpers over Math.random for everything that moves.

export type Rng = () => number;

export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const range = (r: Rng, lo: number, hi: number) => lo + (hi - lo) * r();
export const int = (r: Rng, lo: number, hi: number) => Math.floor(range(r, lo, hi + 1));
export const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length) % list.length];
export const chance = (r: Rng, p: number) => r() < p;

export const rand: Rng = Math.random;

/**
 * A short list in a random order. Not `sort` with a random comparison: a browser may swap its sorting method
 * once the code runs often, so the same seed would then give another order and draw another number of times.
 * Halving insertion is the method it starts with on up to seven items, so those keep their first painting's order.
 */
export function shuffled<T>(r: Rng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = 1; i < out.length; i++) {
    const item = out[i];
    let low = 0;
    let high = i;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (r() - 0.5 < 0) high = mid;
      else low = mid + 1;
    }
    out.copyWithin(low + 1, low, i);
    out[low] = item;
  }
  return out;
}
