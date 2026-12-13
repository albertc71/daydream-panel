// Procedural Web Audio soundtrack composer for every Daydream scene.
// Each of the 24 places has its own key, scale, meter, tempo, chord progression,
// instrumentation, accompaniment texture, and curated melodic motifs, gently
// adapted to the hour of day and current weather.

import {
  type BassStyle,
  type LeadInstrument,
  type PadStyle,
  type PercStyle,
  type SoundCore,
  clamp,
  mtof,
  rampParam,
} from "./sound-core";
import type { Hour, SceneSpec, Weather } from "./world";

export type AccompStyle =
  | "arpeggio"
  | "waltz"
  | "lofiChords"
  | "drone"
  | "plucks"
  | "swells"
  | "strum"
  | "ticktock"
  | "shimmer";

/** One chord in a progression: scale-degree offsets from `root` (semitones), plus bass semitone offset. */
type ChordVoicing = {
  bass: number;
  notes: readonly number[];
};

/** A melodic step: `[stepIndex, scaleDegree, durationSteps, velocity]`. */
type MotifNote = readonly [number, number, number, number];

export type SceneScore = {
  kind: string;
  root: number;
  scale: readonly number[];
  bpm: number;
  /** Steps per bar: 8 (4/4 eighth-notes), 6 (3/4 or 6/8 eighth-notes). */
  stepsPerBar: 6 | 8;
  chords: readonly ChordVoicing[];
  lead: LeadInstrument;
  accompInst: LeadInstrument;
  accomp: AccompStyle;
  pad: PadStyle;
  bass: BassStyle;
  perc: PercStyle;
  reverbWet: number;
  /** 2–3 curated 1- or 2-bar motif phrases (steps 0..stepsPerBar*2-1). */
  motifs: readonly (readonly MotifNote[])[];
  /** Optional high ornament probability (0..1) on bar transitions. */
  sparkle?: number;
};

// Scales (semitone intervals within an octave)
const MAJOR = [0, 2, 4, 5, 7, 9, 11] as const;
const LYDIAN = [0, 2, 4, 6, 7, 9, 11] as const;
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10] as const;
const DORIAN = [0, 2, 3, 5, 7, 9, 10] as const;
const MINOR = [0, 2, 3, 5, 7, 8, 10] as const;
const PENTA_MAJ = [0, 2, 4, 7, 9] as const;
const YO_SCALE = [0, 2, 5, 7, 9] as const;
const HIRAJOSHI = [0, 2, 3, 7, 8] as const;
const IN_SEN = [0, 1, 5, 7, 10] as const;
const HIJAZ = [0, 1, 4, 5, 7, 8, 10] as const;

/** All 24 bespoke scene soundtracks, keyed by `PlaceDef.kind`. */
export const SCENE_SCORES: Record<string, SceneScore> = {
  // 1. Bamboo grove — D Yo/Hirajoshi meditative shakuhachi, koto plucks, shishi-odoshi woodblock
  bamboo: {
    kind: "bamboo",
    root: 62, // D4
    scale: YO_SCALE,
    bpm: 64,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 5, 7, 12] },
      { bass: -3, notes: [2, 5, 9, 14] },
      { bass: -5, notes: [0, 5, 7, 14] },
      { bass: 0, notes: [0, 2, 7, 12] },
    ],
    lead: "shakuhachi",
    accompInst: "koto",
    accomp: "plucks",
    pad: "airy",
    bass: "drone",
    perc: "woodblock",
    reverbWet: 0.38,
    motifs: [
      [[0, 0, 3, 0.56], [4, 2, 2, 0.5], [6, 3, 2, 0.54], [8, 4, 4, 0.6], [13, 3, 2, 0.45]],
      [[0, 3, 2, 0.52], [2, 4, 3, 0.58], [6, 2, 2, 0.48], [8, 0, 5, 0.54]],
      [[1, 2, 2, 0.46], [4, 3, 2, 0.52], [6, 5, 4, 0.58], [11, 3, 3, 0.48]],
    ],
    sparkle: 0.25,
  },

  // 2. Lavender fields — F Lydian French pastoral 3/4 waltz, warm accordion & sunlit harp
  lavender: {
    kind: "lavender",
    root: 65, // F4
    scale: LYDIAN,
    bpm: 76,
    stepsPerBar: 6,
    chords: [
      { bass: 0, notes: [0, 4, 7, 11] },
      { bass: 2, notes: [2, 6, 9, 14] },
      { bass: -3, notes: [-3, 0, 4, 7] },
      { bass: -5, notes: [-5, 0, 4, 7] },
    ],
    lead: "accordion",
    accompInst: "harp",
    accomp: "waltz",
    pad: "warm",
    bass: "pizzicato",
    perc: "none",
    reverbWet: 0.34,
    motifs: [
      [[0, 4, 2, 0.58], [2, 3, 1, 0.48], [3, 2, 3, 0.54], [6, 1, 2, 0.5], [8, 2, 1, 0.48], [9, 4, 3, 0.56]],
      [[0, 2, 3, 0.52], [3, 4, 2, 0.56], [5, 5, 1, 0.5], [6, 4, 4, 0.54]],
      [[0, 0, 2, 0.5], [2, 2, 2, 0.54], [4, 4, 2, 0.58], [6, 6, 3, 0.54], [9, 4, 3, 0.48]],
    ],
    sparkle: 0.3,
  },

  // 3. Desert oasis — E Hijaz oud plucks, desert flute, warm hand drum & low shimmer drone
  desert: {
    kind: "desert",
    root: 64, // E4
    scale: HIJAZ,
    bpm: 72,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 4, 7, 12] },
      { bass: 1, notes: [1, 5, 8, 12] },
      { bass: -2, notes: [-2, 2, 5, 10] },
      { bass: 0, notes: [0, 4, 7, 10] },
    ],
    lead: "oud",
    accompInst: "flute",
    accomp: "drone",
    pad: "deep",
    bass: "drone",
    perc: "handDrum",
    reverbWet: 0.4,
    motifs: [
      [[0, 0, 2, 0.6], [2, 2, 1, 0.52], [3, 3, 2, 0.56], [5, 2, 1, 0.48], [6, 1, 2, 0.54], [8, 0, 4, 0.58]],
      [[0, 4, 2, 0.6], [2, 5, 2, 0.54], [4, 4, 1, 0.5], [5, 3, 1, 0.48], [6, 2, 2, 0.56], [8, 1, 3, 0.5], [12, 0, 3, 0.55]],
      [[0, 2, 2, 0.54], [2, 4, 2, 0.58], [4, 6, 2, 0.55], [6, 4, 2, 0.5], [8, 3, 4, 0.52]],
    ],
    sparkle: 0.2,
  },

  // 4. Rainforest falls — G Mixolydian lush interlocking marimba & kalimba with warm shaker
  jungle: {
    kind: "jungle",
    root: 67, // G4
    scale: PENTA_MAJ,
    bpm: 82,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 4, 7, 10] },
      { bass: -2, notes: [-2, 2, 5, 9] },
      { bass: 5, notes: [0, 5, 9, 12] },
      { bass: 0, notes: [0, 4, 7, 14] },
    ],
    lead: "marimba",
    accompInst: "kalimba",
    accomp: "arpeggio",
    pad: "warm",
    bass: "warmSub",
    perc: "shaker",
    reverbWet: 0.38,
    motifs: [
      [[0, 0, 1, 0.58], [2, 2, 1, 0.54], [3, 3, 2, 0.6], [6, 4, 2, 0.56], [8, 3, 2, 0.52], [10, 2, 2, 0.5], [13, 0, 2, 0.55]],
      [[0, 4, 1, 0.58], [1, 3, 1, 0.5], [3, 2, 2, 0.56], [5, 3, 1, 0.52], [6, 5, 2, 0.6], [9, 3, 3, 0.52]],
      [[0, 2, 2, 0.54], [2, 3, 1, 0.5], [4, 4, 2, 0.58], [7, 2, 2, 0.52], [10, 1, 2, 0.48], [12, 0, 3, 0.54]],
    ],
    sparkle: 0.35,
  },

  // 5. Ginkgo avenue — Ab Major 7 nostalgic golden felt piano & strings ballad
  ginkgo: {
    kind: "ginkgo",
    root: 68, // Ab4
    scale: MAJOR,
    bpm: 70,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 4, 7, 11] },
      { bass: -3, notes: [-3, 0, 4, 7] },
      { bass: -7, notes: [-7, -3, 0, 4] },
      { bass: -5, notes: [-5, 0, 2, 7] },
    ],
    lead: "piano",
    accompInst: "celesta",
    accomp: "swells",
    pad: "strings",
    bass: "softSine",
    perc: "none",
    reverbWet: 0.42,
    motifs: [
      [[0, 4, 3, 0.56], [3, 3, 1, 0.48], [4, 2, 4, 0.54], [8, 1, 2, 0.5], [10, 2, 2, 0.52], [12, 4, 4, 0.56]],
      [[0, 6, 2, 0.54], [2, 4, 2, 0.52], [4, 3, 2, 0.5], [6, 2, 2, 0.48], [8, 0, 5, 0.54]],
      [[0, 2, 2, 0.5], [2, 4, 2, 0.56], [4, 5, 2, 0.54], [6, 4, 2, 0.5], [8, 2, 4, 0.52]],
    ],
    sparkle: 0.4,
  },

  // 6. Hilltop observatory — C Lydian dreamy celesta, glass harp & cosmic strings
  observatory: {
    kind: "observatory",
    root: 60, // C4
    scale: LYDIAN,
    bpm: 58,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 4, 7, 11, 14] },
      { bass: 2, notes: [2, 6, 9, 14] },
      { bass: -3, notes: [-3, 0, 4, 7, 11] },
      { bass: -5, notes: [-5, 0, 4, 7, 11] },
    ],
    lead: "celesta",
    accompInst: "glass",
    accomp: "shimmer",
    pad: "strings",
    bass: "softSine",
    perc: "none",
    reverbWet: 0.52,
    motifs: [
      [[0, 4, 3, 0.52], [3, 6, 2, 0.5], [6, 7, 4, 0.56], [11, 6, 2, 0.46], [13, 4, 3, 0.5]],
      [[0, 7, 3, 0.54], [4, 5, 2, 0.48], [6, 4, 3, 0.5], [10, 3, 3, 0.48], [13, 2, 3, 0.46]],
      [[0, 2, 2, 0.48], [2, 4, 2, 0.52], [5, 7, 3, 0.56], [9, 8, 4, 0.52]],
    ],
    sparkle: 0.55,
  },

  // 7. Country station — G Major warm slice-of-life piano, acoustic plucks & gentle rail pulse
  station: {
    kind: "station",
    root: 67, // G4
    scale: MAJOR,
    bpm: 88,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 4, 7, 14] },
      { bass: 4, notes: [4, 7, 11, 14] },
      { bass: 5, notes: [0, 5, 9, 12] },
      { bass: 7, notes: [2, 7, 11, 14] },
    ],
    lead: "piano",
    accompInst: "harp",
    accomp: "strum",
    pad: "warm",
    bass: "pizzicato",
    perc: "railPulse",
    reverbWet: 0.3,
    motifs: [
      [[0, 2, 2, 0.58], [2, 4, 1, 0.52], [3, 5, 2, 0.56], [5, 4, 1, 0.5], [6, 2, 2, 0.54], [8, 1, 3, 0.52], [12, 2, 3, 0.56]],
      [[0, 4, 2, 0.58], [2, 5, 2, 0.54], [4, 7, 2, 0.6], [6, 5, 2, 0.52], [8, 4, 4, 0.56]],
      [[0, 0, 1, 0.52], [1, 2, 1, 0.54], [2, 4, 2, 0.58], [4, 3, 2, 0.52], [6, 2, 2, 0.5], [8, 0, 4, 0.54]],
    ],
    sparkle: 0.25,
  },

  // 8. Hot spring — A In-Sen / Yo steamy quiet koto, shakuhachi & sparse wind chime
  onsen: {
    kind: "onsen",
    root: 69, // A4
    scale: IN_SEN,
    bpm: 56,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 5, 7, 12] },
      { bass: -2, notes: [-2, 5, 7, 10] },
      { bass: -7, notes: [-7, 0, 5, 7] },
      { bass: 0, notes: [0, 5, 7, 10] },
    ],
    lead: "koto",
    accompInst: "shakuhachi",
    accomp: "drone",
    pad: "warm",
    bass: "drone",
    perc: "windChime",
    reverbWet: 0.46,
    motifs: [
      [[0, 0, 3, 0.52], [4, 2, 3, 0.5], [8, 3, 4, 0.54], [13, 2, 3, 0.44]],
      [[0, 3, 3, 0.52], [4, 4, 2, 0.48], [7, 2, 3, 0.5], [11, 0, 5, 0.48]],
      [[1, 2, 2, 0.46], [5, 3, 3, 0.52], [9, 5, 4, 0.54]],
    ],
    sparkle: 0.35,
  },

  // 9. Island beach — C Major 6/9 breezy sunny kalimba, ukulele-style plucks & soft shaker
  beach: {
    kind: "beach",
    root: 60, // C4
    scale: PENTA_MAJ,
    bpm: 84,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 4, 7, 9, 14] },
      { bass: -3, notes: [-3, 0, 4, 7, 11] },
      { bass: 5, notes: [0, 5, 9, 12, 14] },
      { bass: 7, notes: [2, 7, 11, 14] },
    ],
    lead: "kalimba",
    accompInst: "koto",
    accomp: "strum",
    pad: "airy",
    bass: "warmSub",
    perc: "shaker",
    reverbWet: 0.32,
    motifs: [
      [[0, 2, 2, 0.56], [2, 3, 1, 0.52], [3, 4, 2, 0.58], [6, 3, 2, 0.52], [8, 2, 2, 0.54], [10, 1, 2, 0.5], [12, 0, 3, 0.54]],
      [[0, 4, 2, 0.58], [2, 5, 2, 0.54], [4, 4, 1, 0.5], [5, 3, 1, 0.5], [6, 2, 2, 0.56], [9, 3, 3, 0.52]],
      [[0, 0, 2, 0.54], [3, 2, 2, 0.56], [6, 4, 2, 0.58], [8, 5, 3, 0.55], [12, 3, 3, 0.5]],
    ],
    sparkle: 0.3,
  },

  // 10. Red canyon — D Dorian expansive western/ambient ocarina, resonant plucks & deep canyon drone
  canyon: {
    kind: "canyon",
    root: 62, // D4
    scale: DORIAN,
    bpm: 66,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 3, 7, 14] },
      { bass: -2, notes: [-2, 2, 5, 10] },
      { bass: 5, notes: [0, 5, 9, 12] },
      { bass: 0, notes: [0, 7, 10, 14] },
    ],
    lead: "ocarina",
    accompInst: "oud",
    accomp: "plucks",
    pad: "deep",
    bass: "drone",
    perc: "handDrum",
    reverbWet: 0.5,
    motifs: [
      [[0, 0, 3, 0.56], [3, 2, 2, 0.52], [5, 4, 3, 0.58], [8, 5, 3, 0.56], [11, 4, 2, 0.5], [13, 2, 3, 0.48]],
      [[0, 4, 4, 0.56], [4, 3, 2, 0.5], [6, 2, 2, 0.52], [8, 0, 6, 0.54]],
      [[0, 2, 2, 0.5], [2, 4, 3, 0.56], [6, 6, 3, 0.55], [10, 4, 4, 0.5]],
    ],
    sparkle: 0.2,
  },

  // 11. Canal town — Eb Major romantic European evening 3/4 waltz, accordion & warm piano
  canal: {
    kind: "canal",
    root: 63, // Eb4
    scale: MAJOR,
    bpm: 78,
    stepsPerBar: 6,
    chords: [
      { bass: 0, notes: [0, 4, 7, 11] },
      { bass: -3, notes: [-3, 0, 4, 7] },
      { bass: 5, notes: [0, 5, 9, 12] },
      { bass: 7, notes: [2, 7, 10, 14] },
    ],
    lead: "accordion",
    accompInst: "piano",
    accomp: "waltz",
    pad: "strings",
    bass: "pizzicato",
    perc: "none",
    reverbWet: 0.36,
    motifs: [
      [[0, 4, 2, 0.58], [2, 5, 1, 0.52], [3, 4, 2, 0.54], [5, 2, 1, 0.48], [6, 3, 3, 0.56], [9, 2, 3, 0.5]],
      [[0, 2, 2, 0.52], [2, 4, 2, 0.56], [4, 7, 2, 0.6], [6, 6, 2, 0.54], [8, 4, 4, 0.52]],
      [[0, 0, 3, 0.54], [3, 2, 1, 0.5], [4, 3, 2, 0.54], [6, 4, 4, 0.56]],
    ],
    sparkle: 0.25,
  },

  // 12. Alpine lake — E Major 9 crystal-clear mountain air, 6/8 harp & pure flute
  lake: {
    kind: "lake",
    root: 64, // E4
    scale: MAJOR,
    bpm: 62,
    stepsPerBar: 6,
    chords: [
      { bass: 0, notes: [0, 4, 7, 14] },
      { bass: -3, notes: [-3, 0, 4, 11] },
      { bass: 5, notes: [0, 5, 9, 14] },
      { bass: 7, notes: [2, 7, 11, 14] },
    ],
    lead: "flute",
    accompInst: "harp",
    accomp: "arpeggio",
    pad: "airy",
    bass: "softSine",
    perc: "none",
    reverbWet: 0.48,
    motifs: [
      [[0, 4, 3, 0.56], [3, 5, 2, 0.52], [5, 4, 1, 0.48], [6, 2, 3, 0.54], [9, 4, 3, 0.52]],
      [[0, 7, 2, 0.56], [2, 6, 2, 0.52], [4, 4, 2, 0.5], [6, 5, 3, 0.54], [9, 4, 3, 0.48]],
      [[0, 2, 3, 0.52], [3, 4, 3, 0.56], [6, 6, 3, 0.55], [9, 7, 3, 0.54]],
    ],
    sparkle: 0.42,
  },

  // 13. Lantern market — D Yo festive night market, playful shamisen, lively flute & taiko
  market: {
    kind: "market",
    root: 62, // D4
    scale: YO_SCALE,
    bpm: 94,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 5, 7, 12] },
      { bass: 5, notes: [0, 5, 7, 14] },
      { bass: 7, notes: [2, 7, 9, 14] },
      { bass: 0, notes: [0, 2, 7, 12] },
    ],
    lead: "shamisen",
    accompInst: "flute",
    accomp: "plucks",
    pad: "none",
    bass: "pizzicato",
    perc: "taiko",
    reverbWet: 0.28,
    motifs: [
      [[0, 0, 1, 0.62], [1, 2, 1, 0.54], [2, 3, 2, 0.6], [4, 4, 1, 0.58], [5, 3, 1, 0.52], [6, 2, 2, 0.58], [8, 3, 2, 0.56], [10, 4, 2, 0.6], [12, 5, 3, 0.62]],
      [[0, 4, 2, 0.6], [2, 3, 1, 0.52], [3, 2, 1, 0.54], [4, 0, 2, 0.58], [6, 2, 2, 0.56], [8, 3, 4, 0.6]],
      [[0, 2, 1, 0.56], [2, 3, 1, 0.58], [4, 5, 2, 0.62], [6, 4, 2, 0.54], [8, 2, 2, 0.56], [11, 0, 3, 0.58]],
    ],
    sparkle: 0.3,
  },

  // 14. Tea garden — F Pentatonic serene zen 3/4 koto, minimal warm piano & gentle wind chime
  garden: {
    kind: "garden",
    root: 65, // F4
    scale: PENTA_MAJ,
    bpm: 60,
    stepsPerBar: 6,
    chords: [
      { bass: 0, notes: [0, 4, 7, 14] },
      { bass: -3, notes: [-3, 2, 4, 9] },
      { bass: 5, notes: [0, 5, 7, 12] },
      { bass: 0, notes: [0, 2, 7, 12] },
    ],
    lead: "koto",
    accompInst: "piano",
    accomp: "swells",
    pad: "warm",
    bass: "softSine",
    perc: "windChime",
    reverbWet: 0.38,
    motifs: [
      [[0, 2, 2, 0.52], [2, 3, 2, 0.54], [4, 4, 2, 0.56], [6, 3, 3, 0.5], [9, 2, 3, 0.48]],
      [[0, 4, 3, 0.54], [3, 2, 2, 0.5], [6, 1, 2, 0.48], [8, 0, 4, 0.52]],
      [[0, 0, 2, 0.5], [3, 2, 2, 0.52], [6, 4, 3, 0.54], [9, 5, 3, 0.5]],
    ],
    sparkle: 0.38,
  },

  // 15. Mushroom forest — B Dorian/Lydian glowing bioluminescent kalimba, glass marimba & airy spores
  mushroom: {
    kind: "mushroom",
    root: 59, // B3
    scale: DORIAN,
    bpm: 72,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 3, 7, 10, 14] },
      { bass: 5, notes: [0, 5, 9, 12] },
      { bass: 3, notes: [3, 7, 10, 14] },
      { bass: -2, notes: [-2, 2, 5, 9] },
    ],
    lead: "kalimba",
    accompInst: "glass",
    accomp: "shimmer",
    pad: "glass",
    bass: "warmSub",
    perc: "kalimbaTap",
    reverbWet: 0.48,
    motifs: [
      [[0, 2, 2, 0.54], [2, 4, 1, 0.5], [3, 5, 2, 0.58], [6, 7, 2, 0.56], [8, 5, 2, 0.52], [11, 4, 3, 0.5]],
      [[0, 7, 2, 0.56], [2, 5, 2, 0.52], [4, 4, 2, 0.5], [6, 2, 2, 0.52], [9, 3, 3, 0.5]],
      [[0, 0, 1, 0.5], [2, 2, 1, 0.52], [4, 5, 2, 0.56], [6, 6, 2, 0.54], [8, 4, 4, 0.52]],
    ],
    sparkle: 0.52,
  },

  // 16. Clock tower square — Bb Major charming storybook 3/4 music box, bells & gentle clockwork tick
  square: {
    kind: "square",
    root: 70, // Bb4
    scale: MAJOR,
    bpm: 80,
    stepsPerBar: 6,
    chords: [
      { bass: 0, notes: [0, 4, 7, 11] },
      { bass: -5, notes: [-5, 0, 4, 7] },
      { bass: -3, notes: [-3, 0, 4, 7] },
      { bass: 5, notes: [0, 5, 9, 12] },
    ],
    lead: "musicbox",
    accompInst: "bells",
    accomp: "ticktock",
    pad: "warm",
    bass: "pizzicato",
    perc: "clockTick",
    reverbWet: 0.36,
    motifs: [
      [[0, 4, 2, 0.56], [2, 2, 1, 0.5], [3, 0, 2, 0.52], [5, 2, 1, 0.48], [6, 4, 2, 0.56], [8, 5, 1, 0.52], [9, 4, 3, 0.54]],
      [[0, 7, 2, 0.56], [2, 5, 1, 0.5], [3, 4, 2, 0.54], [5, 2, 1, 0.48], [6, 3, 3, 0.52], [9, 2, 3, 0.5]],
      [[0, 2, 1, 0.5], [1, 3, 1, 0.52], [2, 4, 2, 0.56], [4, 2, 2, 0.5], [6, 0, 4, 0.52]],
    ],
    sparkle: 0.42,
  },

  // 17. Sakura hill — Eb Major tender anime spring 3/4 piano, fluttering harp & warm strings
  sakura: {
    kind: "sakura",
    root: 63, // Eb4
    scale: MAJOR,
    bpm: 74,
    stepsPerBar: 6,
    chords: [
      { bass: 5, notes: [0, 5, 9, 12] },
      { bass: 7, notes: [2, 7, 11, 14] },
      { bass: 4, notes: [4, 7, 11, 14] },
      { bass: -3, notes: [-3, 0, 4, 7] },
    ],
    lead: "piano",
    accompInst: "harp",
    accomp: "arpeggio",
    pad: "strings",
    bass: "softSine",
    perc: "none",
    reverbWet: 0.44,
    motifs: [
      [[0, 4, 2, 0.58], [2, 5, 2, 0.56], [4, 7, 2, 0.6], [6, 6, 3, 0.56], [9, 4, 3, 0.52]],
      [[0, 2, 2, 0.54], [2, 4, 2, 0.58], [4, 5, 2, 0.56], [6, 4, 2, 0.52], [8, 2, 4, 0.5]],
      [[0, 7, 2, 0.58], [2, 6, 1, 0.52], [3, 4, 2, 0.56], [5, 2, 1, 0.48], [6, 4, 4, 0.54]],
    ],
    sparkle: 0.45,
  },

  // 18. Seaside town — G Major breezy coastal 6/8 anime town (accordion, piano & bouncy pizzicato)
  seaside: {
    kind: "seaside",
    root: 67, // G4
    scale: MAJOR,
    bpm: 86,
    stepsPerBar: 6,
    chords: [
      { bass: 0, notes: [0, 4, 7, 12] },
      { bass: 2, notes: [2, 5, 9, 12] },
      { bass: 4, notes: [4, 7, 11, 14] },
      { bass: 5, notes: [0, 5, 9, 12] },
    ],
    lead: "accordion",
    accompInst: "piano",
    accomp: "waltz",
    pad: "airy",
    bass: "pizzicato",
    perc: "shaker",
    reverbWet: 0.32,
    motifs: [
      [[0, 4, 2, 0.58], [2, 5, 1, 0.54], [3, 4, 2, 0.56], [5, 2, 1, 0.5], [6, 4, 2, 0.58], [8, 7, 4, 0.6]],
      [[0, 7, 2, 0.58], [2, 5, 2, 0.54], [4, 4, 2, 0.54], [6, 2, 3, 0.52], [9, 4, 3, 0.56]],
      [[0, 0, 1, 0.52], [1, 2, 1, 0.54], [2, 4, 2, 0.58], [4, 5, 2, 0.56], [6, 4, 4, 0.54]],
    ],
    sparkle: 0.3,
  },

  // 19. City rooftops — F Minor 9 chill anime lo-fi Rhodes electric piano, warm sub & brushed groove
  rooftops: {
    kind: "rooftops",
    root: 65, // F4
    scale: MINOR,
    bpm: 74,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 3, 7, 10, 14] },
      { bass: -4, notes: [-4, 0, 3, 7, 10] },
      { bass: -2, notes: [-2, 2, 5, 10, 14] },
      { bass: -5, notes: [-5, 0, 3, 7, 10] },
    ],
    lead: "rhodes",
    accompInst: "rhodes",
    accomp: "lofiChords",
    pad: "warm",
    bass: "warmSub",
    perc: "lofiBrush",
    reverbWet: 0.34,
    motifs: [
      [[0, 4, 2, 0.54], [2, 3, 1, 0.48], [3, 2, 3, 0.56], [6, 0, 2, 0.5], [8, 2, 2, 0.52], [10, 3, 2, 0.54], [12, 4, 3, 0.56]],
      [[1, 6, 2, 0.54], [3, 4, 2, 0.52], [5, 3, 3, 0.56], [9, 2, 3, 0.5], [12, 0, 3, 0.52]],
      [[0, 2, 3, 0.52], [3, 4, 2, 0.56], [6, 5, 2, 0.54], [8, 4, 4, 0.52]],
    ],
    sparkle: 0.25,
  },

  // 20. Shrine path — E Hirajoshi / Yo sacred temple bells, koto & breathy shakuhachi
  shrine: {
    kind: "shrine",
    root: 64, // E4
    scale: HIRAJOSHI,
    bpm: 58,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 2, 7, 12] },
      { bass: -4, notes: [-4, 0, 3, 7] },
      { bass: -5, notes: [-5, 0, 2, 7] },
      { bass: 0, notes: [0, 3, 7, 12] },
    ],
    lead: "bells",
    accompInst: "koto",
    accomp: "drone",
    pad: "deep",
    bass: "drone",
    perc: "woodblock",
    reverbWet: 0.5,
    motifs: [
      [[0, 0, 4, 0.54], [4, 2, 2, 0.5], [6, 3, 2, 0.54], [8, 4, 4, 0.56], [12, 3, 4, 0.48]],
      [[0, 3, 3, 0.54], [4, 2, 2, 0.5], [6, 1, 2, 0.48], [8, 0, 6, 0.54]],
      [[0, 5, 4, 0.54], [5, 3, 3, 0.5], [9, 2, 3, 0.48], [12, 0, 4, 0.52]],
    ],
    sparkle: 0.35,
  },

  // 21. Summer meadow — A Major bright cheerful pastoral ocarina, sunlit harp & bouncy pizzicato
  meadow: {
    kind: "meadow",
    root: 69, // A4
    scale: MAJOR,
    bpm: 88,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 4, 7, 14] },
      { bass: 5, notes: [0, 5, 9, 12] },
      { bass: 7, notes: [2, 7, 11, 14] },
      { bass: 0, notes: [0, 4, 7, 11] },
    ],
    lead: "ocarina",
    accompInst: "harp",
    accomp: "strum",
    pad: "airy",
    bass: "pizzicato",
    perc: "shaker",
    reverbWet: 0.32,
    motifs: [
      [[0, 0, 1, 0.56], [1, 2, 1, 0.54], [2, 4, 2, 0.58], [4, 5, 2, 0.56], [6, 4, 2, 0.54], [8, 2, 2, 0.52], [10, 4, 2, 0.56], [12, 2, 3, 0.52]],
      [[0, 4, 2, 0.58], [2, 5, 1, 0.54], [3, 7, 2, 0.6], [5, 5, 1, 0.52], [6, 4, 2, 0.56], [8, 2, 4, 0.54]],
      [[0, 2, 2, 0.54], [2, 3, 1, 0.5], [3, 4, 2, 0.56], [6, 2, 2, 0.52], [8, 0, 4, 0.54]],
    ],
    sparkle: 0.32,
  },

  // 22. Snowy village — C Major cozy 3/4 winter lullaby, sparkling music box, celesta & warm pad
  snow: {
    kind: "snow",
    root: 60, // C4
    scale: MAJOR,
    bpm: 64,
    stepsPerBar: 6,
    chords: [
      { bass: 0, notes: [0, 4, 7, 14] },
      { bass: -3, notes: [-3, 0, 4, 7] },
      { bass: 5, notes: [0, 5, 9, 12] },
      { bass: 7, notes: [2, 5, 7, 14] },
    ],
    lead: "musicbox",
    accompInst: "celesta",
    accomp: "waltz",
    pad: "warm",
    bass: "softSine",
    perc: "windChime",
    reverbWet: 0.46,
    motifs: [
      [[0, 4, 2, 0.54], [2, 2, 1, 0.48], [3, 4, 2, 0.54], [5, 5, 1, 0.5], [6, 4, 3, 0.52], [9, 2, 3, 0.48]],
      [[0, 7, 2, 0.54], [2, 5, 2, 0.5], [4, 4, 2, 0.52], [6, 2, 3, 0.5], [9, 0, 3, 0.48]],
      [[0, 2, 2, 0.5], [2, 4, 2, 0.54], [4, 5, 2, 0.52], [6, 7, 4, 0.54]],
    ],
    sparkle: 0.5,
  },

  // 23. Floating isles — F# Lydian soaring sky-castle 6/8 harp, celesta & airy strings
  isles: {
    kind: "isles",
    root: 66, // F#4
    scale: LYDIAN,
    bpm: 68,
    stepsPerBar: 6,
    chords: [
      { bass: 0, notes: [0, 4, 7, 11, 14] },
      { bass: 2, notes: [2, 6, 9, 14] },
      { bass: 4, notes: [4, 7, 11, 14] },
      { bass: -3, notes: [-3, 0, 4, 11] },
    ],
    lead: "harp",
    accompInst: "celesta",
    accomp: "shimmer",
    pad: "airy",
    bass: "softSine",
    perc: "none",
    reverbWet: 0.54,
    motifs: [
      [[0, 0, 2, 0.54], [2, 4, 2, 0.58], [4, 6, 2, 0.56], [6, 7, 3, 0.6], [9, 6, 2, 0.52], [11, 4, 1, 0.48]],
      [[0, 4, 2, 0.56], [2, 6, 2, 0.58], [4, 8, 2, 0.6], [6, 7, 3, 0.56], [9, 4, 3, 0.52]],
      [[0, 2, 2, 0.52], [2, 3, 1, 0.5], [3, 4, 3, 0.56], [6, 6, 3, 0.56], [9, 7, 3, 0.54]],
    ],
    sparkle: 0.58,
  },

  // 24. Maple valley — D Minor 9 bittersweet golden autumn piano, mellow flute & warm woodblock
  autumn: {
    kind: "autumn",
    root: 62, // D4
    scale: MINOR,
    bpm: 68,
    stepsPerBar: 8,
    chords: [
      { bass: 0, notes: [0, 3, 7, 14] },
      { bass: -2, notes: [-2, 2, 5, 10] },
      { bass: -4, notes: [-4, 0, 3, 7] },
      { bass: -5, notes: [-5, 0, 2, 7] },
    ],
    lead: "piano",
    accompInst: "flute",
    accomp: "arpeggio",
    pad: "strings",
    bass: "softSine",
    perc: "woodblock",
    reverbWet: 0.4,
    motifs: [
      [[0, 4, 3, 0.56], [3, 3, 1, 0.5], [4, 2, 2, 0.54], [6, 1, 2, 0.5], [8, 0, 4, 0.56], [13, 2, 3, 0.5]],
      [[0, 2, 2, 0.52], [2, 4, 2, 0.56], [4, 5, 3, 0.58], [7, 4, 1, 0.5], [8, 3, 3, 0.52], [12, 2, 4, 0.5]],
      [[0, 7, 2, 0.56], [2, 5, 2, 0.54], [4, 4, 2, 0.52], [6, 2, 2, 0.5], [8, 0, 5, 0.54]],
    ],
    sparkle: 0.32,
  },
};

const NEW_PLACE_SCORES: Record<string, string> = {
  laundry: "isles",
  post: "seaside",
  glass: "jungle",
  books: "snow",
  pear: "meadow",
  ferry: "lake",
};

export function getScoreForPlace(kind: string): SceneScore {
  const mapped = NEW_PLACE_SCORES[kind];
  if (mapped && SCENE_SCORES[mapped]) return { ...SCENE_SCORES[mapped], kind };
  return SCENE_SCORES[kind] ?? SCENE_SCORES.sakura;
}

function scaleMidi(root: number, scale: readonly number[], degree: number): number {
  const len = scale.length;
  const oct = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  return root + oct * 12 + scale[idx];
}

function hourProfile(hour: Hour): { tempoMul: number; warmth: number; night: boolean; golden: boolean } {
  switch (hour) {
    case "midnight":
    case "night":
    case "predawn":
      return { tempoMul: 0.87, warmth: 0.72, night: true, golden: false };
    case "evening":
    case "moonrise":
    case "bluehour":
    case "dusk":
      return { tempoMul: 0.92, warmth: 0.8, night: true, golden: false };
    case "golden":
    case "sunset":
    case "violet":
    case "dawn":
    case "sunrise":
      return { tempoMul: 0.96, warmth: 0.92, night: false, golden: true };
    default:
      return { tempoMul: 1.0, warmth: 1.05, night: false, golden: false };
  }
}

function weatherProfile(weather: Weather): { warmthMul: number; reverbAdd: number; densityMul: number; aurora: boolean } {
  switch (weather) {
    case "storm":
      return { warmthMul: 0.78, reverbAdd: 0.08, densityMul: 0.8, aurora: false };
    case "rain":
    case "drizzle":
      return { warmthMul: 0.84, reverbAdd: 0.08, densityMul: 0.9, aurora: false };
    case "fog":
    case "mist":
      return { warmthMul: 0.82, reverbAdd: 0.1, densityMul: 0.82, aurora: false };
    case "snow":
      return { warmthMul: 0.9, reverbAdd: 0.1, densityMul: 0.88, aurora: false };
    case "aurora":
      return { warmthMul: 1.02, reverbAdd: 0.12, densityMul: 0.95, aurora: true };
    default:
      return { warmthMul: 1.0, reverbAdd: 0, densityMul: 1.0, aurora: false };
  }
}

export class SoundtrackEngine {
  private score: SceneScore = SCENE_SCORES.sakura;
  private hour: Hour = "day";
  private weather: Weather = "fair";
  private sceneBus: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private stepInCycle = 0;
  private barIndex = 0;
  private motifIndex = 0;
  private phraseRest = false;
  private rngState = 0x1a2b3c4d;

  constructor(private core: SoundCore) {}

  private nextRand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  /** Set or crossfade to a new scene's soundtrack. */
  setScene(scene: SceneSpec) {
    const nextScore = getScoreForPlace(scene.kind);
    const placeChanged = nextScore.kind !== this.score.kind || !this.sceneBus;
    this.score = nextScore;
    this.hour = scene.hour;
    this.weather = scene.weather;

    const wx = weatherProfile(scene.weather);
    this.core.setReverbWet(nextScore.reverbWet + wx.reverbAdd);

    if (placeChanged) {
      this.rngState = (scene.seed ^ 0x51f15e) >>> 0 || 1;
      this.stepInCycle = 0;
      this.barIndex = 0;
      this.motifIndex = 0;
      this.phraseRest = false;
      this.crossfadeSceneBus();
      if (this.core.context) {
        this.nextStepTime = this.core.context.currentTime + 0.08;
      }
    }
    this.syncScheduler();
  }

  /** Called whenever active/music state or AudioContext readiness changes. */
  syncScheduler() {
    const shouldRun = this.core.isActive && this.core.isMusicOn && this.core.isRunning;
    if (shouldRun && !this.timer) {
      if (!this.sceneBus) this.crossfadeSceneBus();
      const ctx = this.core.context!;
      this.nextStepTime = ctx.currentTime + 0.08;
      this.timer = setInterval(() => this.schedule(), 75);
      this.schedule();
    } else if (!shouldRun && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  destroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.sceneBus = null;
  }

  private crossfadeSceneBus() {
    const ctx = this.core.context;
    const dest = this.core.musicOutput;
    if (!ctx || !dest) return;
    const now = ctx.currentTime;

    const old = this.sceneBus;
    if (old) {
      rampParam(old.gain, 0, now, 1.0);
      setTimeout(() => {
        try {
          old.disconnect();
        } catch {
          // Already disconnected.
        }
      }, 1250);
    }

    const fresh = ctx.createGain();
    fresh.gain.setValueAtTime(0.0001, now);
    fresh.gain.linearRampToValueAtTime(1, now + 1.15);
    fresh.connect(dest);
    this.sceneBus = fresh;
  }

  private schedule() {
    const ctx = this.core.context;
    if (!ctx || !this.sceneBus || !this.core.isActive || !this.core.isMusicOn) return;
    if (ctx.state !== "running") return;

    const now = ctx.currentTime;
    // Recover cleanly if the tab/app paused for a moment.
    if (this.nextStepTime < now - 0.35) {
      this.nextStepTime = now + 0.06;
    }

    const lookahead = 0.22;
    const score = this.score;
    const hp = hourProfile(this.hour);
    const wp = weatherProfile(this.weather);
    const bpm = score.bpm * hp.tempoMul;
    const stepSec = 60 / bpm / 2; // Eighth-note grid
    const warmth = clamp(hp.warmth * wp.warmthMul, 0.55, 1.15);

    while (this.nextStepTime < now + lookahead) {
      this.scheduleStep(this.nextStepTime, stepSec, warmth, hp, wp);
      this.nextStepTime += stepSec;
      this.stepInCycle++;
      if (this.stepInCycle >= score.stepsPerBar) {
        this.stepInCycle = 0;
        this.barIndex++;
        if (this.barIndex % 2 === 0) {
          // Choose next melodic phrase with natural breathing space between phrases.
          const r = this.nextRand();
          this.phraseRest = r < 0.2;
          if (!this.phraseRest) {
            this.motifIndex = (this.motifIndex + 1 + (r > 0.72 ? 1 : 0)) % score.motifs.length;
          }
        }
      }
    }
  }

  private scheduleStep(
    t: number,
    stepSec: number,
    warmth: number,
    hp: ReturnType<typeof hourProfile>,
    wp: ReturnType<typeof weatherProfile>,
  ) {
    const bus = this.sceneBus;
    if (!bus) return;
    const s = this.score;
    const step = this.stepInCycle;
    const stepsPerBar = s.stepsPerBar;
    const chordIdx = this.barIndex % s.chords.length;
    const chord = s.chords[chordIdx];
    const barDur = stepsPerBar * stepSec;
    const rootShift = hp.night && s.root > 64 ? -12 : 0;
    const baseRoot = s.root + rootShift;

    // 1. Pad & Bass on bar downbeats (folded cleanly into warm speaker-friendly registers)
    const foldMidi = (midi: number, lo: number, hi: number) => {
      let m = midi;
      while (m < lo) m += 12;
      while (m > hi) m -= 12;
      return m;
    };
    if (step === 0) {
      const padFreqs = chord.notes.slice(0, 4).map((n) => mtof(foldMidi(baseRoot - 12 + n, 48, 76)));
      const padVel = hp.night ? 0.56 : hp.golden ? 0.62 : 0.48;
      this.core.playPad(padFreqs, t, barDur * 0.96, padVel, bus, s.pad, warmth);

      const bassMidi = foldMidi(baseRoot - 24 + chord.bass, 36, 55);
      this.core.playBass(mtof(bassMidi), t, barDur * (s.bass === "pizzicato" ? 0.35 : 0.9), 0.62, bus, s.bass);
    } else if (s.bass === "pizzicato" && ((stepsPerBar === 8 && step === 4) || (stepsPerBar === 6 && step === 3))) {
      const fifth = chord.notes.length > 2 ? chord.notes[2] : 7;
      const bassMidi = foldMidi(baseRoot - 24 + fifth, 38, 57);
      this.core.playBass(mtof(bassMidi), t, stepSec * 1.5, 0.44, bus, "pizzicato");
    }

    // 2. Accompaniment layer tailored to `s.accomp`
    this.scheduleAccomp(t, step, stepSec, chord, baseRoot, warmth, bus, wp.densityMul);

    // 3. Lead motif melody (2-bar phrasing with expressive variation and breathing room)
    if (!this.phraseRest) {
      const phraseStep = (this.barIndex % 2) * stepsPerBar + step;
      const motif = s.motifs[this.motifIndex % s.motifs.length];
      for (const [mStep, deg, durSteps, vel] of motif) {
        if (mStep !== phraseStep) continue;
        // Subtle generative variation on repeat cycles: occasional grace octave or passing neighbor.
        let adjDeg = deg;
        const cycle = Math.floor(this.barIndex / 4);
        if (cycle % 3 === 2 && mStep >= stepsPerBar && this.nextRand() < 0.3) {
          adjDeg += this.nextRand() < 0.5 ? 1 : -1;
        }
        const midi = scaleMidi(baseRoot + (hp.night && s.lead === "musicbox" ? 12 : 0), s.scale, adjDeg);
        const leadInst: LeadInstrument = hp.night && (s.lead === "accordion" || s.lead === "shamisen") && this.nextRand() < 0.35
          ? s.accompInst
          : s.lead;
        const pan = ((adjDeg % 5) - 2) * 0.08;
        const humanize = (this.nextRand() - 0.5) * 0.012;
        this.core.playLead(
          leadInst,
          mtof(midi),
          t + Math.max(0, humanize),
          durSteps * stepSec * 0.94,
          vel * (hp.night ? 0.84 : 0.94),
          pan,
          bus,
          warmth,
        );
      }
    }

    // 4. Gentle scene percussion
    if (s.perc !== "none") {
      this.schedulePerc(t, step, stepsPerBar, bus, hp.night ? 0.62 : 0.85);
    }

    // 5. High crystalline shimmer (aurora / night / scene sparkle)
    const sparkleChance = (s.sparkle ?? 0.2) * (wp.aurora ? 1.8 : hp.night ? 1.25 : 0.85);
    if ((step === 0 || step === stepsPerBar - 2) && this.nextRand() < sparkleChance * 0.45) {
      const deg = Math.floor(this.nextRand() * s.scale.length);
      const hiMidi = scaleMidi(baseRoot + 12, s.scale, deg);
      const spInst: LeadInstrument = wp.aurora ? "glass" : s.accompInst === "harp" ? "harp" : "celesta";
      const pan = (this.nextRand() - 0.5) * 0.7;
      this.core.playLead(spInst, mtof(hiMidi), t + 0.03, stepSec * 2.5, 0.24, pan, bus, warmth);
    }
  }

  private scheduleAccomp(
    t: number,
    step: number,
    stepSec: number,
    chord: ChordVoicing,
    baseRoot: number,
    warmth: number,
    bus: GainNode,
    densityMul: number,
  ) {
    const s = this.score;
    const notes = chord.notes;
    if (!notes.length) return;

    switch (s.accomp) {
      case "arpeggio": {
        const idx = step % notes.length;
        const oct = step >= notes.length ? 12 : 0;
        const midi = baseRoot - 12 + notes[idx] + oct;
        const pan = (idx / Math.max(1, notes.length - 1) - 0.5) * 0.42;
        this.core.playLead(s.accompInst, mtof(midi), t, stepSec * 1.9, 0.34 * densityMul, pan, bus, warmth);
        break;
      }
      case "waltz": {
        // Classic 3/4 oom-pah-pah (step 0 bass, steps 2 & 4 gentle upper chord).
        if (step === 2 || step === 4) {
          const slice = notes.slice(1, 4);
          slice.forEach((n, i) => {
            this.core.playLead(
              s.accompInst,
              mtof(baseRoot - 12 + n),
              t + i * 0.015,
              stepSec * 1.4,
              0.24 * densityMul,
              (i - 1) * 0.16,
              bus,
              warmth,
            );
          });
        }
        break;
      }
      case "lofiChords": {
        // Warm Rhodes chord stabs on beat 1 and syncopated "and" of 3.
        if (step === 0 || step === 5) {
          const vel = step === 0 ? 0.34 : 0.22;
          notes.slice(0, 4).forEach((n, i) => {
            this.core.playLead(
              "rhodes",
              mtof(baseRoot - 12 + n),
              t + i * 0.022,
              stepSec * (step === 0 ? 3.8 : 2.4),
              vel * densityMul,
              (i - 1.5) * 0.14,
              bus,
              warmth,
            );
          });
        }
        break;
      }
      case "plucks": {
        if (step === 0 || step === 3 || step === 6) {
          const n = notes[(step + this.barIndex) % notes.length];
          this.core.playLead(
            s.accompInst,
            mtof(baseRoot - 12 + n + (step === 6 ? 12 : 0)),
            t,
            stepSec * 2.2,
            0.34 * densityMul,
            step === 3 ? -0.24 : 0.22,
            bus,
            warmth,
          );
        }
        break;
      }
      case "strum": {
        if (step === 0 || step === 4 || (s.stepsPerBar === 8 && step === 6)) {
          const count = step === 0 ? 3 : 2;
          const vel = step === 0 ? 0.3 : 0.22;
          for (let i = 0; i < Math.min(count, notes.length); i++) {
            this.core.playLead(
              s.accompInst,
              mtof(baseRoot - 12 + notes[i]),
              t + i * 0.028,
              stepSec * 2.1,
              vel * densityMul,
              (i - 1) * 0.15,
              bus,
              warmth,
            );
          }
        }
        break;
      }
      case "swells": {
        if (step === 0) {
          notes.slice(0, 3).forEach((n, i) => {
            this.core.playLead(
              s.accompInst,
              mtof(baseRoot - 12 + n),
              t + i * 0.04,
              stepSec * (s.stepsPerBar - 0.5),
              0.24 * densityMul,
              (i - 1) * 0.22,
              bus,
              warmth,
            );
          });
        }
        break;
      }
      case "drone": {
        if (step === 0 || step === 4) {
          const n = notes[step === 0 ? 0 : Math.min(2, notes.length - 1)];
          this.core.playLead(
            s.accompInst,
            mtof(baseRoot - 12 + n),
            t,
            stepSec * 3.2,
            0.26 * densityMul,
            step === 0 ? -0.18 : 0.18,
            bus,
            warmth,
          );
        }
        break;
      }
      case "ticktock": {
        if (step % 2 === 0) {
          const n = notes[(step / 2) % notes.length];
          this.core.playLead(
            s.accompInst,
            mtof(baseRoot + n),
            t,
            stepSec * 1.4,
            0.22 * densityMul,
            step === 0 ? -0.2 : 0.2,
            bus,
            warmth,
          );
        }
        break;
      }
      case "shimmer": {
        if (step % 2 === 0 && this.nextRand() < 0.72 * densityMul) {
          const n = notes[(step + this.barIndex) % notes.length];
          const pan = (this.nextRand() - 0.5) * 0.55;
          this.core.playLead(s.accompInst, mtof(baseRoot + n), t, stepSec * 3.0, 0.25, pan, bus, warmth);
        }
        break;
      }
    }
  }

  private schedulePerc(t: number, step: number, stepsPerBar: 6 | 8, bus: GainNode, vel: number) {
    const p = this.score.perc;
    switch (p) {
      case "woodblock":
        if (step === 0 || (stepsPerBar === 8 && step === 5)) {
          this.core.playPerc("woodblock", t, step === 0, vel * 0.42, bus);
        }
        break;
      case "clockTick":
        if (step % 2 === 0) {
          this.core.playPerc("clockTick", t, step === 0, vel * 0.36, bus);
        }
        break;
      case "lofiBrush":
        if (step === 0 || step === 4 || step === 2 || step === 6) {
          this.core.playPerc("lofiBrush", t, step === 0 || step === 4, vel * 0.48, bus);
        }
        break;
      case "railPulse":
        // Gentle "da-dum, da-dum" countryside rail pulse.
        if (step === 0 || step === 1 || step === 4 || step === 5) {
          this.core.playPerc("railPulse", t, step === 0 || step === 4, vel * 0.38, bus);
        }
        break;
      case "taiko":
        if (step === 0 || step === 3 || step === 4 || step === 6) {
          this.core.playPerc("taiko", t, step === 0 || step === 4, vel * 0.48, bus);
        }
        break;
      case "handDrum":
        if (step === 0 || step === 3 || step === 6) {
          this.core.playPerc("handDrum", t, step === 0, vel * 0.42, bus);
        }
        break;
      case "shaker":
        if (step % 2 === 0) {
          this.core.playPerc("shaker", t, step === 0, vel * 0.32, bus);
        }
        break;
      case "kalimbaTap":
        if (step === 0 || step === 3 || step === 5) {
          this.core.playPerc("kalimbaTap", t, step === 0, vel * 0.36, bus);
        }
        break;
      case "windChime":
        if (step === 0 && this.barIndex % 2 === 0 && this.nextRand() < 0.6) {
          this.core.playPerc("windChime", t, true, vel * 0.35, bus);
        }
        break;
    }
  }
}
