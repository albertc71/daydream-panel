// Chooses which idea a character shares: mostly in its own voice, sometimes
// about the place, the hour, the weather or a surprise that just happened,
// and never the same one again soon.

import { BOOK } from "./idea-book";
import { rand } from "./rng";
import type { Hour, Weather } from "./world";

export type IdeaContext = { species?: string; place?: string; hour?: Hour; weather?: Weather; topic?: string; duo?: boolean };

/** A shuffled queue per pool, so each pool plays through before repeating. */
const queues = new Map<string, number[]>();
const recent: string[] = [];

function draw(key: string, list: readonly string[] | undefined): string | null {
  if (!list || !list.length) return null;
  let q = queues.get(key);
  if (!q || !q.length) {
    q = list.map((_, i) => i);
    for (let i = q.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [q[i], q[j]] = [q[j], q[i]];
    }
    queues.set(key, q);
  }
  for (let tries = 0; tries < q.length; tries++) {
    const text = list[q.shift() as number];
    if (!recent.includes(text) || list.length < 4) return text;
  }
  return list[Math.floor(rand() * list.length)];
}

function remember(text: string) {
  recent.unshift(text);
  if (recent.length > 40) recent.pop();
  return text;
}

/** The next idea for this moment. */
export function nextIdea(c: IdeaContext): string {
  if (c.duo) {
    const duo = draw("duo", BOOK.duos);
    if (duo) return remember(duo);
  }
  if (c.topic) {
    const about = draw(`surprise:${c.topic}`, BOOK.surprises[c.topic]);
    if (about) return remember(about);
  }
  const roll = rand();
  const pools: [string, readonly string[] | undefined][] =
    roll < 0.5
      ? [[`species:${c.species}`, c.species ? BOOK.species[c.species] : undefined]]
      : roll < 0.66
        ? [[`place:${c.place}`, c.place ? BOOK.places[c.place] : undefined]]
        : roll < 0.74
          ? [[`hour:${c.hour}`, c.hour ? BOOK.hours[c.hour] : undefined]]
          : roll < 0.82
            ? [[`weather:${c.weather}`, c.weather ? BOOK.weathers[c.weather] : undefined]]
            : [];
  for (const [key, list] of pools) {
    const text = draw(key, list);
    if (text) return remember(text);
  }
  return remember(draw("general", BOOK.general) ?? "Look at the clouds for a minute. Ideas like space.");
}

/** How many prompts the book holds, for a count in the panel's words. */
export function ideaCount() {
  const lists = [BOOK.general, BOOK.duos, ...Object.values(BOOK.species), ...Object.values(BOOK.places), ...Object.values(BOOK.hours), ...Object.values(BOOK.weathers), ...Object.values(BOOK.surprises)];
  return lists.reduce((n, l) => n + (l?.length ?? 0), 0);
}
