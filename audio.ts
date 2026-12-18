// Unified Daydream audio facade: coordinates the shared Web Audio core,
// 30-scene procedural soundtrack, ambient weather beds, and interactive SFX.

import { SoundCore } from "./sound-core";
import { type LifeSoundKind, SoundFxEngine, type VoiceMood } from "./sound-fx";
import { SoundtrackEngine } from "./soundtrack";
import type { Hour, Scene, SpotKind, Weather } from "./world";

type SoundScene = Pick<Scene, "kind" | "hour" | "weather" | "seed" | "W" | "H" | "u" | "wind" | "climate" | "wx" | "water">;

export class DaydreamAudio {
  readonly core: SoundCore;
  readonly soundtrack: SoundtrackEngine;
  readonly fx: SoundFxEngine;

  private currentScene: SoundScene | null = null;
  private scored: SoundScene | null = null;
  private showering = false;
  private cloudRain = false;
  private gust = 0;
  private lastGustNorm = 0;

  constructor() {
    this.core = new SoundCore(() => this.soundtrack.syncScheduler(), () => {
      this.soundtrack.release();
      this.fx.ambient.destroy();
      this.lastGustNorm = 0;
    });
    this.soundtrack = new SoundtrackEngine(this.core);
    this.fx = new SoundFxEngine(this.core);
  }

  unlock() {
    if (this.core.isRunning || !this.core.ensure()) return;
    this.sync();
  }

  private sync() {
    const scene = this.currentScene;
    if (scene && this.core.isActive && this.core.context) {
      if (this.core.isMusicOn && this.scored !== scene) {
        this.soundtrack.setScene(scene);
        this.scored = scene;
      }
      if (this.core.isSoundOn) {
        this.fx.ambient.ensureStarted();
        this.fx.ambient.update(scene, this.showering, this.cloudRain, this.gust);
      }
    }
    this.soundtrack.syncScheduler();
  }

  setActive(active: boolean, collapsed = false) {
    this.core.setActive(active, collapsed);
    if (active) this.core.ensure();
    this.sync();
  }

  setMusic(on: boolean) {
    if (on === this.core.isMusicOn) return;
    this.core.setMusic(on);
    if (on) this.core.ensure();
    this.sync();
  }

  setSound(on: boolean, chime = false) {
    if (on === this.core.isSoundOn) return;
    this.core.setSound(on);
    if (on) this.core.ensure();
    this.sync();
    if (on && chime) this.fx.playSkySparkle(0.5, 0.35);
  }

  setScene(scene: Scene, announceSound = false) {
    const prev = this.currentScene;
    // Never retain a painted scene: it owns every layer, cloud and animation closure.
    const { kind, hour, weather, seed, W, H, u, wind, climate, wx, water } = scene;
    this.currentScene = { kind, hour, weather, seed, W, H, u, wind, climate, wx, water };
    if (prev && prev.kind === kind && prev.hour === hour && prev.weather === weather && prev.seed === seed) {
      if (this.scored === prev) this.scored = this.currentScene;
    }
    this.sync();
    if (announceSound && prev) {
      if (prev.kind !== kind) this.fx.playSceneChange();
      else if (prev.weather !== weather) this.fx.playWeatherChange(weather);
    }
  }

  updateAtmosphere(scene: Scene, showering: boolean, cloudRain: boolean, gust: number) {
    const changed = showering !== this.showering || cloudRain !== this.cloudRain;
    this.showering = showering;
    this.cloudRain = cloudRain;
    this.gust = gust;
    if (!this.core.context || !this.core.isSoundOn || !this.core.isActive) return;
    if (changed) {
      this.fx.ambient.update(scene, showering, cloudRain, gust);
    }
    const u = Math.max(0.5, scene.u);
    const gustNorm = Math.abs(gust) > 1.2 * u ? Math.min(1, Math.abs(gust) / (30 * u)) : 0;
    if (Math.abs(gustNorm - this.lastGustNorm) > 0.05 || (gustNorm === 0 && this.lastGustNorm !== 0)) {
      this.lastGustNorm = gustNorm;
      this.fx.ambient.setGust(gustNorm);
    }
  }

  private normX(x?: number): number {
    if (typeof x !== "number" || !this.currentScene) return 0.5;
    return Math.max(0, Math.min(1, x / Math.max(1, this.currentScene.W)));
  }

  private normY(y?: number): number {
    if (typeof y !== "number" || !this.currentScene) return 0.35;
    return Math.max(0, Math.min(1, y / Math.max(1, this.currentScene.H)));
  }

  // --- Convenience wrappers taking scene pixel coordinates ------------------------------

  species(speciesId: string, mood: VoiceMood, x?: number, combo = 1) {
    this.fx.playSpeciesVoice(speciesId, mood, this.normX(x), combo);
  }

  pickup(speciesId: string, x?: number) {
    this.fx.playPickup(speciesId, this.normX(x));
  }

  toss(x?: number, speedNorm = 0.6) {
    this.fx.playToss(this.normX(x), speedNorm);
  }

  wallBounce(x?: number) {
    this.fx.playWallBounce(this.normX(x));
  }

  land(x: number, hard: boolean, flung: boolean) {
    this.fx.playLand(this.normX(x), hard, flung);
  }

  hug(x?: number) {
    this.fx.playHug(this.normX(x));
  }

  nap(speciesId: string, x?: number) {
    this.fx.playNap(speciesId, this.normX(x));
  }

  dance(speciesId: string, x?: number) {
    this.fx.playDance(speciesId, this.normX(x));
  }

  evolveStart(x?: number) {
    this.fx.playEvolveStart(this.normX(x));
  }

  evolveComplete(x?: number) {
    this.fx.playEvolveComplete(this.normX(x));
  }

  treat(x?: number) {
    this.fx.playTreatDrop(this.normX(x));
  }

  eatFinish(speciesId: string, x?: number) {
    this.fx.playEatFinish(speciesId, this.normX(x));
  }

  ideaSpark(speciesId: string | null, x?: number) {
    this.fx.playIdeaSpark(speciesId, this.normX(x));
  }

  chat(speciesA: string, speciesB: string, x?: number) {
    this.fx.playChat(speciesA, speciesB, this.normX(x));
  }

  spot(kind: SpotKind, x?: number, extra = false) {
    this.fx.playSpot(kind, this.normX(x), extra);
  }

  life(kind: LifeSoundKind, x?: number) {
    this.fx.playLife(kind, this.normX(x));
  }

  celestial(kind: "sun" | "moon", hour: Hour, x?: number) {
    this.fx.playCelestial(kind, hour, this.normX(x));
  }

  cloudRainTap(x?: number) {
    this.fx.playCloudRain(this.normX(x));
  }

  makeCloud(x?: number) {
    this.fx.playMakeCloud(this.normX(x));
  }

  wish(x?: number) {
    this.fx.playWish(this.normX(x));
  }

  shootingStar(x?: number) {
    this.fx.playShootingStar(this.normX(x));
  }

  lightning(x?: number) {
    this.fx.playLightning(this.normX(x));
  }

  aurora(x?: number) {
    this.fx.playAurora(this.normX(x));
  }

  windGust(x?: number, strengthNorm = 0.5) {
    this.fx.playWindGust(this.normX(x), strengthNorm);
  }

  flowerBloom(x?: number, ring = false) {
    this.fx.playFlowerBloom(this.normX(x), ring);
  }

  flowerPluck(x?: number) {
    this.fx.playFlowerPluck(this.normX(x));
  }

  snowman(x?: number, tap = false) {
    this.fx.playSnowman(this.normX(x), tap);
  }

  waterSplash(x?: number, size = 1) {
    this.fx.playWaterSplash(this.normX(x), size);
  }

  fishJump(x?: number) {
    this.fx.playFishJump(this.normX(x));
  }

  skySparkle(x?: number, y?: number) {
    this.fx.playSkySparkle(this.normX(x), this.normY(y));
  }

  weatherChange(weather: Weather) {
    this.fx.playWeatherChange(weather);
  }

  surpriseStart(id: string, x?: number) {
    const nx = this.normX(x);
    this.fx.playSurpriseStart(id, nx);
    this.soundtrack.playStoryMotif(id, nx);
  }

  surpriseCue(cue: string, x?: number) {
    this.fx.playSurpriseCue(cue, this.normX(x));
  }

  destroy() {
    this.currentScene = this.scored = null;
    this.soundtrack.destroy();
    this.fx.destroy();
    this.core.destroy();
  }
}
