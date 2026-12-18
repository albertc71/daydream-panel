// Shared Web Audio foundation for Daydream: lazy AudioContext lifecycle,
// master compressor, highpassed stereo reverb, 5-lane stereo panner/delay buses,
// lazy Karplus-Strong plucked buffers, and PeriodicWave acoustic voices.

export type AudioBus = "music" | "sfx" | "ambient";

export type LeadInstrument =
  | "shakuhachi"
  | "koto"
  | "musicbox"
  | "rhodes"
  | "piano"
  | "feltPiano"
  | "nylonGuitar"
  | "moonBell"
  | "celesta"
  | "kalimba"
  | "oud"
  | "accordion"
  | "harp"
  | "ocarina"
  | "marimba"
  | "glass"
  | "flute"
  | "shamisen"
  | "bells";

export type PadStyle = "warm" | "airy" | "strings" | "glass" | "deep" | "none";
export type BassStyle = "warmSub" | "pizzicato" | "drone" | "softSine" | "none";
export type PercStyle =
  | "none"
  | "woodblock"
  | "shaker"
  | "lofiBrush"
  | "taiko"
  | "kalimbaTap"
  | "clockTick"
  | "railPulse"
  | "handDrum"
  | "windChime";

type PluckFamily = "nylon" | "harp" | "koto" | "shamisen" | "oud" | "kalimba";
type WaveKind = "feltPiano" | "uprightPiano" | "accordion" | "rhodes" | "flute" | "strings";

type StereoLane = {
  dry: GainNode;
  wet: GainNode;
};

type SceneBusEntry = {
  token: GainNode;
  lanes: StereoLane[];
  expiresAt: number;
};

/** How long a collapsed rail's suspended audio context is kept before it is closed to give its memory back. */
const RELEASE_AFTER_MS = 20_000;
const LANE_PANS = [-0.52, -0.26, 0, 0.26, 0.52] as const;
const LANE_DELAYS = [0.006, 0.0025, 0, 0.0025, 0.006] as const;

const PLUCK_CONFIG: Record<
  PluckFamily,
  { anchors: readonly [number, number, number]; dur: number; damp: number; blend: number; pickPos: number; seed: number }
> = {
  nylon: { anchors: [130.8128, 261.6256, 523.2511], dur: 1.55, damp: 0.9945, blend: 0.58, pickPos: 0.24, seed: 0x31a7c1 },
  harp: { anchors: [130.8128, 261.6256, 523.2511], dur: 1.85, damp: 0.9968, blend: 0.52, pickPos: 0.36, seed: 0x4b219f },
  koto: { anchors: [146.8324, 293.6648, 587.3295], dur: 1.45, damp: 0.9935, blend: 0.68, pickPos: 0.14, seed: 0x73e412 },
  shamisen: { anchors: [146.8324, 293.6648, 587.3295], dur: 1.05, damp: 0.989, blend: 0.76, pickPos: 0.11, seed: 0x89f025 },
  oud: { anchors: [110.0, 220.0, 440.0], dur: 1.5, damp: 0.9925, blend: 0.62, pickPos: 0.2, seed: 0x5c8831 },
  kalimba: { anchors: [261.6256, 523.2511, 1046.5023], dur: 1.25, damp: 0.995, blend: 0.44, pickPos: 0.42, seed: 0x29d4e7 },
};

const WAVE_HARMONICS: Record<WaveKind, readonly number[]> = {
  feltPiano: [0, 1.0, 0.36, 0.13, 0.055, 0.022, 0.009, 0.004],
  uprightPiano: [0, 1.0, 0.56, 0.27, 0.13, 0.065, 0.032, 0.015, 0.008],
  accordion: [0, 1.0, 0.6, 0.34, 0.21, 0.13, 0.075, 0.04, 0.02],
  rhodes: [0, 1.0, 0.22, 0.075, 0.028, 0.012, 0.005],
  flute: [0, 1.0, 0.28, 0.085, 0.026, 0.009],
  strings: [0, 1.0, 0.5, 0.3, 0.18, 0.11, 0.065, 0.038, 0.02, 0.01],
};

export const mtof = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Convert a canvas X coordinate (0..W) into a gentle stereo pan (-0.55..0.55). */
export const panFromNorm = (xNorm = 0.5) => clamp((xNorm - 0.5) * 1.1, -0.55, 0.55);

type WindowWithWebkitAudio = typeof globalThis & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

function getAudioContextCtor(): typeof AudioContext | null {
  const g = globalThis as WindowWithWebkitAudio;
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/** Deterministic fast PRNG for reproducible smooth noise and Karplus-Strong excitation. */
function makeNoiseRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/** Smoothly ramp an AudioParam without clicks or invalid exponential targets. */
export function rampParam(param: AudioParam, value: number, now: number, seconds: number) {
  try {
    param.cancelScheduledValues(now);
    const cur = Number.isFinite(param.value) ? param.value : value;
    param.setValueAtTime(cur, now);
    if (seconds <= 0.002) {
      param.setValueAtTime(value, now);
    } else {
      param.linearRampToValueAtTime(value, now + seconds);
    }
  } catch {
    // Ignore scheduling errors on closing contexts.
  }
}

export class SoundCore {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicDuck: GainNode | null = null;
  private musicMotifGain: GainNode | null = null;
  private musicReverbGate: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxReverbGate: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private reverbHP: BiquadFilterNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private laneBanks = new Map<AudioNode, StereoLane[]>();
  private musicLanes: StereoLane[] | null = null;
  private activeSceneBus: SceneBusEntry | null = null;
  private fadingSceneBuses: SceneBusEntry[] = [];

  private whiteBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;
  private pluckBuffers = new Map<string, { buf: AudioBuffer; baseFreq: number }>();
  private waves = new Map<WaveKind, PeriodicWave>();

  // Each option starts silent until its own preference arrives.
  private active = false;
  private musicOn = false;
  private soundOn = false;
  /** Runs from a mute or collapse until the fade ends, then suspends. A resume finishing while it runs is left alone, so the fade completes; once it clears, a late resume is suspended again. */
  private sleepTimer: ReturnType<typeof setTimeout> | null = null;
  /** Runs while a collapsed view's suspended context waits to be closed. */
  private releaseTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  /** A collapsed view with no music closes its suspended context after a long wait, giving its memory back. */
  private releasable = false;
  private reverbWet = 0.28;
  private recentHits = new Map<string, number>();

  constructor(private stateChanged: () => void, private released: () => void) {}

  private get wanted() {
    return this.active && (this.musicOn || this.soundOn) && !this.destroyed;
  }

  /** Create or resume the AudioContext; safe to call inside any user gesture. */
  ensure(): AudioContext | null {
    if (!this.wanted) return null;
    if (!this.ctx) {
      const Ctor = getAudioContextCtor();
      if (!Ctor) return null;
      try {
        const ctx = new Ctor();
        this.ctx = ctx;
        this.buildGraph(ctx);
        ctx.onstatechange = () => {
          if (this.ctx !== ctx) return;
          this.stateChanged();
          // A resume requested under autoplay policy can finish long after a mute.
          if (!this.wanted && ctx.state === "running" && !this.sleepTimer) this.suspend(ctx);
        };
      } catch {
        if (this.ctx) void this.ctx.close().catch(() => {});
        this.ctx = null;
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      try {
        void this.ctx.resume().catch(() => {});
      } catch {
        // Autoplay policy will unlock on the next user gesture.
      }
    }
    return this.ctx;
  }

  private suspend(ctx: AudioContext) {
    if (this.ctx !== ctx || this.wanted || ctx.state !== "running") return;
    void ctx.suspend().then(() => {
      // The view may have returned while suspend was in flight.
      if (this.ctx === ctx && this.wanted) this.ensure();
    }, () => {});
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  get isRunning(): boolean {
    return !!this.ctx && this.ctx.state === "running";
  }

  get isActive(): boolean {
    return this.active;
  }

  get isMusicOn(): boolean {
    return this.musicOn;
  }

  get isSoundOn(): boolean {
    return this.soundOn;
  }

  get musicOutput(): GainNode | null {
    return this.musicDuck;
  }

  get musicMotifOutput(): GainNode | null {
    return this.musicMotifGain;
  }

  get sfxOutput(): GainNode | null {
    return this.sfxGain;
  }

  get ambientOutput(): GainNode | null {
    return this.ambientGain;
  }

  get reverbInput(): AudioNode | null {
    return this.reverbHP ?? this.reverbNode;
  }

  get whiteNoise(): AudioBuffer | null {
    if (!this.whiteBuf && this.ctx) this.whiteBuf = this.buildNoise(this.ctx, "white", 2);
    return this.whiteBuf;
  }

  get pinkNoise(): AudioBuffer | null {
    if (!this.pinkBuf && this.ctx) this.pinkBuf = this.buildNoise(this.ctx, "pink", 3);
    return this.pinkBuf;
  }

  get brownNoise(): AudioBuffer | null {
    if (!this.brownBuf && this.ctx) this.brownBuf = this.buildNoise(this.ctx, "brown", 3);
    return this.brownBuf;
  }

  /** Crossfade to a fresh per-scene fade wrapper ahead of the shared 5-lane music bus with zero timers. */
  crossfadeMusicBus(fadeInSec = 1.15, fadeOutSec = 1.0): GainNode | null {
    const ctx = this.ctx;
    const sharedLanes = this.musicLanes;
    if (!ctx || !sharedLanes) return null;
    const now = ctx.currentTime;
    this.retireExpiredSceneBuses(now);

    if (this.activeSceneBus) {
      const prev = this.activeSceneBus;
      for (const lane of prev.lanes) {
        rampParam(lane.dry.gain, 0, now, fadeOutSec);
        rampParam(lane.wet.gain, 0, now, fadeOutSec);
      }
      prev.expiresAt = now + fadeOutSec + 0.15;
      this.fadingSceneBuses.push(prev);
      this.activeSceneBus = null;
    }

    const token = ctx.createGain();
    const lanes: StereoLane[] = sharedLanes.map((shared) => {
      const dry = ctx.createGain();
      dry.gain.setValueAtTime(0.0001, now);
      dry.gain.linearRampToValueAtTime(1, now + fadeInSec);
      dry.connect(shared.dry);

      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.0001, now);
      wet.gain.linearRampToValueAtTime(1, now + fadeInSec);
      wet.connect(shared.wet);

      return { dry, wet };
    });
    const entry: SceneBusEntry = { token, lanes, expiresAt: Infinity };
    this.activeSceneBus = entry;
    this.laneBanks.set(token, lanes);
    return token;
  }

  private disconnectSceneBus(entry: SceneBusEntry) {
    this.laneBanks.delete(entry.token);
    for (const lane of entry.lanes) {
      try {
        lane.dry.disconnect();
        lane.wet.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  }

  private retireExpiredSceneBuses(now: number) {
    if (!this.fadingSceneBuses.length) return;
    const keep: SceneBusEntry[] = [];
    for (const entry of this.fadingSceneBuses) {
      if (now >= entry.expiresAt) {
        this.disconnectSceneBus(entry);
      } else {
        keep.push(entry);
      }
    }
    this.fadingSceneBuses = keep;
  }

  /** Rate-limit noisy events so bursts never clip or overwhelm the ear. */
  allow(tag: string, minGapSec: number): boolean {
    const ctx = this.ctx;
    const now = ctx ? ctx.currentTime : performance.now() / 1000;
    const prev = this.recentHits.get(tag) ?? -999;
    if (now - prev < minGapSec) return false;
    this.recentHits.set(tag, now);
    if (this.recentHits.size > 96) {
      for (const [k, t] of this.recentHits) {
        if (now - t > 4) this.recentHits.delete(k);
      }
    }
    return true;
  }

  setActive(active: boolean, releasable = false) {
    this.active = active;
    this.releasable = releasable;
    this.syncGains(active ? 0.35 : 0.25);
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    this.syncGains(on ? 0.3 : 0.18);
  }

  setSound(on: boolean) {
    this.soundOn = on;
    this.syncGains(on ? 0.15 : 0.12);
  }

  setReverbWet(wet: number) {
    this.reverbWet = clamp(wet, 0.08, 0.55);
    if (this.ctx && this.reverbGain) {
      rampParam(this.reverbGain.gain, this.reverbWet, this.ctx.currentTime, 0.8);
    }
  }

  /** Gently dip the soundtrack for a moment so a fanfare, motif or thunder shines. */
  duckMusic(level = 0.62, holdSec = 1.2) {
    const ctx = this.ctx;
    const node = this.musicDuck;
    if (!ctx || !node || !this.musicOn || !this.active) return;
    const now = ctx.currentTime;
    const target = clamp(level, 0.25, 1);
    try {
      node.gain.cancelScheduledValues(now);
      const cur = Number.isFinite(node.gain.value) ? node.gain.value : 1;
      node.gain.setValueAtTime(cur, now);
      node.gain.linearRampToValueAtTime(target, now + 0.14);
      node.gain.setValueAtTime(target, now + 0.14 + holdSec);
      node.gain.linearRampToValueAtTime(1, now + 0.14 + holdSec + 0.9);
    } catch {
      // Ignore on teardown.
    }
  }

  destroy() {
    this.destroyed = true;
    this.close();
  }

  private clearTimers() {
    if (this.sleepTimer) clearTimeout(this.sleepTimer);
    if (this.releaseTimer) clearTimeout(this.releaseTimer);
    this.sleepTimer = this.releaseTimer = null;
  }

  /** Closes the context and drops everything built on it; `ensure` builds it all again. */
  private close() {
    this.clearTimers();
    if (this.ctx) this.ctx.onstatechange = null;
    const ctx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.musicDuck = null;
    this.musicMotifGain = null;
    this.musicReverbGate = null;
    this.sfxGain = null;
    this.sfxReverbGate = null;
    this.ambientGain = null;
    this.reverbHP = null;
    this.reverbNode = null;
    this.reverbGain = null;
    if (this.activeSceneBus) {
      this.disconnectSceneBus(this.activeSceneBus);
      this.activeSceneBus = null;
    }
    for (const entry of this.fadingSceneBuses) this.disconnectSceneBus(entry);
    this.fadingSceneBuses = [];
    this.laneBanks.clear();
    this.musicLanes = null;
    this.whiteBuf = null;
    this.pinkBuf = null;
    this.brownBuf = null;
    this.pluckBuffers.clear();
    this.waves.clear();
    this.recentHits.clear();
    if (ctx && ctx.state !== "closed") {
      try {
        void ctx.close().catch(() => {});
      } catch {
        // Ignore close errors.
      }
    }
  }

  private buildLaneBank(ctx: AudioContext, dryDest: AudioNode, wetDest: AudioNode): StereoLane[] {
    const hasPanner = typeof ctx.createStereoPanner === "function";
    const hasDelay = typeof ctx.createDelay === "function";
    return LANE_PANS.map((pan, idx) => {
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      let dryOut: AudioNode = dry;
      const delaySec = LANE_DELAYS[idx];
      if (delaySec > 0 && hasDelay) {
        const d = ctx.createDelay(0.02);
        d.delayTime.value = delaySec;
        dryOut.connect(d);
        dryOut = d;
      }
      if (Math.abs(pan) > 0.01 && hasPanner) {
        const dp = ctx.createStereoPanner();
        dp.pan.value = pan;
        dryOut.connect(dp);
        dryOut = dp;

        const wp = ctx.createStereoPanner();
        wp.pan.value = pan * 0.7;
        wet.connect(wp);
        wp.connect(wetDest);
      } else {
        wet.connect(wetDest);
      }
      dryOut.connect(dryDest);
      return { dry, wet };
    });
  }

  private buildGraph(ctx: AudioContext) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.008;
    comp.release.value = 0.2;

    const master = ctx.createGain();
    master.gain.value = 0.78;
    comp.connect(master);
    master.connect(ctx.destination);

    // Highpassed stereo hall reverb so low-end fundamentals never muddy the tail.
    const reverbHP = ctx.createBiquadFilter();
    reverbHP.type = "highpass";
    reverbHP.frequency.value = 240;
    reverbHP.Q.value = 0.7;

    const reverb = ctx.createConvolver();
    reverb.buffer = this.buildImpulse(ctx, 2.2, 2.75);
    const reverbLP = ctx.createBiquadFilter();
    reverbLP.type = "lowpass";
    reverbLP.frequency.value = 3300;
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = this.reverbWet;
    reverbHP.connect(reverb);
    reverb.connect(reverbLP);
    reverbLP.connect(reverbGain);
    reverbGain.connect(comp);

    const musicReverbGate = ctx.createGain();
    musicReverbGate.gain.value = this.active && this.musicOn ? 1 : 0;
    musicReverbGate.connect(reverbHP);

    const sfxReverbGate = ctx.createGain();
    sfxReverbGate.gain.value = this.active && this.soundOn ? 1 : 0;
    sfxReverbGate.connect(reverbHP);

    const musicGain = ctx.createGain();
    musicGain.gain.value = this.active && this.musicOn ? 0.42 : 0;
    musicGain.connect(comp);

    const musicDuck = ctx.createGain();
    musicDuck.gain.value = 1;
    musicDuck.connect(musicGain);

    const musicMotifGain = ctx.createGain();
    musicMotifGain.gain.value = 1;
    musicMotifGain.connect(musicGain);

    const sfxGain = ctx.createGain();
    sfxGain.gain.value = this.active && this.soundOn ? 0.72 : 0;
    sfxGain.connect(comp);

    const ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.42;
    ambientGain.connect(sfxGain);

    this.laneBanks.clear();
    this.activeSceneBus = null;
    this.fadingSceneBuses = [];
    this.musicLanes = this.buildLaneBank(ctx, musicDuck, musicReverbGate);
    this.laneBanks.set(sfxGain, this.buildLaneBank(ctx, sfxGain, sfxReverbGate));
    this.laneBanks.set(musicMotifGain, this.buildLaneBank(ctx, musicMotifGain, musicReverbGate));

    this.masterGain = master;
    this.musicGain = musicGain;
    this.musicDuck = musicDuck;
    this.musicMotifGain = musicMotifGain;
    this.musicReverbGate = musicReverbGate;
    this.sfxGain = sfxGain;
    this.sfxReverbGate = sfxReverbGate;
    this.ambientGain = ambientGain;
    this.reverbHP = reverbHP;
    this.reverbNode = reverb;
    this.reverbGain = reverbGain;
  }

  private syncGains(seconds: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.clearTimers();
    if (!this.wanted && (this.releasable || ctx.state === "running")) {
      this.sleepTimer = setTimeout(() => {
        this.sleepTimer = null;
        this.suspend(ctx);
        // Music stays paused in memory, so it picks up mid-note; with no music there is nothing to lose, and a long absence closes the context.
        if (!this.releasable || this.musicOn) return;
        this.releaseTimer = setTimeout(() => {
          this.releaseTimer = null;
          this.close();
          this.released();
        }, RELEASE_AFTER_MS);
      }, ctx.state === "running" ? seconds * 1000 + 40 : 0);
    }
    const musicLive = this.active && this.musicOn;
    const sfxLive = this.active && this.soundOn;
    if (this.masterGain) rampParam(this.masterGain.gain, this.wanted ? 0.78 : 0, now, seconds);
    if (this.musicGain) rampParam(this.musicGain.gain, musicLive ? 0.42 : 0, now, seconds);
    if (this.musicReverbGate) rampParam(this.musicReverbGate.gain, musicLive ? 1 : 0, now, seconds);
    if (this.sfxGain) rampParam(this.sfxGain.gain, sfxLive ? 0.72 : 0, now, seconds);
    if (this.sfxReverbGate) rampParam(this.sfxReverbGate.gain, sfxLive ? 1 : 0, now, seconds);
  }

  private buildImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const buf = ctx.createBuffer(2, len, rate);
    const left = buf.getChannelData(0);
    const right = buf.getChannelData(1);
    // Decorrelated left/right seeds give natural stereo hall width.
    const leftRng = makeNoiseRng(0x5a17d9);
    const rightRng = makeNoiseRng(0x9c4e2b);
    let leftLp = 0;
    let rightLp = 0;
    // One pass, so the costly envelope is worked out once for both channels.
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, decay) * Math.min(1, i / (rate * 0.02));
      leftLp = leftLp * 0.6 + leftRng() * 0.4;
      rightLp = rightLp * 0.6 + rightRng() * 0.4;
      left[i] = leftLp * env * 0.44;
      right[i] = rightLp * env * 0.44;
    }
    return buf;
  }

  private buildNoise(ctx: AudioContext, kind: "white" | "pink" | "brown", seconds: number): AudioBuffer {
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    const rng = makeNoiseRng(kind === "white" ? 1337 : kind === "pink" ? 4201 : 9007);
    if (kind === "white") {
      for (let i = 0; i < len; i++) data[i] = rng();
    } else if (kind === "pink") {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = rng();
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        data[i] = clamp((b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11, -1, 1);
        b6 = w * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = rng();
        last = (last + 0.025 * w) / 1.025;
        data[i] = clamp(last * 3.4, -1, 1);
      }
    }
    return buf;
  }

  /** Lazily pre-bake a Karplus-Strong plucked string AudioBuffer for a family + octave anchor. */
  private getPluckBuffer(ctx: AudioContext, family: PluckFamily, freq: number): { buf: AudioBuffer; baseFreq: number } {
    const cfg = PLUCK_CONFIG[family];
    const s01 = Math.sqrt(cfg.anchors[0] * cfg.anchors[1]);
    const s12 = Math.sqrt(cfg.anchors[1] * cfg.anchors[2]);
    const anchorIdx = freq < s01 ? 0 : freq < s12 ? 1 : 2;
    const baseFreq = cfg.anchors[anchorIdx];
    const key = `${family}:${anchorIdx}`;
    const cached = this.pluckBuffers.get(key);
    if (cached) return cached;

    const sr = ctx.sampleRate;
    const len = Math.max(256, Math.floor(sr * cfg.dur));
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);

    // Subtract the two-point loop damping filter's (1 - blend) sample phase delay so tuning stays accurate.
    const period = sr / baseFreq - (1 - cfg.blend);
    const delayInt = Math.max(8, Math.floor(period));
    const frac = Math.max(0, period - delayInt);
    const ring = new Float32Array(delayInt + 2);
    const rng = makeNoiseRng(cfg.seed ^ (anchorIdx * 0x9e3779b1));

    // Bandlimited comb-filtered pluck excitation.
    let lp = 0;
    const rawEx = new Float32Array(delayInt);
    for (let i = 0; i < delayInt; i++) {
      lp = lp * 0.45 + rng() * 0.55;
      rawEx[i] = lp;
    }
    const pickDelay = Math.max(1, Math.floor(delayInt * cfg.pickPos));
    let mean = 0;
    for (let i = 0; i < delayInt; i++) {
      const comb = rawEx[i] - rawEx[(i - pickDelay + delayInt) % delayInt] * 0.65;
      ring[i] = comb;
      mean += comb;
    }
    mean /= delayInt;
    let peak = 0.001;
    for (let i = 0; i < delayInt; i++) {
      ring[i] -= mean;
      const a = Math.abs(ring[i]);
      if (a > peak) peak = a;
    }
    const norm = 0.88 / peak;
    for (let i = 0; i < delayInt; i++) ring[i] *= norm;

    const ringLen = delayInt + 2;
    let write = delayInt % ringLen;
    let dcPrevX = 0;
    let dcPrevY = 0;
    const fadeIn = Math.max(1, Math.floor(sr * 0.002));
    const fadeOut = Math.max(1, Math.floor(sr * 0.035));

    for (let i = 0; i < len; i++) {
      const r0 = (write - delayInt + ringLen) % ringLen;
      const r1 = (r0 - 1 + ringLen) % ringLen;
      const r2 = (r1 - 1 + ringLen) % ringLen;
      // Fractional-delay linear interpolation keeps pitch accurate within < 1 cent.
      const s0 = ring[r0] * (1 - frac) + ring[r1] * frac;
      const s1 = ring[r1] * (1 - frac) + ring[r2] * frac;
      const next = cfg.damp * (cfg.blend * s0 + (1 - cfg.blend) * s1);
      ring[write] = next;
      write = (write + 1) % ringLen;

      // Gentle DC blocker.
      const y = next - dcPrevX + 0.995 * dcPrevY;
      dcPrevX = next;
      dcPrevY = y;

      let env = 1;
      if (i < fadeIn) env = i / fadeIn;
      else if (i > len - fadeOut) env = (len - i) / fadeOut;
      out[i] = clamp(y * env, -1, 1);
    }

    const entry = { buf, baseFreq };
    this.pluckBuffers.set(key, entry);
    return entry;
  }

  /** Lazily build and cache a native C++ PeriodicWave for richer acoustic timbre. */
  private getWave(ctx: AudioContext, kind: WaveKind): PeriodicWave | null {
    const cached = this.waves.get(kind);
    if (cached) return cached;
    if (typeof ctx.createPeriodicWave !== "function") return null;
    const h = WAVE_HARMONICS[kind];
    const real = new Float32Array(h.length);
    const imag = new Float32Array(h.length);
    for (let i = 0; i < h.length; i++) imag[i] = h[i];
    try {
      const wave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
      this.waves.set(kind, wave);
      return wave;
    } catch {
      return null;
    }
  }

  private applyWave(osc: OscillatorNode, ctx: AudioContext, kind: WaveKind, fallback: OscillatorType = "triangle") {
    const wave = this.getWave(ctx, kind);
    if (wave) osc.setPeriodicWave(wave);
    else osc.type = fallback;
  }

  /** Route a voice through its target's shared 5-lane stereo panner/delay bus and reverb send. */
  route(source: AudioNode, target: AudioNode, pan = 0, sendReverb = 0.25) {
    const ctx = this.ctx;
    if (!ctx) return;
    const bank = this.laneBanks.get(target);
    if (bank) {
      const idx = clamp(Math.round((pan / 0.55 + 1) * 2), 0, bank.length - 1);
      const lane = bank[idx];
      source.connect(lane.dry);
      if (sendReverb > 0.01) {
        const send = ctx.createGain();
        send.gain.value = clamp(sendReverb, 0, 1);
        source.connect(send);
        send.connect(lane.wet);
      }
      return;
    }

    let out: AudioNode = source;
    if (Math.abs(pan) > 0.01 && typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -0.9, 0.9);
      source.connect(p);
      out = p;
    }
    out.connect(target);
    const rev = this.reverbInput;
    if (sendReverb > 0.01 && rev) {
      const send = ctx.createGain();
      send.gain.value = clamp(sendReverb, 0, 1);
      out.connect(send);
      send.connect(rev);
    }
  }

  // --- Shared acoustic instrument voices ------------------------------------------------

  playLead(
    inst: LeadInstrument,
    freq: number,
    time: number,
    dur: number,
    vel: number,
    pan: number,
    target: AudioNode,
    warmth = 1,
  ) {
    const ctx = this.ctx;
    if (!ctx || freq < 28 || freq > 9000 || vel <= 0.001) return;
    const t0 = Math.max(ctx.currentTime, time);
    const v = clamp(vel, 0.01, 0.9);

    switch (inst) {
      case "piano":
        this.voicePiano(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "feltPiano":
        this.voiceFeltPiano(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "rhodes":
        this.voiceRhodes(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "nylonGuitar":
        this.voiceKarplus(ctx, "nylon", freq, t0, dur, v, pan, target, warmth, 0, 4.4, 0.36);
        break;
      case "koto":
        this.voiceKarplus(ctx, "koto", freq, t0, dur, v, pan, target, warmth, 0.015, 5.4, 0.34);
        break;
      case "shamisen":
        this.voiceKarplus(ctx, "shamisen", freq, t0, dur * 0.72, v, pan, target, warmth, 0.024, 6.2, 0.28);
        break;
      case "oud":
        this.voiceKarplus(ctx, "oud", freq, t0, dur, v, pan, target, warmth, 0.008, 4.2, 0.38);
        break;
      case "harp":
        this.voiceKarplus(ctx, "harp", freq, t0, Math.max(0.75, dur + 0.3), v, pan, target, warmth, 0, 5.2, 0.48);
        break;
      case "kalimba":
        this.voiceKarplus(ctx, "kalimba", freq, t0, Math.min(1.1, dur + 0.25), v, pan, target, warmth, 0, 4.6, 0.32);
        break;
      case "marimba":
        this.voiceMarimba(ctx, freq, t0, dur, v, pan, target);
        break;
      case "musicbox":
        this.voiceMusicBox(ctx, freq, t0, dur, v, pan, target);
        break;
      case "celesta":
        this.voiceCelesta(ctx, freq, t0, dur, v, pan, target);
        break;
      case "bells":
        this.voiceBell(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "moonBell":
        this.voiceMoonBell(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "shakuhachi":
        this.voiceWind(ctx, freq, t0, dur, v, pan, target, true, warmth);
        break;
      case "flute":
        this.voiceWind(ctx, freq, t0, dur, v, pan, target, false, warmth);
        break;
      case "ocarina":
        this.voiceOcarina(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "accordion":
        this.voiceAccordion(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "glass":
        this.voiceGlass(ctx, freq, t0, dur, v, pan, target);
        break;
    }
  }

  private voiceKarplus(
    ctx: AudioContext,
    family: PluckFamily,
    freq: number,
    t0: number,
    dur: number,
    vel: number,
    pan: number,
    target: AudioNode,
    warmth: number,
    bend: number,
    brightMul: number,
    reverbSend: number,
  ) {
    const { buf, baseFreq } = this.getPluckBuffer(ctx, family, freq);
    const rate = clamp(freq / baseFreq, 0.25, 4.0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (bend > 0.001) {
      src.playbackRate.setValueAtTime(rate * (1 + bend), t0);
      src.playbackRate.exponentialRampToValueAtTime(rate, t0 + 0.038);
    } else {
      src.playbackRate.setValueAtTime(rate, t0);
    }

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(clamp(freq * brightMul * warmth, 320, 7400), t0);
    lp.frequency.exponentialRampToValueAtTime(clamp(freq * 1.65 * warmth, 260, 4200), t0 + Math.min(dur + 0.3, 1.1));
    lp.Q.value = family === "oud" ? 1.4 : family === "shamisen" ? 1.2 : 0.7;

    const out = ctx.createGain();
    const maxBufDur = buf.duration / rate;
    const end = t0 + Math.min(maxBufDur - 0.02, Math.max(0.32, dur + 0.52));
    const peak = vel * (family === "harp" ? 0.36 : family === "kalimba" ? 0.38 : 0.35);
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(peak, t0 + 0.005);
    out.gain.exponentialRampToValueAtTime(0.0001, Math.max(t0 + 0.08, end));

    src.connect(lp);
    lp.connect(out);
    this.route(out, target, pan, reverbSend);

    src.start(t0);
    src.stop(Math.max(t0 + 0.1, end + 0.03));
  }

  private voicePiano(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(clamp(freq * 5.2 * warmth, 480, 7200), t0);
    lp.frequency.exponentialRampToValueAtTime(clamp(freq * 1.85 * warmth, 320, 3800), t0 + Math.min(dur, 1.35));
    lp.Q.value = 0.7;

    const o1 = ctx.createOscillator();
    this.applyWave(o1, ctx, "uprightPiano", "triangle");
    o1.frequency.setValueAtTime(freq, t0);

    const o2 = ctx.createOscillator();
    this.applyWave(o2, ctx, "uprightPiano", "sine");
    o2.frequency.setValueAtTime(freq * 1.0009, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.42;

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(out);

    const end = t0 + dur + 0.68;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.33, t0 + 0.01);
    out.gain.exponentialRampToValueAtTime(vel * 0.14, t0 + Math.min(0.42, dur * 0.45));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.36);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
  }

  private voiceFeltPiano(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(clamp(freq * 3.1 * warmth, 320, 3400), t0);
    lp.frequency.exponentialRampToValueAtTime(clamp(freq * 1.35 * warmth, 240, 1800), t0 + Math.min(dur, 1.5));
    lp.Q.value = 0.55;

    const o1 = ctx.createOscillator();
    this.applyWave(o1, ctx, "feltPiano", "sine");
    o1.frequency.setValueAtTime(freq, t0);

    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.setValueAtTime(freq * 0.9992, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.28;

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(out);

    // Subtle soft felt-hammer thump on attack.
    if (this.pinkNoise) {
      const thump = ctx.createBufferSource();
      thump.buffer = this.pinkNoise;
      const tlp = ctx.createBiquadFilter();
      tlp.type = "lowpass";
      tlp.frequency.value = 480;
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.0001, t0);
      tg.gain.linearRampToValueAtTime(vel * 0.045, t0 + 0.006);
      tg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.032);
      thump.connect(tlp);
      tlp.connect(tg);
      tg.connect(out);
      thump.start(t0);
      thump.stop(t0 + 0.045);
    }

    const end = t0 + dur + 0.85;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.36, t0 + 0.02);
    out.gain.exponentialRampToValueAtTime(vel * 0.16, t0 + Math.min(0.5, dur * 0.5));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.42);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
  }

  private voiceRhodes(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(clamp(freq * 3.8 * warmth, 360, 4200), t0);

    const o1 = ctx.createOscillator();
    this.applyWave(o1, ctx, "rhodes", "sine");
    o1.frequency.setValueAtTime(freq, t0);

    // Signature soft Rhodes bell tine.
    const tine = ctx.createOscillator();
    tine.type = "sine";
    tine.frequency.setValueAtTime(freq * 4, t0);
    const tineG = ctx.createGain();
    tineG.gain.setValueAtTime(vel * 0.11, t0);
    tineG.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.16);

    // Subtle warm tremolo.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 3.6;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.036;
    lfo.connect(lfoG);
    lfoG.connect(out.gain);

    o1.connect(lp);
    tine.connect(tineG);
    tineG.connect(lp);
    lp.connect(out);

    const end = t0 + dur + 0.72;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.34, t0 + 0.015);
    out.gain.exponentialRampToValueAtTime(vel * 0.18, t0 + dur * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.34);
    o1.start(t0);
    tine.start(t0);
    lfo.start(t0);
    o1.stop(end + 0.05);
    tine.stop(t0 + 0.2);
    lfo.stop(end + 0.05);
  }

  private voiceMarimba(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode) {
    const out = ctx.createGain();
    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.setValueAtTime(freq * 4, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.22, t0);
    g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);

    o1.connect(out);
    o2.connect(g2);
    g2.connect(out);

    const end = t0 + Math.max(0.28, Math.min(0.75, dur + 0.25));
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.4, t0 + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.24);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(t0 + 0.1);
  }

  private voiceMusicBox(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode) {
    const out = ctx.createGain();
    const f = freq < 440 ? freq * 2 : freq;
    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(f, t0);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.setValueAtTime(f * 2.756, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.14, t0);
    g2.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.22);

    o1.connect(out);
    o2.connect(g2);
    g2.connect(out);

    const end = t0 + Math.max(0.7, dur + 0.8);
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.26, t0 + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.48);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(t0 + 0.26);
  }

  private voiceCelesta(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode) {
    const out = ctx.createGain();
    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.18, t0);
    g2.gain.exponentialRampToValueAtTime(0.004, t0 + 0.4);
    const o3 = ctx.createOscillator();
    o3.type = "sine";
    o3.frequency.setValueAtTime(freq * 3.01, t0);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.06, t0);
    g3.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);

    o1.connect(out);
    o2.connect(g2);
    g2.connect(out);
    o3.connect(g3);
    g3.connect(out);

    const end = t0 + Math.max(0.9, dur + 0.9);
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.27, t0 + 0.009);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.54);
    o1.start(t0);
    o2.start(t0);
    o3.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
    o3.stop(t0 + 0.24);
  }

  private voiceBell(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const partials: [number, number, number][] = [
      [1, 0.5, 1.0],
      [2, 0.24 * warmth, 0.65],
      [2.41, 0.14 * warmth, 0.45],
      [3.02, 0.09 * warmth, 0.3],
    ];
    const totalDur = Math.max(1.0, dur + 1.1);
    for (const [ratio, amp, decayMul] of partials) {
      const f = freq * ratio;
      if (f > 11000) continue;
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      const end = t0 + totalDur * decayMul;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vel * amp * 0.42, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g);
      g.connect(out);
      o.start(t0);
      o.stop(end + 0.04);
    }
    this.route(out, target, pan, 0.56);
  }

  private voiceMoonBell(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const partials: [number, number, number][] = [
      [1, 0.52, 1.0],
      [2.002, 0.22 * warmth, 0.72],
      [2.756, 0.11 * warmth, 0.42],
      [4.01, 0.05 * warmth, 0.24],
    ];
    const totalDur = Math.max(1.15, dur + 1.25);
    for (const [ratio, amp, decayMul] of partials) {
      const f = freq * ratio;
      if (f > 10500) continue;
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      const end = t0 + totalDur * decayMul;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vel * amp * 0.38, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g);
      g.connect(out);
      o.start(t0);
      o.stop(end + 0.04);
    }
    this.route(out, target, pan, 0.6);
  }

  private voiceWind(
    ctx: AudioContext,
    freq: number,
    t0: number,
    dur: number,
    vel: number,
    pan: number,
    target: AudioNode,
    breathy: boolean,
    warmth: number,
  ) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(clamp(freq * (breathy ? 3.1 : 3.6) * warmth, 380, 4600), t0);

    const o1 = ctx.createOscillator();
    this.applyWave(o1, ctx, "flute", "sine");
    o1.frequency.setValueAtTime(breathy ? freq * 0.985 : freq, t0);
    if (breathy) o1.frequency.exponentialRampToValueAtTime(freq, t0 + 0.08);

    // Gentle delayed vibrato.
    const vib = ctx.createOscillator();
    vib.frequency.value = breathy ? 4.4 : 5.1;
    const vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0, t0);
    vibG.gain.linearRampToValueAtTime(freq * 0.0085, t0 + Math.min(0.45, dur * 0.5));
    vib.connect(vibG);
    vibG.connect(o1.frequency);

    o1.connect(lp);

    // Airy breath chiff.
    if (this.pinkNoise) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.pinkNoise;
      noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = clamp(freq * 2.1, 450, 3800);
      bp.Q.value = breathy ? 3.2 : 5.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.linearRampToValueAtTime(vel * (breathy ? 0.07 : 0.032), t0 + 0.05);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.18);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      noise.start(t0);
      noise.stop(t0 + dur + 0.25);
    }

    lp.connect(out);
    const att = Math.min(0.14, dur * 0.28);
    const end = t0 + dur + 0.35;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.3, t0 + att);
    out.gain.setValueAtTime(vel * 0.27, t0 + Math.max(att + 0.02, dur * 0.8));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.45);
    o1.start(t0);
    vib.start(t0);
    o1.stop(end + 0.04);
    vib.stop(end + 0.04);
  }

  private voiceOcarina(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.06 * warmth;

    const vib = ctx.createOscillator();
    vib.frequency.value = 5.4;
    const vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0, t0);
    vibG.gain.linearRampToValueAtTime(freq * 0.007, t0 + 0.3);
    vib.connect(vibG);
    vibG.connect(o1.frequency);

    o1.connect(out);
    o2.connect(g2);
    g2.connect(out);

    const end = t0 + dur + 0.32;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.3, t0 + 0.045);
    out.gain.setValueAtTime(vel * 0.25, t0 + Math.max(0.08, dur * 0.82));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.42);
    o1.start(t0);
    o2.start(t0);
    vib.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
    vib.stop(end + 0.04);
  }

  private voiceAccordion(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(clamp(freq * 3.3 * warmth, 380, 3200), t0);
    lp.Q.value = 1.0;

    const o1 = ctx.createOscillator();
    this.applyWave(o1, ctx, "accordion", "triangle");
    o1.frequency.setValueAtTime(freq * 0.9975, t0);
    const o2 = ctx.createOscillator();
    this.applyWave(o2, ctx, "accordion", "triangle");
    o2.frequency.setValueAtTime(freq * 1.0025, t0);

    const g1 = ctx.createGain();
    g1.gain.value = 0.5;
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;

    o1.connect(g1);
    g1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(out);

    const end = t0 + dur + 0.32;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.24, t0 + 0.065);
    out.gain.setValueAtTime(vel * 0.22, t0 + Math.max(0.1, dur * 0.85));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.36);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
  }

  private voiceGlass(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode) {
    const out = ctx.createGain();
    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.setValueAtTime(freq * 2.002, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.14;

    o1.connect(out);
    o2.connect(g2);
    g2.connect(out);

    const att = Math.min(0.28, dur * 0.4);
    const end = t0 + dur + 0.85;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.24, t0 + att);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.6);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
  }

  playPad(freqs: number[], time: number, dur: number, vel: number, target: AudioNode, style: PadStyle, warmth = 1) {
    const ctx = this.ctx;
    if (!ctx || style === "none" || !freqs.length || vel <= 0.001) return;
    const t0 = Math.max(ctx.currentTime, time);
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    const cutoff = style === "glass" ? 2400 : style === "airy" ? 1900 : style === "strings" ? 1480 : style === "deep" ? 760 : 1200;
    lp.frequency.setValueAtTime(cutoff * warmth, t0);
    lp.Q.value = style === "airy" ? 1.0 : 0.6;
    lp.connect(out);

    const att = Math.min(dur * 0.42, 1.3);
    const rel = Math.min(dur * 0.45, 1.6);
    const end = t0 + dur + rel;
    const peak = (vel * 0.15) / Math.sqrt(freqs.length);

    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(peak, t0 + att);
    out.gain.setValueAtTime(peak * 0.92, t0 + Math.max(att + 0.05, dur));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, 0, style === "glass" || style === "airy" ? 0.54 : 0.38);

    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      if (f < 40 || f > 4200) continue;
      const o = ctx.createOscillator();
      if (style === "strings") {
        this.applyWave(o, ctx, "strings", "triangle");
      } else {
        o.type = style === "glass" || style === "deep" ? "sine" : "triangle";
      }
      o.frequency.setValueAtTime(f * (1 + (i % 2 === 0 ? -0.0022 : 0.0022)), t0);
      o.connect(lp);
      o.start(t0);
      o.stop(end + 0.05);
    }
  }

  playBass(freq: number, time: number, dur: number, vel: number, target: AudioNode, style: BassStyle) {
    const ctx = this.ctx;
    if (!ctx || style === "none" || freq < 28 || vel <= 0.001) return;
    const t0 = Math.max(ctx.currentTime, time);
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = style === "pizzicato" ? 620 : style === "drone" ? 420 : 380;

    const o = ctx.createOscillator();
    o.type = style === "softSine" || style === "warmSub" ? "sine" : "triangle";
    o.frequency.setValueAtTime(freq, t0);
    o.connect(lp);
    lp.connect(out);

    const end = style === "pizzicato" ? t0 + Math.min(0.6, dur) : t0 + dur + 0.35;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.34, t0 + (style === "drone" ? 0.14 : 0.014));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, 0, style === "pizzicato" ? 0.18 : 0.12);
    o.start(t0);
    o.stop(end + 0.04);
  }

  playPerc(style: PercStyle, time: number, accent: boolean, vel: number, target: AudioNode) {
    const ctx = this.ctx;
    if (!ctx || style === "none" || vel <= 0.001) return;
    const t0 = Math.max(ctx.currentTime, time);
    const v = clamp(vel * (accent ? 1 : 0.6), 0.005, 0.5);

    switch (style) {
      case "woodblock": {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(accent ? 760 : 620, t0);
        o.frequency.exponentialRampToValueAtTime(accent ? 520 : 440, t0 + 0.045);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(v * 0.24, t0 + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
        o.connect(g);
        this.route(g, target, accent ? -0.14 : 0.14, 0.28);
        o.start(t0);
        o.stop(t0 + 0.09);
        break;
      }
      case "taiko":
      case "handDrum": {
        const low = style === "taiko";
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(accent ? (low ? 132 : 195) : low ? 185 : 275, t0);
        o.frequency.exponentialRampToValueAtTime(accent ? (low ? 68 : 112) : low ? 110 : 168, t0 + 0.14);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(v * (accent ? 0.34 : 0.2), t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (low ? 0.24 : 0.16));
        o.connect(g);
        this.route(g, target, accent ? 0 : 0.16, 0.25);
        o.start(t0);
        o.stop(t0 + 0.28);
        break;
      }
      case "shaker":
      case "lofiBrush":
      case "railPulse": {
        if (!this.whiteNoise) return;
        const n = ctx.createBufferSource();
        n.buffer = this.whiteNoise;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = style === "shaker" ? 5600 : style === "railPulse" ? 2600 : 3400;
        bp.Q.value = style === "railPulse" ? 2.4 : 1.8;
        const g = ctx.createGain();
        const dur = style === "railPulse" ? 0.055 : 0.065;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(v * 0.14, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        n.connect(bp);
        bp.connect(g);
        this.route(g, target, accent ? -0.18 : 0.18, 0.14);
        n.start(t0);
        n.stop(t0 + dur + 0.02);
        if (style === "lofiBrush" && accent) {
          // Soft lo-fi kick thump on downbeats.
          const k = ctx.createOscillator();
          k.type = "sine";
          k.frequency.setValueAtTime(108, t0);
          k.frequency.exponentialRampToValueAtTime(48, t0 + 0.11);
          const kg = ctx.createGain();
          kg.gain.setValueAtTime(0.0001, t0);
          kg.gain.linearRampToValueAtTime(v * 0.3, t0 + 0.005);
          kg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
          k.connect(kg);
          this.route(kg, target, 0, 0);
          k.start(t0);
          k.stop(t0 + 0.18);
        }
        break;
      }
      case "clockTick": {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(accent ? 1950 : 1480, t0);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(v * 0.11, t0 + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.028);
        o.connect(g);
        this.route(g, target, accent ? -0.2 : 0.2, 0.16);
        o.start(t0);
        o.stop(t0 + 0.035);
        break;
      }
      case "kalimbaTap": {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(accent ? 330 : 495, t0);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(v * 0.18, t0 + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
        o.connect(g);
        this.route(g, target, accent ? -0.22 : 0.22, 0.3);
        o.start(t0);
        o.stop(t0 + 0.11);
        break;
      }
      case "windChime": {
        const freqs = accent ? [2093, 2637] : [1760];
        for (let i = 0; i < freqs.length; i++) {
          const o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.setValueAtTime(freqs[i], t0 + i * 0.045);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0 + i * 0.045);
          g.gain.linearRampToValueAtTime(v * 0.09, t0 + i * 0.045 + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.045 + 0.85);
          o.connect(g);
          this.route(g, target, (i - 0.5) * 0.35, 0.58);
          o.start(t0 + i * 0.045);
          o.stop(t0 + i * 0.045 + 0.9);
        }
        break;
      }
    }
  }
}
