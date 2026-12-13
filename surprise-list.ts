// Every surprise a Daydream scene can play.

import type { Surprise } from "./stage";
import { SURPRISES_A } from "./surprises-a";
import { SURPRISES_B } from "./surprises-b";
import { SURPRISES_C } from "./surprises-c";
import { SURPRISES_D } from "./surprises-d";
import { BASE_SURPRISES } from "./surprises";

export const SURPRISES: readonly Surprise[] = [...BASE_SURPRISES, ...SURPRISES_A, ...SURPRISES_B, ...SURPRISES_C, ...SURPRISES_D];

export const surpriseById = (id: string) => SURPRISES.find((s) => s.id === id) ?? null;
