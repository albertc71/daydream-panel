// Shared Web Audio foundation for Daydream: lazy AudioContext lifecycle,
// master compressor & procedural reverb, noise buffers, and cozy acoustic voices.

export type AudioBus = "music" | "sfx" | "ambient";

export type LeadInstrument =
  | "shakuhachi"
  | "koto"
  | "musicbox"
  | "rhodes"
  | "piano"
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

/** Deterministic fast PRNG for reproducible smooth noise buffers. */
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
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private whiteBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;

  // Each option starts silent until its own preference arrives.
  private active = false;
  private musicOn = false;
  private soundOn = false;
  private sleepTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private reverbWet = 0.28;
  private recentHits = new Map<string, number>();

  constructor(private stateChanged: () => void) {}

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

  get sfxOutput(): GainNode | null {
    return this.sfxGain;
  }

  get ambientOutput(): GainNode | null {
    return this.ambientGain;
  }

  get reverbInput(): ConvolverNode | null {
    return this.reverbNode;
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

  setActive(active: boolean) {
    this.active = active;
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

  /** Gently dip the soundtrack for a moment so a fanfare or thunder shines. */
  duckMusic(level = 0.62, holdSec = 1.2) {
    const ctx = this.ctx;
    const node = this.musicDuck;
    if (!ctx || !node || !this.musicOn || !this.active) return;
    const now = ctx.currentTime;
    try {
      node.gain.cancelScheduledValues(now);
      node.gain.setValueAtTime(node.gain.value, now);
      node.gain.linearRampToValueAtTime(clamp(level, 0.25, 1), now + 0.14);
      node.gain.setValueAtTime(clamp(level, 0.25, 1), now + 0.14 + holdSec);
      node.gain.linearRampToValueAtTime(1, now + 0.14 + holdSec + 0.9);
    } catch {
      // Ignore on teardown.
    }
  }

  destroy() {
    this.destroyed = true;
    if (this.sleepTimer) clearTimeout(this.sleepTimer);
    if (this.ctx) this.ctx.onstatechange = null;
    const ctx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.musicDuck = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.reverbNode = null;
    this.reverbGain = null;
    this.whiteBuf = null;
    this.pinkBuf = null;
    this.brownBuf = null;
    if (ctx && ctx.state !== "closed") {
      try {
        void ctx.close().catch(() => {});
      } catch {
        // Ignore close errors.
      }
    }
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

    // Lush algorithmic room/hall reverb shared by music and musical SFX.
    const reverb = ctx.createConvolver();
    reverb.buffer = this.buildImpulse(ctx, 2.0, 2.8);
    const reverbLP = ctx.createBiquadFilter();
    reverbLP.type = "lowpass";
    reverbLP.frequency.value = 3400;
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = this.reverbWet;
    reverb.connect(reverbLP);
    reverbLP.connect(reverbGain);
    reverbGain.connect(comp);

    const musicGain = ctx.createGain();
    musicGain.gain.value = this.active && this.musicOn ? 0.4 : 0;
    musicGain.connect(comp);

    const musicDuck = ctx.createGain();
    musicDuck.gain.value = 1;
    musicDuck.connect(musicGain);

    const sfxGain = ctx.createGain();
    sfxGain.gain.value = this.active && this.soundOn ? 0.72 : 0;
    sfxGain.connect(comp);

    const ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.42;
    ambientGain.connect(sfxGain);

    this.masterGain = master;
    this.musicGain = musicGain;
    this.musicDuck = musicDuck;
    this.sfxGain = sfxGain;
    this.ambientGain = ambientGain;
    this.reverbNode = reverb;
    this.reverbGain = reverbGain;
  }

  private syncGains(seconds: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.sleepTimer) clearTimeout(this.sleepTimer);
    this.sleepTimer = null;
    if (!this.wanted && ctx.state === "running") {
      this.sleepTimer = setTimeout(() => {
        this.sleepTimer = null;
        this.suspend(ctx);
      }, seconds * 1000 + 40);
    }
    // The reverb has its own send, outside the two dry gains.
    if (this.masterGain) rampParam(this.masterGain.gain, this.wanted ? 0.78 : 0, now, seconds);
    if (this.musicGain) rampParam(this.musicGain.gain, this.active && this.musicOn ? 0.4 : 0, now, seconds);
    if (this.sfxGain) rampParam(this.sfxGain.gain, this.active && this.soundOn ? 0.72 : 0, now, seconds);
  }

  private buildImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const buf = ctx.createBuffer(2, len, rate);
    const rng = makeNoiseRng(0x5a17d9);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay) * Math.min(1, i / (rate * 0.018));
        const raw = rng();
        // Smooth damping so tail stays warm and silky.
        lp = lp * 0.58 + raw * 0.42;
        data[i] = lp * env * 0.45;
      }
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

  /** Route a voice cleanly to a target node with optional stereo pan and reverb send. */
  route(source: AudioNode, target: AudioNode, pan = 0, sendReverb = 0.25) {
    const ctx = this.ctx;
    if (!ctx) return;
    let out: AudioNode = source;
    if (Math.abs(pan) > 0.01 && typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -0.9, 0.9);
      source.connect(p);
      out = p;
    }
    out.connect(target);
    if (sendReverb > 0.01 && this.reverbNode) {
      const send = ctx.createGain();
      send.gain.value = clamp(sendReverb, 0, 1);
      out.connect(send);
      send.connect(this.reverbNode);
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
      case "rhodes":
        this.voiceRhodes(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "koto":
        this.voicePluck(ctx, freq, t0, dur, v, pan, target, 1.0, warmth, 0.015);
        break;
      case "shamisen":
        this.voicePluck(ctx, freq, t0, dur * 0.72, v, pan, target, 1.4, warmth, 0.024);
        break;
      case "oud":
        this.voiceOud(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "harp":
        this.voiceHarp(ctx, freq, t0, dur, v, pan, target, warmth);
        break;
      case "kalimba":
        this.voiceKalimba(ctx, freq, t0, dur, v, pan, target);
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

  private voicePiano(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(7200, freq * (4.5 * warmth)), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(320, freq * (1.7 * warmth)), t0 + Math.min(dur, 1.4));
    lp.Q.value = 0.7;

    const o1 = ctx.createOscillator();
    o1.type = "triangle";
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.26, t0);
    g2.gain.exponentialRampToValueAtTime(0.02, t0 + Math.max(0.2, dur * 0.6));

    const o3 = ctx.createOscillator();
    o3.type = "sine";
    o3.frequency.setValueAtTime(freq * 3, t0);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.08, t0);
    g3.gain.exponentialRampToValueAtTime(0.004, t0 + Math.max(0.12, dur * 0.35));

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    o3.connect(g3);
    g3.connect(lp);
    lp.connect(out);

    const end = t0 + dur + 0.65;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.34, t0 + 0.012);
    out.gain.exponentialRampToValueAtTime(vel * 0.14, t0 + Math.min(0.4, dur * 0.45));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.36);
    o1.start(t0);
    o2.start(t0);
    o3.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
    o3.stop(end + 0.04);
  }

  private voiceRhodes(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(4400, freq * 4 * warmth), t0);

    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);

    // Signature soft Rhodes bell tine.
    const tine = ctx.createOscillator();
    tine.type = "sine";
    tine.frequency.setValueAtTime(freq * 4, t0);
    const tineG = ctx.createGain();
    tineG.gain.setValueAtTime(vel * 0.12, t0);
    tineG.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.16);

    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(freq * 2, t0);
    const bodyG = ctx.createGain();
    bodyG.gain.setValueAtTime(0.11, t0);

    // Subtle warm tremolo.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 3.8;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.04;
    lfo.connect(lfoG);
    lfoG.connect(out.gain);

    o1.connect(lp);
    tine.connect(tineG);
    tineG.connect(lp);
    body.connect(bodyG);
    bodyG.connect(lp);
    lp.connect(out);

    const end = t0 + dur + 0.7;
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.34, t0 + 0.015);
    out.gain.exponentialRampToValueAtTime(vel * 0.18, t0 + dur * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.34);
    o1.start(t0);
    tine.start(t0);
    body.start(t0);
    lfo.start(t0);
    o1.stop(end + 0.05);
    tine.stop(t0 + 0.2);
    body.stop(end + 0.05);
    lfo.stop(end + 0.05);
  }

  private voicePluck(
    ctx: AudioContext,
    freq: number,
    t0: number,
    dur: number,
    vel: number,
    pan: number,
    target: AudioNode,
    bright: number,
    warmth: number,
    bend: number,
  ) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(7600, freq * 5.2 * bright * warmth), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.45), t0 + Math.min(dur, 0.75));
    lp.Q.value = 1.4;

    const o1 = ctx.createOscillator();
    o1.type = "sawtooth";
    o1.frequency.setValueAtTime(freq * (1 + bend), t0);
    o1.frequency.exponentialRampToValueAtTime(freq, t0 + 0.035);

    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.setValueAtTime(freq, t0);

    const g1 = ctx.createGain();
    g1.gain.value = 0.42;
    const g2 = ctx.createGain();
    g2.gain.value = 0.65;

    o1.connect(g1);
    g1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(out);

    const end = t0 + Math.max(0.35, dur + 0.45);
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.34, t0 + 0.007);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.32);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
  }

  private voiceOud(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    // Double-course woody string with warm resonance.
    const out = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    bp.type = "lowpass";
    bp.frequency.setValueAtTime(Math.min(5400, freq * 4.4 * warmth), t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.3), t0 + 0.6);
    bp.Q.value = 1.8;

    const o1 = ctx.createOscillator();
    o1.type = "triangle";
    o1.frequency.setValueAtTime(freq * 1.002, t0);
    const o2 = ctx.createOscillator();
    o2.type = "sawtooth";
    o2.frequency.setValueAtTime(freq * 0.998, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.32;

    o1.connect(bp);
    o2.connect(g2);
    g2.connect(bp);
    bp.connect(out);

    const end = t0 + Math.max(0.45, dur + 0.45);
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.35, t0 + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.36);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
  }

  private voiceHarp(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode, warmth: number) {
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(6800, freq * 5 * warmth), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.5), t0 + 1.1);

    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.24, t0);
    g2.gain.exponentialRampToValueAtTime(0.01, t0 + 0.5);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(out);

    const end = t0 + Math.max(0.8, dur + 0.85);
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.32, t0 + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.48);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.05);
    o2.stop(end + 0.05);
  }

  private voiceKalimba(ctx: AudioContext, freq: number, t0: number, dur: number, vel: number, pan: number, target: AudioNode) {
    const out = ctx.createGain();
    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.setValueAtTime(freq * 2.92, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.18, t0);
    g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.08);

    o1.connect(out);
    o2.connect(g2);
    g2.connect(out);

    const end = t0 + Math.max(0.4, Math.min(1.1, dur + 0.4));
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(vel * 0.36, t0 + 0.005);
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, pan, 0.3);
    o1.start(t0);
    o2.start(t0);
    o1.stop(end + 0.04);
    o2.stop(t0 + 0.12);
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
    lp.frequency.setValueAtTime(Math.min(4800, freq * (breathy ? 3.2 : 3.8) * warmth), t0);

    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.setValueAtTime(breathy ? freq * 0.985 : freq, t0);
    if (breathy) o1.frequency.exponentialRampToValueAtTime(freq, t0 + 0.08);

    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g2 = ctx.createGain();
    g2.gain.value = breathy ? 0.12 : 0.16;

    // Gentle delayed vibrato.
    const vib = ctx.createOscillator();
    vib.frequency.value = breathy ? 4.4 : 5.2;
    const vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0, t0);
    vibG.gain.linearRampToValueAtTime(freq * 0.009, t0 + Math.min(0.45, dur * 0.5));
    vib.connect(vibG);
    vibG.connect(o1.frequency);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);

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
      ng.gain.linearRampToValueAtTime(vel * (breathy ? 0.075 : 0.032), t0 + 0.05);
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
    o2.start(t0);
    vib.start(t0);
    o1.stop(end + 0.04);
    o2.stop(end + 0.04);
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
    lp.frequency.setValueAtTime(Math.min(3400, freq * 3.5 * warmth), t0);
    lp.Q.value = 1.2;

    const o1 = ctx.createOscillator();
    o1.type = "sawtooth";
    o1.frequency.setValueAtTime(freq * 0.997, t0);
    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.setValueAtTime(freq * 1.003, t0);

    const g1 = ctx.createGain();
    g1.gain.value = 0.32;
    const g2 = ctx.createGain();
    g2.gain.value = 0.55;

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
    const cutoff = style === "glass" ? 2400 : style === "airy" ? 1900 : style === "strings" ? 1550 : style === "deep" ? 760 : 1200;
    lp.frequency.setValueAtTime(cutoff * warmth, t0);
    lp.Q.value = style === "airy" ? 1.1 : 0.6;
    lp.connect(out);

    const att = Math.min(dur * 0.42, 1.3);
    const rel = Math.min(dur * 0.45, 1.6);
    const end = t0 + dur + rel;
    const peak = (vel * 0.16) / Math.sqrt(freqs.length);

    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(peak, t0 + att);
    out.gain.setValueAtTime(peak * 0.92, t0 + Math.max(att + 0.05, dur));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    this.route(out, target, 0, style === "glass" || style === "airy" ? 0.56 : 0.4);

    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      if (f < 40 || f > 4200) continue;
      const o = ctx.createOscillator();
      o.type = style === "strings" ? "sawtooth" : style === "glass" || style === "deep" ? "sine" : "triangle";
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
          kg.connect(target);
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
