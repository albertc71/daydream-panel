// Every place a Daydream scene can show.

import { PLACES_A } from "./places-a";
import { PLACES_B } from "./places-b";
import { PLACES_C } from "./places-c";
import { PLACES_D } from "./places-d";
import { PLACES_E } from "./places-e";
import { BASE_PLACES } from "./places";
import type { PlaceDef } from "./world";

export const PLACES: readonly PlaceDef[] = [...BASE_PLACES, ...PLACES_A, ...PLACES_B, ...PLACES_C, ...PLACES_D, ...PLACES_E];

export const placeOf = (kind: string): PlaceDef => PLACES.find((p) => p.kind === kind) ?? PLACES[0];
