// Procedural Web Audio sound effects and ambient weather/scene soundscapes
// for Daydream: every species, spot, ambient creature, weather event, gesture,
// and surprise has its own calm, tactile, stereo-placed voice.

import { type SoundCore, clamp, mtof, panFromNorm, rampParam } from "./sound-core";
import type { Hour, LifeKind, Scene, SpotKind, Weather } from "./world";

export type VoiceMood =
  | "tap"
  | "speak"
  | "happy"
  | "alert"
  | "sleep"
  | "wake"
  | "chat"
  | "eat"
  | "dance"
  | "evolve";

export type LifeSoundKind = LifeKind | "birds" | "perched";

type VoiceStyle =
  | "squish"
  | "yip"
  | "pluck"
  | "chime"
  | "ghost"
  | "chirp"
  | "voice"
  | "wood"
  | "ribbit"
  | "zap"
  | "bubble"
  | "mew"
  | "purr"
  | "teapot"
  | "buzz"
  | "whale"
  | "stone"
  | "owl";

type SpeciesVoice = {
  hz: number;
  style: VoiceStyle;
  bright: number;
};

/** Distinct voice signature for all 36 Daydream walker species plus visiting Fig and Crumb. */
export const SPECIES_VOICES: Record<string, SpeciesVoice> = {
  mochi: { hz: 420, style: "squish", bright: 0.8 },
  kit: { hz: 680, style: "yip", bright: 1.0 },
  sprout: { hz: 540, style: "pluck", bright: 0.9 },
  puff: { hz: 760, style: "chime", bright: 0.85 },
  bun: { hz: 820, style: "chirp", bright: 1.0 },
  boo: { hz: 460, style: "ghost", bright: 0.7 },
  pengu: { hz: 590, style: "chirp", bright: 0.95 },
  drake: { hz: 360, style: "yip", bright: 0.85 },
  girl: { hz: 520, style: "voice", bright: 1.0 },
  boy: { hz: 390, style: "voice", bright: 0.92 },
  tanu: { hz: 340, style: "wood", bright: 0.85 },
  lumi: { hz: 880, style: "chime", bright: 1.05 },
  snug: { hz: 270, style: "purr", bright: 0.7 },
  kero: { hz: 295, style: "ribbit", bright: 0.9 },
  sage: { hz: 350, style: "owl", bright: 0.75 },
  bolt: { hz: 720, style: "zap", bright: 1.1 },
  jelly: { hz: 510, style: "bubble", bright: 0.85 },
  neko: { hz: 620, style: "mew", bright: 0.95 },
  shroom: { hz: 400, style: "squish", bright: 0.8 },
  twinkle: { hz: 980, style: "chime", bright: 1.1 },
  otter: { hz: 560, style: "bubble", bright: 0.95 },
  kuma: { hz: 235, style: "wood", bright: 0.72 },
  yeti: { hz: 195, style: "purr", bright: 0.65 },
  golem: { hz: 180, style: "stone", bright: 0.75 },
  teapot: { hz: 640, style: "teapot", bright: 0.95 },
  akari: { hz: 780, style: "chime", bright: 0.9 },
  bumble: { hz: 460, style: "buzz", bright: 0.9 },
  calf: { hz: 260, style: "whale", bright: 0.8 },
  painter: { hz: 455, style: "voice", bright: 0.95 },
  granny: { hz: 335, style: "voice", bright: 0.8 },
  peg: { hz: 610, style: "pluck", bright: 0.92 },
  clack: { hz: 490, style: "wood", bright: 0.95 },
  basil: { hz: 280, style: "purr", bright: 0.75 },
  nib: { hz: 710, style: "yip", bright: 0.96 },
  pippin: { hz: 840, style: "chirp", bright: 1.02 },
  skim: { hz: 740, style: "chime", bright: 0.98 },
  fig: { hz: 470, style: "voice", bright: 0.94 },
  crumb: { hz: 660, style: "chirp", bright: 1.02 },
};

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];

/** Continuous soft ambient layers (rain, wind, water/surf/falls) tied to sound effects toggle. */
class AmbientBed {
  private started = false;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private waterFilter: BiquadFilterNode | null = null;
  private waterLfoGain: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];

  private targetRain = 0;
  private targetWind = 0;
  private targetWindFreq = 420;
  private targetWater = 0;
  private targetWaterFreq = 600;
  private targetWaterWave = 0;

  constructor(private core: SoundCore) {}

  ensureStarted() {
    if (this.started) return;
    const ctx = this.core.context;
    const dest = this.core.ambientOutput;
    const pink = this.core.pinkNoise;
    const brown = this.core.brownNoise;
    if (!ctx || !dest || !pink || !brown) return;

    this.started = true;

    // 1. Rain / drizzle / shower layer
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = pink;
    rainSrc.loop = true;
    const rainHP = ctx.createBiquadFilter();
    rainHP.type = "highpass";
    rainHP.frequency.value = 650;
    const rainLP = ctx.createBiquadFilter();
    rainLP.type = "lowpass";
    rainLP.frequency.value = 3400;
    const rainG = ctx.createGain();
    rainG.gain.value = 0;
    rainSrc.connect(rainHP);
    rainHP.connect(rainLP);
    rainLP.connect(rainG);
    rainG.connect(dest);
    rainSrc.start();

    // 2. Wind / breeze / gust layer
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pink;
    windSrc.loop = true;
    const windBP = ctx.createBiquadFilter();
    windBP.type = "bandpass";
    windBP.frequency.value = 420;
    windBP.Q.value = 2.6;
    const windG = ctx.createGain();
    windG.gain.value = 0;
    windSrc.connect(windBP);
    windBP.connect(windG);
    windG.connect(dest);
    windSrc.start();

    // 3. Water / ocean surf / waterfall / hot-spring stream layer
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = brown;
    waterSrc.loop = true;
    const waterLP = ctx.createBiquadFilter();
    waterLP.type = "lowpass";
    waterLP.frequency.value = 620;
    const waterG = ctx.createGain();
    waterG.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0;
    lfo.connect(lfoG);
    lfoG.connect(waterG.gain);
    waterSrc.connect(waterLP);
    waterLP.connect(waterG);
    waterG.connect(dest);
    waterSrc.start();
    lfo.start();

    this.rainGain = rainG;
    this.rainFilter = rainLP;
    this.windGain = windG;
    this.windFilter = windBP;
    this.waterGain = waterG;
    this.waterFilter = waterLP;
    this.waterLfoGain = lfoG;
    this.sources = [rainSrc, windSrc, waterSrc, lfo];
    this.apply(0.8);
  }

  update(scene: Pick<Scene, "kind" | "weather" | "climate" | "wind" | "u" | "wx" | "water">, showering: boolean, cloudRain: boolean, gust: number) {
    const p = scene.wx.precip;
    let rain = p === "storm" ? 0.56 : p === "rain" ? 0.42 : p === "drizzle" ? 0.24 : 0;
    if (showering) rain = Math.max(rain, 0.26);
    if (cloudRain) rain = Math.max(rain, 0.17);
    this.targetRain = rain;

    const absWind = Math.abs(scene.wind / Math.max(0.5, scene.u));
    const absGust = Math.abs(gust / Math.max(0.5, scene.u));
    const baseWind =
      scene.weather === "windy"
        ? 0.28
        : scene.weather === "storm"
          ? 0.24
          : scene.weather === "snow"
            ? 0.11
            : scene.climate === "sky" || scene.kind === "canyon" || scene.kind === "rooftops"
              ? 0.1
              : absWind > 8
                ? 0.14
                : 0.04;
    this.targetWind = clamp(baseWind + absGust * 0.014, 0, 0.46);
    this.targetWindFreq = clamp(320 + absWind * 14 + absGust * 22, 260, 1250);

    // Water ambiance tailored by scene kind
    const kind = scene.kind;
    if (kind === "beach" || kind === "seaside") {
      this.targetWater = 0.26;
      this.targetWaterFreq = 680;
      this.targetWaterWave = 0.09;
    } else if (kind === "post") {
      this.targetWater = 0.22;
      this.targetWaterFreq = 640;
      this.targetWaterWave = 0.08;
    } else if (kind === "jungle") {
      this.targetWater = 0.24;
      this.targetWaterFreq = 1300;
      this.targetWaterWave = 0.02;
    } else if (kind === "onsen" || kind === "canal" || kind === "lake" || kind === "garden" || scene.water) {
      this.targetWater = 0.14;
      this.targetWaterFreq = 560;
      this.targetWaterWave = 0.03;
    } else {
      this.targetWater = 0;
      this.targetWaterWave = 0;
    }

    this.apply(0.9);
  }

  setGust(gustNorm: number) {
    const g = clamp(Math.abs(gustNorm), 0, 1);
    const ctx = this.core.context;
    if (!ctx || !this.windGain || !this.windFilter) return;
    const now = ctx.currentTime;
    rampParam(this.windGain.gain, clamp(this.targetWind + g * 0.26, 0, 0.52), now, 0.18);
    rampParam(this.windFilter.frequency, clamp(this.targetWindFreq + g * 480, 260, 1450), now, 0.18);
  }

  private apply(sec: number) {
    const ctx = this.core.context;
    if (!ctx || !this.started) return;
    const now = ctx.currentTime;
    if (this.rainGain) rampParam(this.rainGain.gain, this.targetRain, now, sec);
    if (this.rainFilter) rampParam(this.rainFilter.frequency, this.targetRain > 0.45 ? 4200 : 2800, now, sec);
    if (this.windGain) rampParam(this.windGain.gain, this.targetWind, now, sec);
    if (this.windFilter) rampParam(this.windFilter.frequency, this.targetWindFreq, now, sec);
    if (this.waterGain) rampParam(this.waterGain.gain, this.targetWater, now, sec);
    if (this.waterFilter) rampParam(this.waterFilter.frequency, this.targetWaterFreq, now, sec);
    if (this.waterLfoGain) rampParam(this.waterLfoGain.gain, this.targetWaterWave, now, sec);
  }

  destroy() {
    for (const s of this.sources) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // Already stopped.
      }
    }
    this.sources = [];
    this.started = false;
    this.rainGain = null;
    this.windGain = null;
    this.waterGain = null;
    this.rainFilter = null;
    this.windFilter = null;
    this.waterFilter = null;
    this.waterLfoGain = null;
  }
}

export class SoundFxEngine {
  readonly ambient: AmbientBed;

  constructor(private core: SoundCore) {
    this.ambient = new AmbientBed(core);
  }

  private ready(tag?: string, gap = 0.045): { ctx: AudioContext; out: GainNode; now: number } | null {
    if (!this.core.isSoundOn || !this.core.isActive) return null;
    const ctx = this.core.context;
    const out = this.core.sfxOutput;
    if (!ctx || !out || ctx.state !== "running") return null;
    if (tag && !this.core.allow(tag, gap)) return null;
    return { ctx, out, now: ctx.currentTime };
  }

  // --- Primitive builders ---------------------------------------------------------------

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    vel: number,
    wave: OscillatorType,
    pan: number,
    delay = 0,
    reverb = 0.22,
  ) {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;
    const t0 = now + delay;
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(clamp(freq, 28, 12000), t0);
    if (Math.abs(endFreq - freq) > 1) {
      o.frequency.exponentialRampToValueAtTime(clamp(endFreq, 28, 12000), t0 + Math.max(0.015, dur));
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(clamp(vel, 0.005, 0.55), t0 + Math.min(0.018, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.03, dur));
    o.connect(g);
    this.core.route(g, out, pan, reverb);
    o.start(t0);
    o.stop(t0 + dur + 0.04);
  }

  private noise(
    kind: "white" | "pink" | "brown",
    filterType: BiquadFilterType,
    freq: number,
    endFreq: number,
    q: number,
    dur: number,
    vel: number,
    pan: number,
    delay = 0,
    reverb = 0.16,
  ) {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;
    const buf = kind === "white" ? this.core.whiteNoise : kind === "pink" ? this.core.pinkNoise : this.core.brownNoise;
    if (!buf) return;
    const t0 = now + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(clamp(freq, 40, 12000), t0);
    if (Math.abs(endFreq - freq) > 1) {
      f.frequency.exponentialRampToValueAtTime(clamp(endFreq, 40, 12000), t0 + Math.max(0.02, dur));
    }
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(clamp(vel, 0.005, 0.65), t0 + Math.min(0.025, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.035, dur));
    src.connect(f);
    f.connect(g);
    this.core.route(g, out, pan, reverb);
    src.start(t0);
    src.stop(t0 + dur + 0.04);
  }

  // --- All 30 Character Species Voices --------------------------------------------------

  playSpeciesVoice(speciesId: string, mood: VoiceMood, xNorm = 0.5, combo = 1) {
    const r = this.ready(`sp:${speciesId}:${mood}`, mood === "chat" ? 0.35 : 0.07);
    if (!r) return;
    const voice = SPECIES_VOICES[speciesId] ?? SPECIES_VOICES.mochi;
    const pan = panFromNorm(xNorm);
    const comboMul = Math.pow(1.06, clamp(combo - 1, 0, 5));
    const moodMul =
      mood === "sleep"
        ? 0.78
        : mood === "wake"
          ? 1.08
          : mood === "happy" || mood === "dance"
            ? 1.12
            : mood === "alert"
              ? 1.18
              : mood === "chat"
                ? 0.96
                : 1.0;
    const f = clamp(voice.hz * comboMul * moodMul, 110, 2600);
    const vol = mood === "chat" ? 0.14 : mood === "speak" ? 0.2 : 0.26;
    const out = r.out;
    const t0 = r.now;

    switch (voice.style) {
      case "squish":
        this.tone(f * 0.72, f * 1.28, 0.16, vol, "sine", pan, 0, 0.22);
        this.tone(f * 1.28, f * 0.96, 0.11, vol * 0.55, "sine", pan, 0.09, 0.22);
        break;
      case "yip":
        this.tone(f * 0.84, f * 1.38, 0.1, vol, "triangle", pan, 0, 0.2);
        if (mood === "happy" || mood === "dance" || mood === "speak") {
          this.tone(f * 1.0, f * 1.5, 0.11, vol * 0.8, "triangle", pan, 0.11, 0.24);
        }
        break;
      case "pluck":
        this.core.playLead("kalimba", f, t0, 0.24, vol * 1.2, pan, out);
        if (mood === "speak" || mood === "happy") this.core.playLead("kalimba", f * 1.25, t0 + 0.09, 0.24, vol, pan, out);
        break;
      case "chime":
        this.core.playLead("celesta", f, t0, 0.36, vol * 1.15, pan, out);
        this.core.playLead("celesta", f * 1.5, t0 + 0.075, 0.36, vol * 0.85, pan, out);
        break;
      case "ghost": {
        const o = r.ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(f * 0.9, t0);
        o.frequency.linearRampToValueAtTime(f * 1.14, t0 + 0.14);
        o.frequency.linearRampToValueAtTime(f * 0.85, t0 + 0.32);
        const vib = r.ctx.createOscillator();
        vib.frequency.value = 7.5;
        const vg = r.ctx.createGain();
        vg.gain.value = f * 0.05;
        vib.connect(vg);
        vg.connect(o.frequency);
        const g = r.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol * 0.85, t0 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
        o.connect(g);
        this.core.route(g, out, pan, 0.44);
        o.start(t0);
        vib.start(t0);
        o.stop(t0 + 0.38);
        vib.stop(t0 + 0.38);
        break;
      }
      case "chirp":
        this.tone(f * 0.9, f * 1.42, 0.075, vol, "sine", pan, 0, 0.2);
        this.tone(f * 1.1, f * 1.55, 0.08, vol * 0.8, "sine", pan, 0.085, 0.24);
        break;
      case "voice": {
        // Warm cozy indie speech syllables (2–3 soft melodic formant pops).
        const syllables = mood === "speak" ? 3 : mood === "happy" || mood === "dance" ? 2 : 1;
        const steps = [1, 1.12, 1.26, 0.94];
        for (let i = 0; i < syllables; i++) {
          const sf = f * steps[(i + combo) % steps.length];
          const dt = i * 0.085;
          this.tone(sf * 0.94, sf * (mood === "sleep" ? 0.82 : 1.08), 0.085, vol * 0.9, "triangle", pan, dt, 0.22);
          this.tone(sf * 2, sf * 1.9, 0.06, vol * 0.25, "sine", pan, dt, 0.18);
        }
        break;
      }
      case "wood":
        this.core.playLead("marimba", f, t0, 0.22, vol * 1.35, pan, out);
        this.core.playLead("marimba", f * 1.33, t0 + 0.08, 0.22, vol * 1.05, pan, out);
        break;
      case "ribbit":
        this.tone(f * 0.65, f * 1.48, 0.09, vol * 1.05, "triangle", pan, 0, 0.22);
        this.tone(f * 0.72, f * 1.62, 0.1, vol * 0.9, "triangle", pan, 0.11, 0.25);
        break;
      case "zap":
        this.tone(f, f * 1.5, 0.055, vol * 0.78, "square", pan, 0, 0.16);
        this.tone(f * 1.5, f * 1.85, 0.06, vol * 0.65, "triangle", pan, 0.06, 0.24);
        break;
      case "bubble":
        this.tone(f * 0.6, f * 1.75, 0.11, vol, "sine", pan, 0, 0.3);
        if (mood === "happy" || mood === "speak") this.tone(f * 0.9, f * 2.0, 0.09, vol * 0.75, "sine", pan, 0.09, 0.3);
        break;
      case "mew":
        this.tone(f * 0.85, f * 1.32, 0.13, vol * 0.95, "triangle", pan, 0, 0.26);
        this.tone(f * 1.32, f * 0.95, 0.14, vol * 0.75, "sine", pan, 0.11, 0.28);
        break;
      case "purr":
        this.tone(f, f * 1.1, 0.22, vol * 1.05, "triangle", pan, 0, 0.24);
        this.tone(f * 1.5, f * 1.45, 0.18, vol * 0.45, "sine", pan, 0.04, 0.24);
        break;
      case "teapot":
        // Delicate porcelain clink + gentle tiny whistle.
        this.core.playLead("bells", f * 2.1, t0, 0.25, vol * 0.9, pan, out);
        this.tone(f * 1.4, f * 1.62, 0.18, vol * 0.55, "sine", pan, 0.04, 0.3);
        this.noise("white", "bandpass", 3400, 4200, 4, 0.12, vol * 0.25, pan, 0.03, 0.2);
        break;
      case "buzz":
        this.tone(f, f * 1.15, 0.14, vol * 0.7, "sawtooth", pan, 0, 0.16);
        this.tone(f * 1.25, f * 1.35, 0.11, vol * 0.65, "triangle", pan, 0.08, 0.22);
        break;
      case "whale":
        this.tone(f * 0.9, f * 1.35, 0.35, vol * 0.95, "sine", pan, 0, 0.54);
        this.tone(f * 1.8, f * 2.2, 0.28, vol * 0.35, "sine", pan, 0.08, 0.54);
        break;
      case "stone":
        this.core.playLead("marimba", f, t0, 0.3, vol * 1.4, pan, out);
        this.core.playLead("marimba", f * 1.5, t0 + 0.05, 0.3, vol * 1.0, pan, out);
        break;
      case "owl":
        this.tone(f * 1.08, f * 0.95, 0.16, vol * 0.95, "sine", pan, 0, 0.36);
        this.tone(f * 1.12, f * 0.92, 0.24, vol * 0.85, "sine", pan, 0.19, 0.4);
        break;
    }
  }

  // --- Walker Actions & Physics ---------------------------------------------------------

  playPickup(speciesId: string, xNorm = 0.5) {
    const pan = panFromNorm(xNorm);
    this.tone(280, 560, 0.11, 0.2, "sine", pan, 0, 0.18);
    this.playSpeciesVoice(speciesId, "alert", xNorm);
  }

  playToss(xNorm = 0.5, speedNorm = 0.6) {
    const pan = panFromNorm(xNorm);
    const v = clamp(0.18 + speedNorm * 0.2, 0.16, 0.38);
    this.noise("pink", "bandpass", 520, 1450, 1.8, 0.22, v, pan, 0, 0.2);
    this.tone(420, 740, 0.14, 0.14, "sine", pan, 0, 0.2);
  }

  playWallBounce(xNorm = 0.5) {
    const r = this.ready("bounce", 0.08);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.tone(240, 440, 0.12, 0.22, "sine", pan, 0, 0.2);
  }

  playLand(xNorm = 0.5, hard: boolean, flung: boolean) {
    const r = this.ready("land", 0.08);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.tone(hard || flung ? 155 : 190, 68, hard ? 0.16 : 0.1, hard ? 0.28 : 0.16, "sine", pan, 0, 0.12);
    if (flung) {
      // Dizzy swirl trill
      this.tone(620, 480, 0.1, 0.14, "triangle", pan, 0.06, 0.24);
      this.tone(540, 720, 0.11, 0.12, "triangle", pan, 0.14, 0.24);
    }
  }

  playHug(xNorm = 0.5) {
    const r = this.ready("hug", 0.3);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    [60, 64, 67, 71].forEach((m, i) => {
      this.core.playLead("harp", mtof(m), r.now + i * 0.055, 0.65, 0.36, pan, r.out);
    });
  }

  playNap(speciesId: string, xNorm = 0.5) {
    const r = this.ready("nap", 0.25);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    [72, 69, 64].forEach((m, i) => {
      this.core.playLead("musicbox", mtof(m), r.now + i * 0.11, 0.55, 0.34, pan, r.out);
    });
    this.playSpeciesVoice(speciesId, "sleep", xNorm);
  }

  playDance(speciesId: string, xNorm = 0.5) {
    const r = this.ready("dance", 0.25);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    [64, 67, 71, 76].forEach((m, i) => {
      this.core.playLead("kalimba", mtof(m), r.now + i * 0.065, 0.32, 0.38, pan, r.out);
    });
    this.playSpeciesVoice(speciesId, "dance", xNorm);
  }

  playEvolveStart(xNorm = 0.5) {
    const r = this.ready("evo-start", 0.5);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    [60, 62, 64, 67, 69, 72, 76].forEach((m, i) => {
      this.core.playLead("celesta", mtof(m), r.now + i * 0.1, 0.45, 0.34 + i * 0.03, pan, r.out);
    });
  }

  playEvolveComplete(xNorm = 0.5) {
    const r = this.ready("evo-done", 0.5);
    if (!r) return;
    this.core.duckMusic(0.55, 1.4);
    const pan = panFromNorm(xNorm);
    [60, 67, 72, 76, 79, 84].forEach((m, i) => {
      this.core.playLead("celesta", mtof(m), r.now + i * 0.045, 1.2, 0.46, pan + (i - 2.5) * 0.08, r.out);
    });
    this.core.playLead("bells", mtof(72), r.now + 0.15, 1.4, 0.42, pan, r.out);
  }

  playTreatDrop(xNorm = 0.5) {
    const r = this.ready("treat", 0.06);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.tone(480, 260, 0.09, 0.2, "sine", pan, 0, 0.16);
    this.tone(310, 420, 0.07, 0.14, "sine", pan, 0.07, 0.18);
  }

  playEatFinish(speciesId: string, xNorm = 0.5) {
    const r = this.ready("eat", 0.25);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.core.playLead("kalimba", mtof(72), r.now, 0.3, 0.32, pan, r.out);
    this.core.playLead("kalimba", mtof(79), r.now + 0.08, 0.35, 0.34, pan, r.out);
    this.playSpeciesVoice(speciesId, "happy", xNorm);
  }

  playIdeaSpark(speciesId: string | null, xNorm = 0.5) {
    const r = this.ready("spark", 0.22);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.core.playLead("celesta", mtof(76), r.now, 0.4, 0.26, pan, r.out);
    this.core.playLead("celesta", mtof(83), r.now + 0.07, 0.45, 0.24, pan, r.out);
    if (speciesId) this.playSpeciesVoice(speciesId, "speak", xNorm);
  }

  playChat(speciesA: string, speciesB: string, xNorm = 0.5) {
    const r = this.ready("chat", 1.2);
    if (!r) return;
    this.playSpeciesVoice(speciesA, "chat", clamp(xNorm - 0.06, 0, 1));
    setTimeout(() => this.playSpeciesVoice(speciesB, "chat", clamp(xNorm + 0.06, 0, 1)), 220);
  }

  // --- All 12 Interactive Spots ---------------------------------------------------------

  playSpot(kind: SpotKind, xNorm = 0.5, extra = false) {
    const r = this.ready(`spot:${kind}`, 0.07);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const { now, out } = r;

    switch (kind) {
      case "tree":
        // Leafy rustle + woody trunk knock; optional fruit plop.
        this.noise("pink", "bandpass", 1800, 950, 1.4, 0.28, 0.28, pan, 0, 0.24);
        this.tone(190, 115, 0.09, 0.22, "triangle", pan, 0, 0.14);
        if (extra) this.tone(520, 290, 0.11, 0.2, "sine", pan, 0.16, 0.2);
        break;
      case "house":
        // Cozy wooden door knock-knock + warm latch chime.
        this.tone(210, 125, 0.065, 0.24, "triangle", pan, 0, 0.18);
        this.tone(235, 140, 0.065, 0.22, "triangle", pan, 0.1, 0.18);
        if (extra) this.core.playLead("piano", mtof(72), now + 0.18, 0.45, 0.34, pan, out);
        break;
      case "bell":
        // Resonant temple / station bell with rich metallic partials.
        this.core.playLead("bells", mtof(69), now, 1.8, 0.55, pan, out, 1.0);
        this.core.playLead("bells", mtof(81), now + 0.02, 1.2, 0.24, pan, out, 1.0);
        break;
      case "chime":
        // Japanese furin glass/metal wind chime cluster.
        [84, 88, 91, 96].forEach((m, i) => {
          this.core.playLead("musicbox", mtof(m), now + i * 0.055, 0.9, 0.3 - i * 0.03, pan + (i - 1.5) * 0.08, out);
        });
        break;
      case "lamp":
        // Crisp switch click + soft warm glow tone.
        this.noise("white", "highpass", 2400, 2800, 1.2, 0.03, 0.22, pan, 0, 0.1);
        this.tone(extra ? 660 : 480, extra ? 880 : 360, 0.1, 0.16, "sine", pan, 0.02, 0.22);
        break;
      case "bench":
        // Gentle wooden creak + inviting harmonic note.
        this.tone(240, 200, 0.12, 0.18, "triangle", pan, 0, 0.16);
        this.core.playLead("kalimba", mtof(64), now + 0.05, 0.32, 0.28, pan, out);
        break;
      case "rock":
        // Solid stone tap + hidden treasure sparkle if extra.
        this.tone(165, 95, 0.08, 0.28, "triangle", pan, 0, 0.16);
        this.noise("pink", "bandpass", 1100, 650, 2.0, 0.06, 0.2, pan, 0, 0.12);
        if (extra) {
          this.core.playLead("celesta", mtof(76), now + 0.08, 0.4, 0.34, pan, out);
          this.core.playLead("celesta", mtof(83), now + 0.15, 0.45, 0.34, pan, out);
        }
        break;
      case "flowers":
        // Soft rustle + plucked harp petals.
        this.noise("pink", "highpass", 1900, 2600, 1.2, 0.16, 0.14, pan, 0, 0.22);
        [72, 76, 79].forEach((m, i) => {
          this.core.playLead("harp", mtof(m), now + i * 0.05, 0.55, 0.3, pan, out);
        });
        break;
      case "sign":
        // Wooden signpost knock + bright marimba cadence.
        this.tone(290, 220, 0.07, 0.2, "triangle", pan, 0, 0.14);
        this.core.playLead("marimba", mtof(67), now + 0.05, 0.26, 0.32, pan, out);
        this.core.playLead("marimba", mtof(74), now + 0.13, 0.3, 0.3, pan, out);
        break;
      case "fountain":
        // Sparkling water cascade + crystalline droplets.
        this.noise("pink", "bandpass", 1400, 2800, 1.3, 0.45, 0.26, pan, 0, 0.34);
        [81, 86, 88, 93].forEach((m, i) => {
          this.tone(mtof(m) * 0.75, mtof(m), 0.1, 0.15, "sine", pan + (i - 1.5) * 0.08, i * 0.065, 0.34);
        });
        break;
      case "boat":
        // Resonant wooden hull thock + friendly warm harbor horn!
        this.tone(175, 115, 0.11, 0.22, "triangle", pan, 0, 0.2);
        this.tone(220, 218, 0.42, 0.22, "sawtooth", pan, 0.07, 0.42);
        this.tone(277, 275, 0.42, 0.14, "triangle", pan, 0.07, 0.42);
        break;
      case "water":
        this.playWaterSplash(xNorm, 1);
        break;
    }
  }

  // --- All 28 Ambient Life Creatures ----------------------------------------------------

  playLife(kind: LifeSoundKind, xNorm = 0.5) {
    const r = this.ready(`life:${kind}`, 0.08);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const { now, out } = r;

    switch (kind) {
      case "birds":
      case "perched":
        this.tone(1320, 1880, 0.07, 0.2, "sine", pan, 0, 0.28);
        this.tone(1620, 2240, 0.085, 0.18, "sine", pan, 0.085, 0.3);
        break;
      case "gulls":
        this.tone(1120, 1520, 0.14, 0.18, "triangle", pan, 0, 0.36);
        this.tone(1480, 960, 0.22, 0.16, "triangle", pan, 0.13, 0.4);
        break;
      case "crows":
        this.tone(420, 310, 0.16, 0.2, "sawtooth", pan, 0, 0.26);
        this.tone(440, 320, 0.14, 0.16, "sawtooth", pan, 0.18, 0.26);
        break;
      case "owl":
        this.tone(415, 390, 0.2, 0.24, "sine", pan, 0, 0.42);
        this.tone(415, 355, 0.34, 0.22, "sine", pan, 0.24, 0.46);
        break;
      case "cat":
        this.tone(540, 740, 0.15, 0.22, "triangle", pan, 0, 0.28);
        this.tone(740, 560, 0.18, 0.18, "sine", pan, 0.13, 0.3);
        break;
      case "frogs":
        this.tone(210, 440, 0.085, 0.26, "triangle", pan, 0, 0.24);
        this.tone(240, 490, 0.1, 0.22, "triangle", pan, 0.11, 0.28);
        break;
      case "ducks":
        this.tone(380, 290, 0.1, 0.22, "sawtooth", pan, 0, 0.2);
        this.tone(360, 275, 0.11, 0.18, "sawtooth", pan, 0.12, 0.2);
        break;
      case "fish":
      case "koi":
        this.playWaterSplash(xNorm, 0.75);
        this.core.playLead("harp", mtof(79), now + 0.04, 0.4, 0.26, pan, out);
        break;
      case "crabs":
        // Cute claw click-clack.
        this.tone(920, 1280, 0.035, 0.2, "triangle", pan, 0, 0.12);
        this.tone(1140, 860, 0.035, 0.18, "triangle", pan, 0.06, 0.12);
        break;
      case "butterflies":
      case "moths":
        this.core.playLead("harp", mtof(84), now, 0.36, 0.22, pan, out);
        this.core.playLead("harp", mtof(88), now + 0.06, 0.4, 0.2, pan, out);
        break;
      case "dragonflies":
        this.noise("white", "bandpass", 3200, 4800, 4, 0.12, 0.14, pan, 0, 0.2);
        this.tone(1100, 1750, 0.09, 0.14, "sine", pan, 0.02, 0.26);
        break;
      case "bees":
        this.tone(290, 340, 0.16, 0.16, "sawtooth", pan, 0, 0.18);
        this.tone(340, 310, 0.12, 0.12, "sawtooth", pan, 0.14, 0.18);
        break;
      case "bats":
        this.tone(2100, 3200, 0.055, 0.16, "sine", pan, 0, 0.26);
        this.tone(2600, 1950, 0.06, 0.14, "sine", pan, 0.065, 0.26);
        break;
      case "sails":
        // Crisp canvas wind snap.
        this.noise("pink", "bandpass", 900, 520, 1.5, 0.2, 0.22, pan, 0, 0.26);
        break;
      case "balloons":
        // Soft hot-air burner whoosh.
        this.noise("pink", "lowpass", 950, 420, 1.0, 0.36, 0.28, pan, 0, 0.28);
        break;
      case "smoke":
      case "steam":
        this.noise("pink", "bandpass", 1200, 700, 1.6, 0.24, 0.16, pan, 0, 0.26);
        break;
      case "plane":
        this.tone(195, 165, 0.42, 0.14, "triangle", pan, 0, 0.36);
        this.noise("pink", "bandpass", 550, 380, 2.2, 0.38, 0.12, pan, 0, 0.32);
        break;
      case "satellite":
        // Crisp orbital telemetry ping!
        this.tone(1568, 1568, 0.08, 0.18, "sine", pan, 0, 0.44);
        this.tone(2093, 2093, 0.12, 0.16, "sine", pan, 0.1, 0.48);
        break;
      case "snail":
        this.tone(340, 510, 0.09, 0.18, "sine", pan, 0, 0.18);
        break;
      case "squirrel":
        this.tone(940, 1340, 0.06, 0.18, "triangle", pan, 0, 0.18);
        this.tone(1180, 880, 0.06, 0.16, "triangle", pan, 0.075, 0.18);
        this.tone(1020, 1420, 0.06, 0.16, "triangle", pan, 0.15, 0.2);
        break;
      case "deer":
        // Gentle forest chime + soft breath.
        this.core.playLead("flute", mtof(69), now, 0.36, 0.3, pan, out);
        this.core.playLead("harp", mtof(76), now + 0.08, 0.5, 0.24, pan, out);
        break;
      case "jellies":
        this.tone(420, 760, 0.18, 0.2, "sine", pan, 0, 0.44);
        this.core.playLead("glass", mtof(81), now + 0.04, 0.55, 0.26, pan, out);
        break;
      case "tumbleweed":
        this.noise("pink", "bandpass", 1500, 850, 1.8, 0.24, 0.22, pan, 0, 0.2);
        break;
      case "ladybugs":
        this.tone(960, 1460, 0.06, 0.18, "sine", pan, 0, 0.22);
        break;
    }
  }

  // --- Sky, Ground & Weather Interactions -----------------------------------------------

  playCelestial(kind: "sun" | "moon", hour: Hour, xNorm = 0.5) {
    const r = this.ready("celestial", 0.15);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const dark = ["predawn", "dusk", "bluehour", "evening", "moonrise", "night", "midnight"].includes(hour);
    const notes = kind === "sun" && !dark ? [64, 71, 76] : [62, 69, 76, 81];
    const inst = dark ? "celesta" : "harp";
    notes.forEach((m, i) => {
      this.core.playLead(inst, mtof(m), r.now + i * 0.07, 0.75, 0.36, pan, r.out);
    });
  }

  playCloudRain(xNorm = 0.5) {
    const r = this.ready("cloud-rain", 0.14);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.noise("pink", "bandpass", 1100, 620, 1.2, 0.24, 0.24, pan, 0, 0.26);
    this.tone(740, 520, 0.09, 0.15, "sine", pan, 0.08, 0.28);
    this.tone(620, 440, 0.09, 0.13, "sine", pan, 0.16, 0.28);
  }

  playMakeCloud(xNorm = 0.5) {
    const r = this.ready("make-cloud", 0.2);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.noise("pink", "lowpass", 420, 1100, 1.0, 0.42, 0.22, pan, 0, 0.36);
    this.core.playLead("harp", mtof(72), r.now + 0.06, 0.55, 0.28, pan, r.out);
    this.core.playLead("harp", mtof(79), r.now + 0.14, 0.65, 0.26, pan, r.out);
  }

  playWish(xNorm = 0.5) {
    const r = this.ready("wish", 0.25);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    [72, 76, 79, 83, 86, 91].forEach((m, i) => {
      this.core.playLead("celesta", mtof(m), r.now + i * 0.055, 0.85, 0.34 - i * 0.02, pan + (i - 2.5) * 0.08, r.out);
    });
  }

  playShootingStar(xNorm = 0.5) {
    const r = this.ready("streak", 0.12);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.tone(1980, 880, 0.28, 0.16, "sine", pan, 0, 0.46);
    this.core.playLead("celesta", mtof(88), r.now + 0.04, 0.55, 0.22, pan, r.out);
  }

  playLightning(xNorm = 0.5) {
    const r = this.ready("thunder", 0.55);
    if (!r) return;
    this.core.duckMusic(0.55, 1.3);
    const pan = panFromNorm(xNorm);
    // Sharp electric crackle followed by deep rolling thunder.
    this.noise("white", "highpass", 1800, 600, 0.9, 0.18, 0.32, pan, 0, 0.28);
    this.noise("brown", "lowpass", 240, 68, 0.8, 1.85, 0.56, pan * 0.5, 0.09, 0.42);
    this.tone(86, 36, 0.7, 0.28, "sine", pan * 0.4, 0.08, 0.28);
  }

  playAurora(xNorm = 0.5) {
    const r = this.ready("aurora", 0.2);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    [69, 76, 81, 88].forEach((m, i) => {
      this.core.playLead("glass", mtof(m), r.now + i * 0.09, 1.1, 0.32, pan + (i - 1.5) * 0.14, r.out);
    });
  }

  playWindGust(xNorm = 0.5, strengthNorm = 0.5) {
    const r = this.ready("gust", 0.16);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const s = clamp(strengthNorm, 0.2, 1);
    this.noise("pink", "bandpass", 360 + s * 220, 920 + s * 380, 2.2, 0.45, 0.22 * s, pan, 0, 0.34);
  }

  playFlowerBloom(xNorm = 0.5, ring = false) {
    const r = this.ready("bloom", 0.1);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const notes = ring ? [67, 71, 74, 79, 83, 86] : [69, 73, 76, 81];
    notes.forEach((m, i) => {
      this.core.playLead("harp", mtof(m), r.now + i * 0.055, 0.55, 0.32, pan, r.out);
    });
  }

  playFlowerPluck(xNorm = 0.5) {
    const r = this.ready("flower-pluck", 0.04);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const idx = Math.floor(clamp(xNorm, 0, 0.999) * PENTA.length);
    const midi = 69 + PENTA[idx];
    this.core.playLead("kalimba", mtof(midi), r.now, 0.42, 0.36, pan, r.out);
  }

  playSnowman(xNorm = 0.5, tap = false) {
    const r = this.ready("snowman", 0.12);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.noise("white", "bandpass", 2200, 1200, 1.4, 0.14, 0.18, pan, 0, 0.16);
    if (tap) {
      this.core.playLead("musicbox", mtof(84), r.now + 0.02, 0.5, 0.34, pan, r.out);
      this.core.playLead("musicbox", mtof(88), r.now + 0.09, 0.55, 0.32, pan, r.out);
    } else {
      [72, 76, 79, 84].forEach((m, i) => {
        this.core.playLead("musicbox", mtof(m), r.now + i * 0.075, 0.65, 0.32, pan, r.out);
      });
    }
  }

  playWaterSplash(xNorm = 0.5, size = 1) {
    const r = this.ready("splash", 0.06);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const s = clamp(size, 0.4, 1.4);
    this.noise("pink", "bandpass", 1500, 520, 1.3, 0.22 * s, 0.28 * s, pan, 0, 0.28);
    this.tone(360, 740, 0.11, 0.2 * s, "sine", pan, 0.02, 0.28);
    this.tone(520, 960, 0.09, 0.12 * s, "sine", pan, 0.08, 0.3);
  }

  playFishJump(xNorm = 0.5) {
    const r = this.ready("fish-jump", 0.15);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    this.tone(420, 980, 0.14, 0.22, "sine", pan, 0, 0.3);
    this.noise("pink", "bandpass", 1800, 900, 1.6, 0.16, 0.22, pan, 0, 0.26);
  }

  playSkySparkle(xNorm = 0.5, yNorm = 0.3) {
    const r = this.ready("sky", 0.05);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const deg = PENTA[Math.floor(clamp(1 - yNorm, 0, 0.99) * PENTA.length)];
    const midi = 72 + deg;
    this.core.playLead("celesta", mtof(midi), r.now, 0.5, 0.3, pan, r.out);
    this.noise("pink", "bandpass", 950, 1600, 2.2, 0.16, 0.12, pan, 0, 0.28);
  }

  playSceneChange() {
    const r = this.ready("scene-change", 0.35);
    if (!r) return;
    [64, 71, 76].forEach((m, i) => {
      this.core.playLead("harp", mtof(m), r.now + i * 0.075, 0.85, 0.28, (i - 1) * 0.2, r.out);
    });
  }

  playWeatherChange(weather: Weather) {
    const r = this.ready("wx-change", 0.25);
    if (!r) return;
    if (weather === "storm") {
      this.playLightning(0.5);
    } else if (weather === "aurora") {
      this.playAurora(0.5);
    } else if (weather === "windy") {
      this.playWindGust(0.5, 0.85);
    } else if (weather === "rain" || weather === "drizzle") {
      this.playCloudRain(0.5);
    } else if (weather === "snow") {
      this.core.playLead("musicbox", mtof(84), r.now, 0.65, 0.28, -0.15, r.out);
      this.core.playLead("musicbox", mtof(79), r.now + 0.1, 0.65, 0.25, 0.15, r.out);
    } else {
      this.core.playLead("harp", mtof(72), r.now, 0.6, 0.26, 0, r.out);
      this.core.playLead("harp", mtof(79), r.now + 0.08, 0.65, 0.24, 0.1, r.out);
    }
  }

  // --- All 45 Surprises (Arrival, Mid-Events & Interactive Tap) -------------------------

  playSurpriseStart(id: string, xNorm = 0.5) {
    const r = this.ready(`surp-start:${id}`, 0.4);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const { now, out } = r;

    switch (id) {
      case "whale":
        this.tone(185, 290, 0.75, 0.24, "sine", pan, 0, 0.58);
        this.tone(290, 225, 0.65, 0.18, "sine", pan, 0.62, 0.58);
        break;
      case "stars":
      case "comet":
      case "starfall":
        [74, 81, 86, 93].forEach((m, i) => this.core.playLead("celesta", mtof(m), now + i * 0.08, 0.9, 0.32, (i - 1.5) * 0.18, out));
        break;
      case "plane":
      case "cranes":
      case "letter":
        this.noise("pink", "bandpass", 1500, 2600, 1.8, 0.22, 0.2, pan, 0, 0.28);
        this.core.playLead("harp", mtof(76), now + 0.05, 0.55, 0.3, pan, out);
        break;
      case "shiny":
        [72, 76, 79, 84, 88].forEach((m, i) => this.core.playLead("celesta", mtof(m), now + i * 0.06, 0.9, 0.36, (i - 2) * 0.12, out));
        break;
      case "fireworks":
        this.playSurpriseCue("firework-launch", xNorm);
        break;
      case "lanterns":
        [64, 69, 76].forEach((m, i) => this.core.playLead("bells", mtof(m), now + i * 0.14, 1.0, 0.26, (i - 1) * 0.2, out));
        break;
      case "train":
        // Classic gentle two-tone train whistle!
        this.tone(587, 587, 0.22, 0.2, "triangle", pan, 0, 0.36);
        this.tone(740, 740, 0.22, 0.16, "triangle", pan, 0, 0.36);
        this.tone(587, 580, 0.34, 0.22, "triangle", pan, 0.28, 0.38);
        this.tone(740, 732, 0.34, 0.18, "triangle", pan, 0.28, 0.38);
        break;
      case "startrain":
        [72, 79, 84, 91].forEach((m, i) => this.core.playLead("musicbox", mtof(m), now + i * 0.09, 0.85, 0.32, (i - 1.5) * 0.15, out));
        break;
      case "parade":
      case "concert":
        this.core.duckMusic(0.65, 1.8);
        [60, 64, 67, 72].forEach((m, i) => this.core.playLead("accordion", mtof(m), now + i * 0.09, 0.38, 0.32, (i - 1.5) * 0.12, out));
        this.core.playPerc("handDrum", now, true, 0.35, out);
        this.core.playPerc("handDrum", now + 0.24, false, 0.3, out);
        break;
      case "rainbow":
        [60, 62, 64, 65, 67, 69, 71, 72].forEach((m, i) => this.core.playLead("harp", mtof(m), now + i * 0.055, 0.7, 0.28, (i - 3.5) * 0.1, out));
        break;
      case "saucer":
        this.playSurpriseCue("saucer-warble", xNorm);
        break;
      case "dragon":
        this.noise("pink", "bandpass", 420, 1280, 1.6, 0.55, 0.26, pan, 0, 0.44);
        this.core.playLead("bells", mtof(62), now + 0.05, 1.3, 0.38, pan, out);
        this.core.playLead("bells", mtof(69), now + 0.18, 1.2, 0.3, pan, out);
        break;
      case "witch":
        this.noise("pink", "bandpass", 1200, 2600, 2.0, 0.28, 0.22, pan, 0, 0.32);
        [76, 81, 88].forEach((m, i) => this.core.playLead("celesta", mtof(m), now + i * 0.055, 0.55, 0.32, pan, out));
        break;
      case "koi":
        this.playWaterSplash(xNorm, 0.7);
        [74, 79, 86].forEach((m, i) => this.core.playLead("koto", mtof(m), now + i * 0.09, 0.75, 0.32, (i - 1) * 0.18, out));
        break;
      case "bubbles":
        this.tone(420, 880, 0.12, 0.22, "sine", pan, 0, 0.32);
        this.tone(540, 1080, 0.12, 0.18, "sine", pan, 0.12, 0.32);
        break;
      case "balloon":
      case "airship":
        this.noise("pink", "lowpass", 820, 380, 1.1, 0.45, 0.28, pan, 0, 0.34);
        if (id === "airship") this.tone(196, 192, 0.52, 0.22, "triangle", pan, 0.12, 0.46);
        break;
      case "kites":
      case "dandelion":
      case "windspirit":
        this.playWindGust(xNorm, 0.75);
        this.core.playLead("flute", mtof(76), now + 0.08, 0.55, 0.3, pan, out);
        break;
      case "globe":
        // Shaken snow-globe jingle.
        [84, 88, 91, 96, 91].forEach((m, i) => this.core.playLead("musicbox", mtof(m), now + i * 0.065, 0.7, 0.3, (i - 2) * 0.12, out));
        break;
      case "picnic":
      case "teaparty":
        // Cozy porcelain clink & cheerful chime.
        this.core.playLead("bells", mtof(84), now, 0.3, 0.24, pan, out);
        this.core.playLead("kalimba", mtof(72), now + 0.09, 0.4, 0.3, pan, out);
        this.core.playLead("kalimba", mtof(76), now + 0.17, 0.42, 0.3, pan, out);
        break;
      case "wisps":
      case "butterflies":
        [76, 83, 88, 95].forEach((m, i) => this.core.playLead("glass", mtof(m), now + i * 0.09, 0.85, 0.26, (i - 1.5) * 0.18, out));
        break;
      case "moonrabbit":
        // Playful wooden mochi mallet pon! + celesta shimmer.
        this.core.playPerc("taiko", now, true, 0.36, out);
        this.core.playLead("koto", mtof(74), now + 0.08, 0.55, 0.3, pan, out);
        break;
      case "turtle":
        // Deep, gentle ancient earth rumble.
        this.tone(92, 64, 0.6, 0.26, "sine", pan, 0, 0.4);
        this.core.playLead("marimba", mtof(50), now + 0.05, 0.65, 0.34, pan, out);
        break;
      case "eclipse":
        this.core.duckMusic(0.55, 2.0);
        this.core.playLead("glass", mtof(62), now, 1.6, 0.36, -0.2, out);
        this.core.playLead("glass", mtof(69), now + 0.12, 1.6, 0.32, 0.2, out);
        break;
      case "leapfish":
        this.playFishJump(xNorm);
        [72, 76, 79, 84].forEach((m, i) => this.core.playLead("harp", mtof(m), now + i * 0.055, 0.55, 0.3, pan, out));
        break;
      case "foxwedding":
        // Delicate Japanese suzu shrine bells + shamisen pluck.
        [86, 91, 93].forEach((m, i) => this.core.playLead("musicbox", mtof(m), now + i * 0.06, 0.7, 0.28, pan, out));
        this.core.playLead("shamisen", mtof(62), now + 0.12, 0.45, 0.34, pan, out);
        break;
      case "portal":
        this.core.duckMusic(0.65, 1.5);
        [60, 67, 72, 79, 83].forEach((m, i) => this.core.playLead("glass", mtof(m), now + i * 0.08, 1.2, 0.3, (i - 2) * 0.15, out));
        break;
      case "cloud-sheep":
        this.noise("pink", "bandpass", 920, 1520, 2.2, 0.24, 0.16, pan, 0, 0.32);
        this.tone(420, 560, 0.16, 0.16, "sine", pan, 0.04, 0.28);
        break;
      case "tide-boat":
        this.playWaterSplash(xNorm, 0.6);
        this.tone(310, 440, 0.18, 0.16, "triangle", pan, 0.06, 0.32);
        break;
      case "glass-blooms":
        this.noise("pink", "bandpass", 1600, 2500, 2.6, 0.2, 0.12, pan, 0, 0.36);
        this.core.playLead("glass", mtof(81), now + 0.04, 0.75, 0.26, pan, out);
        break;
      case "book-flock":
        this.noise("pink", "bandpass", 1800, 2900, 1.8, 0.18, 0.2, pan, 0, 0.24);
        this.noise("pink", "bandpass", 1500, 2400, 1.8, 0.16, 0.16, pan, 0.12, 0.24);
        break;
      case "pear-parade":
        this.core.playPerc("woodblock", now, true, 0.32, out);
        this.core.playPerc("woodblock", now + 0.14, false, 0.26, out);
        break;
      case "moon-ferry":
        this.noise("brown", "lowpass", 520, 320, 0.9, 0.36, 0.18, pan, 0, 0.38);
        this.core.playLead("moonBell", mtof(73), now + 0.05, 0.95, 0.28, pan, out);
        break;
      case "fig-crumb-umbrella":
        this.noise("pink", "bandpass", 1100, 2100, 1.8, 0.18, 0.18, pan, 0, 0.26);
        this.tone(340, 620, 0.12, 0.16, "sine", pan, 0.03, 0.24);
        break;
      case "fig-crumb-hat":
        this.noise("pink", "bandpass", 1400, 2600, 2.2, 0.2, 0.15, pan, 0, 0.28);
        this.core.playLead("harp", mtof(79), now + 0.06, 0.45, 0.26, pan, out);
        break;
      case "fig-crumb-snow":
        this.noise("white", "bandpass", 2100, 1100, 1.4, 0.16, 0.15, pan, 0, 0.2);
        this.core.playLead("musicbox", mtof(84), now + 0.05, 0.55, 0.26, pan, out);
        break;
      default:
        [72, 76, 79].forEach((m, i) => this.core.playLead("celesta", mtof(m), now + i * 0.07, 0.6, 0.3, pan, out));
        break;
    }
  }

  /** Named mid-surprise or interactive tap sound cues called via `stage.sfx(cue, x)`. */
  playSurpriseCue(cue: string, xNorm = 0.5) {
    const r = this.ready(`cue:${cue}`, cue === "bubble-pop" || cue === "note" ? 0.045 : 0.09);
    if (!r) return;
    const pan = panFromNorm(xNorm);
    const { now, out } = r;

    switch (cue) {
      case "firework-launch":
        this.tone(420, 1480, 0.42, 0.14, "sine", pan, 0, 0.26);
        this.noise("pink", "bandpass", 2400, 4200, 2.5, 0.34, 0.1, pan, 0, 0.22);
        break;
      case "firework-boom":
        this.tone(130, 44, 0.36, 0.34, "sine", pan, 0, 0.36);
        this.noise("pink", "lowpass", 1800, 320, 1.0, 0.42, 0.32, pan, 0, 0.42);
        // Sparkling crackle dust!
        [88, 93, 96].forEach((m, i) => {
          this.core.playLead("musicbox", mtof(m), now + 0.09 + i * 0.05, 0.45, 0.18, pan + (i - 1) * 0.15, out);
        });
        break;
      case "bubble-pop":
        this.tone(360, 1180, 0.07, 0.26, "sine", pan, 0, 0.24);
        this.noise("white", "highpass", 3000, 4600, 1.2, 0.03, 0.14, pan, 0.01, 0.16);
        break;
      case "whale-song":
        this.tone(195, 310, 0.65, 0.24, "sine", pan, 0, 0.58);
        this.tone(310, 240, 0.55, 0.18, "sine", pan, 0.55, 0.58);
        break;
      case "train-whistle":
        this.tone(587, 587, 0.18, 0.22, "triangle", pan, 0, 0.36);
        this.tone(740, 740, 0.18, 0.17, "triangle", pan, 0, 0.36);
        this.tone(587, 578, 0.28, 0.22, "triangle", pan, 0.22, 0.38);
        this.tone(740, 730, 0.28, 0.17, "triangle", pan, 0.22, 0.38);
        break;
      case "star-train-chime":
        [76, 83, 88, 95].forEach((m, i) => this.core.playLead("celesta", mtof(m), now + i * 0.055, 0.7, 0.3, pan, out));
        break;
      case "saucer-warble":
        this.tone(520, 780, 0.14, 0.2, "sine", pan, 0, 0.34);
        this.tone(780, 460, 0.14, 0.18, "sine", pan, 0.13, 0.34);
        this.tone(460, 840, 0.16, 0.18, "sine", pan, 0.26, 0.38);
        break;
      case "saucer-beam":
        this.tone(320, 640, 0.55, 0.18, "sine", pan, 0, 0.44);
        this.tone(480, 960, 0.55, 0.1, "triangle", pan, 0.03, 0.44);
        break;
      case "dragon-chime":
        this.noise("pink", "bandpass", 620, 1600, 1.8, 0.35, 0.2, pan, 0, 0.4);
        this.core.playLead("bells", mtof(69), now, 1.0, 0.36, pan, out);
        this.core.playLead("harp", mtof(81), now + 0.08, 0.8, 0.32, pan, out);
        break;
      case "witch-sparkle":
        [79, 84, 88, 91].forEach((m, i) => this.core.playLead("celesta", mtof(m), now + i * 0.045, 0.55, 0.32, pan, out));
        break;
      case "lantern-chime":
        this.core.playLead("bells", mtof(76), now, 0.9, 0.3, pan, out);
        break;
      case "parade-note":
      case "concert-note": {
        const midi = 67 + PENTA[Math.floor(clamp(xNorm, 0, 0.999) * PENTA.length)];
        this.core.playLead(cue === "parade-note" ? "accordion" : "piano", mtof(midi), now, 0.32, 0.28, pan, out);
        break;
      }
      case "rainbow-harp":
        [64, 67, 71, 74, 76, 79, 83].forEach((m, i) => this.core.playLead("harp", mtof(m), now + i * 0.045, 0.65, 0.3, (i - 3) * 0.12, out));
        break;
      case "balloon-burner":
        this.noise("pink", "lowpass", 920, 420, 1.0, 0.38, 0.28, pan, 0, 0.3);
        break;
      case "kite-snap":
        this.noise("pink", "bandpass", 1200, 2200, 2.0, 0.15, 0.22, pan, 0, 0.24);
        this.core.playLead("flute", mtof(81), now + 0.04, 0.28, 0.24, pan, out);
        break;
      case "mochi-pon":
        this.core.playPerc("taiko", now, true, 0.38, out);
        this.tone(320, 520, 0.12, 0.18, "sine", pan, 0.03, 0.26);
        break;
      case "tea-pour":
        this.noise("pink", "bandpass", 1400, 2400, 2.4, 0.26, 0.18, pan, 0, 0.26);
        this.core.playLead("bells", mtof(86), now + 0.08, 0.36, 0.22, pan, out);
        break;
      case "suzu-bell":
        [88, 93, 95].forEach((m, i) => this.core.playLead("musicbox", mtof(m), now + i * 0.045, 0.65, 0.26, pan, out));
        break;
      case "portal-pulse":
        [67, 74, 79, 86].forEach((m, i) => this.core.playLead("glass", mtof(m), now + i * 0.06, 0.9, 0.3, pan, out));
        break;
      case "airship-horn":
        this.tone(174, 170, 0.5, 0.24, "sawtooth", pan, 0, 0.46);
        this.tone(261, 258, 0.5, 0.14, "triangle", pan, 0, 0.46);
        break;
      case "turtle-step":
        this.tone(88, 52, 0.36, 0.28, "sine", pan, 0, 0.3);
        break;
      case "paper-flutter":
        this.noise("pink", "bandpass", 1700, 2800, 1.8, 0.16, 0.2, pan, 0, 0.24);
        this.core.playLead("harp", mtof(81), now + 0.03, 0.42, 0.26, pan, out);
        break;
      case "star-chime":
        this.core.playLead("celesta", mtof(84 + (Math.round(xNorm * 4) % 5)), now, 0.55, 0.3, pan, out);
        break;
      case "splash-big":
        this.playWaterSplash(xNorm, 1.3);
        break;
      case "sheep-sock":
        this.tone(390, 740, 0.13, 0.22, "sine", pan, 0, 0.28);
        this.core.playLead("nylonGuitar", mtof(77), now + 0.05, 0.45, 0.3, pan, out);
        break;
      case "bottle-reply":
        this.playWaterSplash(xNorm, 0.55);
        this.tone(480, 720, 0.14, 0.18, "sine", pan, 0.04, 0.32);
        this.core.playLead("rhodes", mtof(74), now + 0.08, 0.55, 0.28, pan, out);
        break;
      case "glass-bloom":
        [76, 81, 85].forEach((m, i) => this.core.playLead("glass", mtof(m), now + i * 0.06, 0.72, 0.28, pan + (i - 1) * 0.12, out));
        break;
      case "book-note":
        this.noise("pink", "bandpass", 1700, 2800, 1.9, 0.16, 0.2, pan, 0, 0.24);
        this.core.playLead("feltPiano", mtof(77), now + 0.04, 0.6, 0.3, pan, out);
        this.core.playLead("flute", mtof(81), now + 0.12, 0.45, 0.24, pan, out);
        break;
      case "pear-join":
        this.core.playPerc("woodblock", now, true, 0.32, out);
        this.core.playLead("marimba", mtof(72), now + 0.04, 0.38, 0.34, pan, out);
        this.core.playLead("marimba", mtof(76), now + 0.12, 0.42, 0.32, pan, out);
        break;
      case "star-hop":
        [73, 76, 80, 85].forEach((m, i) => this.core.playLead("moonBell", mtof(m), now + i * 0.065, 0.85, 0.28, pan + (i - 1.5) * 0.1, out));
        break;
      case "visit-umbrella":
        this.noise("pink", "bandpass", 1050, 1950, 2.0, 0.2, 0.17, pan, 0, 0.28);
        this.tone(420, 680, 0.1, 0.15, "sine", pan, 0.05, 0.24);
        break;
      case "visit-petal-hat":
        this.noise("pink", "bandpass", 1500, 2700, 2.2, 0.22, 0.16, pan, 0, 0.3);
        this.core.playLead("harp", mtof(81), now + 0.05, 0.5, 0.26, pan, out);
        break;
      case "visit-snow-pat":
        this.noise("white", "bandpass", 2000, 950, 1.5, 0.16, 0.16, pan, 0, 0.22);
        this.core.playLead("musicbox", mtof(86), now + 0.06, 0.55, 0.24, pan, out);
        break;
      default:
        this.core.playLead("celesta", mtof(79), now, 0.45, 0.28, pan, out);
        break;
    }
  }

  destroy() {
    this.ambient.destroy();
  }
}
