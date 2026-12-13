// Everyone who may walk through a Daydream scene, and who turns up where.

import type { Species } from "./figure-kit";
import { rand } from "./rng";
import { SPECIES_A } from "./species-a";
import { SPECIES_B } from "./species-b";
import { SPECIES_C } from "./species-c";
import { BASE_SPECIES } from "./walkers";
import type { Scene } from "./world";

export const SPECIES: readonly Species[] = [...BASE_SPECIES, ...SPECIES_A, ...SPECIES_B, ...SPECIES_C];

export const speciesById = (id: string) => SPECIES.find((s) => s.id === id) ?? SPECIES[0];

/** How likely a species is to turn up in this scene: more at home, less out of its hours. */
export function weightOf(sp: Species, s: Scene) {
  let w = 1;
  if (sp.home?.includes(s.climate)) w *= 3;
  if (sp.homePlace === s.kind) w *= 4;
  if (sp.hours === "night" && !s.light.dark) w *= 0.15;
  if (sp.hours === "day" && s.light.dark) w *= 0.2;
  if (sp.human) w *= 0.8;
  return w;
}

/** A species for a newcomer, one not already in the scene when it can. */
export function chooseSpecies(s: Scene, avoid: readonly string[]): Species {
  const fresh = SPECIES.filter((sp) => !avoid.includes(sp.id));
  const pool = fresh.length ? fresh : SPECIES;
  const total = pool.reduce((n, sp) => n + weightOf(sp, s), 0);
  let roll = rand() * total;
  for (const sp of pool) {
    roll -= weightOf(sp, s);
    if (roll <= 0) return sp;
  }
  return pool[0];
}
