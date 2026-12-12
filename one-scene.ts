import type { PanelProps, StoreValue } from "@infinitary/contracts";

// One Daydream scene plays at a time: while the full-screen card shows, the rail's scene waits.
//
// The card says it is showing by writing the store key `stage` as its page is born; the rail hears
// that and pauses, then asks the app which cards are open until none shown is its stage card. A
// check that set out before the rail last heard the card can answer from before the card showed,
// so the rail only trusts an answer to a check it began after the latest word it heard.

/** The card's word in the store: it showed at `at`, milliseconds since the epoch. */
export type StageWord = { shown: boolean; at: number };

export type RailWatch = {
  /** The rail's scene waits for the card. */
  paused: boolean;
  /** How many times the rail has heard the card say it is showing. */
  heard: number;
};

export const RAIL_PLAYS: RailWatch = { paused: false, heard: 0 };

/** The card said it is showing: the rail pauses, and every check already under way goes stale. */
export const heardCard = (watch: RailWatch): RailWatch => ({ paused: true, heard: watch.heard + 1 });

/** A check of the open cards begins; its answer is matched to this token. */
export const checkToken = (watch: RailWatch): number => watch.heard;

/** A check answered: the rail plays again only when no stage card is shown and nothing newer was heard. */
export const checkAnswered = (watch: RailWatch, token: number, stageShown: boolean): RailWatch =>
  watch.paused && !stageShown && token === watch.heard ? { paused: false, heard: watch.heard } : watch;

/** How often the paused rail asks which cards are open, in milliseconds. */
export const CHECK_EVERY_MS = 2000;

/** The store key the card writes as its page is born, and the one both views keep the scene under. */
export const STAGE_KEY = "stage";
export const SCENE_KEY = "scene";

/** The named card full screen puts up, as `manifest.json` names it. */
export const STAGE_CARD = { id: "stage", view: "stage", title: "Daydream", width: "full", height: "fill" } as const;

/** A stage notification invalidates both open-card checks and scene reads already in flight. */
export function watchStage(
  cards: PanelProps["cards"],
  store: PanelProps["store"],
  pause: () => void,
  resume: (returning: boolean, scene?: StoreValue) => void,
) {
  let alive = true;
  let watch = RAIL_PLAYS;
  let timer: ReturnType<typeof setInterval> | undefined;
  const heard = () => {
    watch = heardCard(watch);
    pause();
    timer ??= setInterval(check, CHECK_EVERY_MS);
  };
  const check = async () => {
    const token = checkToken(watch);
    const open = await cards.open().catch(() => null);
    if (!alive || token !== checkToken(watch) || (!watch.paused && token !== 0)) return;
    if (!open) {
      // A failed lookup isn't evidence that the stage closed.
      timer ??= setInterval(check, CHECK_EVERY_MS);
      return;
    }
    if (open.some((card) => card.id === STAGE_CARD.id && card.shown)) {
      heard();
      return;
    }
    if (!watch.paused) {
      clearInterval(timer);
      timer = undefined;
      if (token === 0) resume(false);
      return;
    }
    const scene = await store.get(SCENE_KEY).catch(() => undefined);
    if (!alive || !watch.paused) return;
    watch = checkAnswered(watch, token, false);
    if (watch.paused) return;
    clearInterval(timer);
    timer = undefined;
    resume(true, scene);
  };
  // Only the stage writes this key, on mount. Reading its value first would leave a race with a poll.
  const stop = store.subscribe((key) => {
    if (key === STAGE_KEY) heard();
  });
  void check();
  return () => {
    alive = false;
    clearInterval(timer);
    stop();
  };
}
