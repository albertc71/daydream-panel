import type { StoreValue } from "@infinitary/contracts";
import { PLACES } from "./atlas";
import { HOURS, type SceneSpec, WEATHERS } from "./world";

/**
 * The widest the scene is painted, in CSS pixels. Full screen scales the canvas up past this, so a
 * big screen costs no more to paint than a large window and the picture stays crisp enough.
 */
export const MAX_SCENE_WIDTH = 1280;

/** The scene kept under the store's `scene` key, or null when it is not one this version can draw. */
export function sceneOf(value: StoreValue | undefined): SceneSpec | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { kind, hour, weather, seed } = value;
  if (typeof kind !== "string" || !PLACES.some((p) => p.kind === kind)) return null;
  if (typeof hour !== "string" || !(HOURS as readonly string[]).includes(hour)) return null;
  if (typeof weather !== "string" || !(WEATHERS as readonly string[]).includes(weather)) return null;
  if (typeof seed !== "number" || !Number.isFinite(seed)) return null;
  return { kind, hour, weather, seed } as SceneSpec;
}

export const sameScene = (a: SceneSpec, b: SceneSpec) => a.kind === b.kind && a.hour === b.hour && a.weather === b.weather && a.seed === b.seed;
