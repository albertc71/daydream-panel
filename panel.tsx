import type { PanelProps, StoreValue } from "@infinitary/contracts";
import { RowMenu } from "@infinitary/ui";
import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AudioButtons, FullScreenButton, IdeaTools, NewSceneButton, SceneButtons, sceneKey } from "./controls";
import styles from "./daydream.css";
import { type Caption, Daydream, type SceneSpec, type Spark } from "./engine";
import { CHECK_EVERY_MS, RAIL_PLAYS, type RailWatch, SCENE_KEY, STAGE_CARD, STAGE_KEY, checkAnswered, checkToken, heardCard } from "./one-scene";
import { MAX_SCENE_WIDTH, sameScene, sceneOf } from "./scene-spec";

/** The shapes the captain can give the panel, from the menu or the Switch layout command. */
const LAYOUTS = [
  { id: "postcard", label: "Postcard", detail: "The scene, its caption and the idea below", aspect: 0.62 },
  { id: "panorama", label: "Panorama", detail: "A wide, low strip of the scene", aspect: 0.42 },
  { id: "window", label: "Window", detail: "A square view with more sky", aspect: 1 },
  { id: "tall", label: "Tall", detail: "A tall view, from the stars to the grass", aspect: 1.38 },
  { id: "comic", label: "Comic", detail: "Ideas in speech balloons over the speaker", aspect: 0.75 },
  { id: "quiet", label: "Quiet", detail: "Only the scene, with the controls on hover", aspect: 0.62 },
] as const;

type LayoutId = (typeof LAYOUTS)[number]["id"];

/** The layout the panel opens in until the captain picks another, which the store then keeps. */
const DEFAULT_LAYOUT: LayoutId = "tall";

const layoutOf = (id: unknown) => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS.find((l) => l.id === DEFAULT_LAYOUT) ?? LAYOUTS[0];

const isShownWord = (value: StoreValue | undefined) => !!value && typeof value === "object" && !Array.isArray(value) && value.shown === true;

export default function Panel({ rail, asks, store, point, keys, cards }: PanelProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const balloonRef = useRef<HTMLDivElement>(null);
  const speechRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Daydream | null>(null);
  const summarizeRef = useRef(rail?.summarize);
  summarizeRef.current = rail?.summarize;
  const storeRef = useRef(store);
  storeRef.current = store;

  const [layout, setLayout] = useState<LayoutId>(DEFAULT_LAYOUT);
  const layoutRef = useRef<LayoutId>(DEFAULT_LAYOUT);
  layoutRef.current = layout;
  const [musicOn, setMusicOn] = useState(true);
  const musicOnRef = useRef(true);
  musicOnRef.current = musicOn;
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(true);
  soundOnRef.current = soundOn;
  const [prefsReady, setPrefsReady] = useState(false);
  const [caption, setCaption] = useState<Caption>({ text: "", tone: "scene" });
  const [spark, setSpark] = useState<Spark | null>(null);
  const [speaker, setSpeaker] = useState<{ x: number; y: number } | null>(null);
  const [place, setPlace] = useState<{ left: number; tail: number } | null>(null);
  const [tail, setTail] = useState<number | null>(null);
  const [label, setLabel] = useState("A small animated scene");
  const [cursor, setCursor] = useState("default");
  const [onScreen, setOnScreen] = useState(true);
  const [pageShown, setPageShown] = useState(() => document.visibilityState !== "hidden");
  const [watch, setWatch] = useState<RailWatch>(RAIL_PLAYS);
  const watchRef = useRef(watch);
  watchRef.current = watch;
  const collapsed = rail?.collapsed ?? false;
  const shape = layoutOf(layout);

  const fit = () => {
    const frame = frameRef.current;
    const engine = engineRef.current;
    if (!frame || !engine || frame.clientWidth <= 0) return;
    engine.reshape(Math.min(MAX_SCENE_WIDTH, frame.clientWidth), layoutOf(layoutRef.current).aspect);
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const fitFrame = useRef(0);
  /** Fits once on the next frame, so a burst of size changes paints the scene once. */
  const fitSoon = () => {
    cancelAnimationFrame(fitFrame.current);
    fitFrame.current = requestAnimationFrame(() => fitRef.current());
  };

  useEffect(() => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    if (!frame || !canvas) return;
    const engine = new Daydream(
      canvas,
      {
        caption: setCaption,
        spark: setSpark,
        speaker: setSpeaker,
        label: setLabel,
        cursor: setCursor,
        summary: (line) => summarizeRef.current?.(line ? [{ line, tone: "info" }] : null),
        // Full screen opens on whatever the rail shows; a paused rail leaves the key to the card.
        scene: (spec) => {
          if (!watchRef.current.paused) void storeRef.current.set(SCENE_KEY, spec);
        },
      },
      Math.min(MAX_SCENE_WIDTH, frame.clientWidth || 276),
      layoutOf(layoutRef.current).aspect,
    );
    engineRef.current = engine;
    const resize = new ResizeObserver(fitSoon);
    resize.observe(frame);
    const seen = new IntersectionObserver((entries) => setOnScreen(entries.some((entry) => entry.isIntersecting)));
    seen.observe(frame);
    const visibility = () => setPageShown(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", visibility);
    return () => {
      resize.disconnect();
      seen.disconnect();
      cancelAnimationFrame(fitFrame.current);
      document.removeEventListener("visibilitychange", visibility);
      engine.destroy();
      engineRef.current = null;
      summarizeRef.current?.(null);
    };
  }, []);

  // Layout, music and sound effects choices are kept in the store across relaunches.
  useEffect(() => {
    let alive = true;
    const readLayout = () =>
      store.get("layout").then((value) => {
        if (alive && typeof value === "string" && LAYOUTS.some((l) => l.id === value)) setLayout(value as LayoutId);
      });
    const readMusic = () =>
      store.get("music").then((value) => {
        if (alive && typeof value === "boolean") setMusicOn(value);
      });
    const readSound = () =>
      store.get("sound").then((value) => {
        if (alive && typeof value === "boolean") setSoundOn(value);
      });
    const readStage = () =>
      store.get(STAGE_KEY).then((value) => {
        if (alive && isShownWord(value)) setWatch(heardCard);
      });
    void Promise.all([readLayout(), readMusic(), readSound()]).finally(() => {
      if (alive) setPrefsReady(true);
    });
    const unsub = store.subscribe((key) => {
      if (key === "layout") void readLayout();
      if (key === "music") void readMusic();
      if (key === "sound") void readSound();
      if (key === STAGE_KEY) void readStage();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [store]);

  // A full-screen card already showing as the rail's page is born: its word in the store may be
  // from an earlier launch, so the rail asks the app instead.
  useEffect(() => {
    let alive = true;
    void cards.open().then((open) => {
      if (alive && open.some((c) => c.id === STAGE_CARD.id && c.shown)) setWatch(heardCard);
    });
    return () => {
      alive = false;
    };
  }, [cards]);

  // While paused, ask which cards are open until the stage card no longer shows.
  useEffect(() => {
    if (!watch.paused) return;
    let alive = true;
    const timer = setInterval(() => {
      const token = checkToken(watchRef.current);
      void cards.open().then(
        (open) => {
          const shown = open.some((c) => c.id === STAGE_CARD.id && c.shown);
          if (alive) setWatch((w) => checkAnswered(w, token, shown));
        },
        () => {},
      );
    }, CHECK_EVERY_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [watch.paused, cards]);

  // Back from full screen: the rail picks up the scene the card last showed.
  const wasPaused = useRef(false);
  useEffect(() => {
    if (watch.paused) {
      wasPaused.current = true;
      return;
    }
    if (!wasPaused.current) return;
    wasPaused.current = false;
    void store.get(SCENE_KEY).then((value) => {
      const engine = engineRef.current;
      const spec = sceneOf(value);
      if (engine && spec && !sameScene(engine.scene, spec)) engine.show(spec);
    });
  }, [watch.paused, store]);

  useEffect(() => {
    if (!prefsReady) return;
    engineRef.current?.setMusic(musicOn);
  }, [prefsReady, musicOn]);

  useEffect(() => {
    if (!prefsReady) return;
    engineRef.current?.setSound(soundOn);
  }, [prefsReady, soundOn]);

  // Unlock Web Audio cleanly on the first pointer or key interaction while audio is enabled.
  useEffect(() => {
    if (!prefsReady || (!musicOn && !soundOn)) return;
    const wake = () => engineRef.current?.unlockAudio();
    wake();
    window.addEventListener("pointerdown", wake, { capture: true, passive: true });
    window.addEventListener("keydown", wake, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", wake, true);
      window.removeEventListener("keydown", wake, true);
    };
  }, [prefsReady, musicOn, soundOn]);

  useEffect(() => {
    fitRef.current();
  }, [shape.aspect]);

  useEffect(() => {
    engineRef.current?.setActive(!collapsed && onScreen && pageShown && !watch.paused);
  }, [collapsed, onScreen, pageShown, watch.paused]);

  const showFull = () => {
    const engine = engineRef.current;
    if (engine) {
      const { kind, hour, weather, seed } = engine.scene;
      void store.set(SCENE_KEY, { kind, hour, weather, seed } satisfies SceneSpec);
    }
    void cards.emit({ ...STAGE_CARD });
  };

  const choose = (id: LayoutId) => {
    setLayout(id);
    void store.set("layout", id);
  };

  const toggleMusic = () => {
    const next = !musicOnRef.current;
    setMusicOn(next);
    engineRef.current?.setMusic(next);
    if (next) engineRef.current?.unlockAudio();
    void store.set("music", next);
  };
  const toggleMusicRef = useRef(toggleMusic);
  toggleMusicRef.current = toggleMusic;

  const toggleSound = () => {
    const next = !soundOnRef.current;
    setSoundOn(next);
    engineRef.current?.setSound(next, next);
    if (next) engineRef.current?.unlockAudio();
    void store.set("sound", next);
  };
  const toggleSoundRef = useRef(toggleSound);
  toggleSoundRef.current = toggleSound;

  useEffect(
    () =>
      asks.subscribe((button) => {
        const engine = engineRef.current;
        if (!engine) return;
        if (button === "new-scene") engine.newScene(true, true);
        if (button === "surprise") engine.surpriseNow();
        if (button === "next-hour") engine.nextHour();
        if (button === "weather") engine.nextWeather();
        if (button === "idea") {
          engine.unlockAudio();
          engine.speak();
        }
        if (button === "toggle-music") toggleMusicRef.current();
        if (button === "toggle-sound") toggleSoundRef.current();
        if (button === "layout") {
          const next = LAYOUTS[(LAYOUTS.findIndex((l) => l.id === layoutRef.current) + 1) % LAYOUTS.length];
          choose(next.id);
        }
      }),
    [asks],
  );

  const at = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    const k = (engineRef.current?.width ?? box.width) / Math.max(1, box.width);
    return [(event.clientX - box.left) * k, (event.clientY - box.top) * k];
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (sceneKey(event.key, engineRef.current, { toggleMusic, toggleSound, full: showFull })) event.preventDefault();
  };

  const engine = () => engineRef.current;

  const menu = (
    <RowMenu
      label="Daydream options"
      size={28}
      items={[
        { id: "music", label: "Music", detail: "Scene soundtrack", checked: musicOn, onSelect: toggleMusic },
        { id: "sound", label: "Sound effects", detail: "Weather, taps and surprises", checked: soundOn, onSelect: toggleSound },
        { separator: true as const },
        ...LAYOUTS.map((l) => ({ id: l.id, label: l.label, detail: l.detail, chosen: l.id === layout, onSelect: () => choose(l.id) })),
        { separator: true as const },
        { id: "next-hour", label: "Next hour", detail: "Or tap the sun or the moon", onSelect: () => engineRef.current?.nextHour() },
        { id: "weather", label: "Change the weather", onSelect: () => engineRef.current?.nextWeather() },
        { id: "surprise", label: "Show a surprise now", onSelect: () => engineRef.current?.surpriseNow() },
      ]}
    />
  );

  const audio = <AudioButtons keys={keys} musicOn={musicOn} soundOn={soundOn} toggleMusic={toggleMusic} toggleSound={toggleSound} />;
  const fullButton = <FullScreenButton keys={keys} onClick={showFull} />;
  const ideaTools = spark ? <IdeaTools engine={engine} keys={keys} spark={spark} draft={(text) => void point.draft(text)} /> : null;

  const comic = layout === "comic";
  const quiet = layout === "quiet";
  const panorama = layout === "panorama";
  // The caption sits on the sky as a chip, except where the sky is too low (Panorama) or a balloon holds it (Comic).
  const chip = !quiet && !comic && !panorama;
  const balloon = comic && spark && speaker;

  // The balloon sits as close above the speaker as the frame allows, its tail pointing at them.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const box = balloonRef.current;
    if (!balloon || !frame || !box || !speaker) return setPlace(null);
    const fw = frame.clientWidth;
    const bw = box.offsetWidth;
    const at = speaker.x * fw;
    const left = Math.max(8, Math.min(fw - bw - 8, at - bw / 2));
    setPlace({ left, tail: Math.max(12, Math.min(bw - 12, at - left)) });
  }, [balloon, spark, speaker, layout]);

  // The speech card's tail points up at whoever shared the idea, and stays where they stood once
  // they stop speaking, since the idea stays on the card after that.
  useLayoutEffect(() => {
    const box = speechRef.current;
    if (!box || !spark || spark.walkerId === null) return setTail(null);
    if (!speaker) return;
    const bw = box.offsetWidth;
    setTail(Math.max(14, Math.min(bw - 14, speaker.x * bw)));
  }, [spark, speaker, layout]);

  const captionText = (
    <span className="daydream-caption-text" data-tone={caption.tone} aria-live="polite" title={caption.text}>
      {caption.text}
    </span>
  );

  const row = (
    <div className="daydream-row">
      <div className="daydream-group">
        <SceneButtons engine={engine} keys={keys} />
      </div>
      <div className="daydream-group">{audio}</div>
      <div className="daydream-group">
        {fullButton}
        {menu}
      </div>
    </div>
  );

  const speech = (
    <div className="daydream-speech" ref={speechRef} data-said={spark ? "" : undefined}>
      {spark && tail !== null ? <span className="daydream-speech-tail" style={{ left: tail }} /> : null}
      <p className="daydream-spark" aria-live="polite">
        {spark ? (
          <>
            <span className="daydream-spark-lead">{spark.lead}</span> {spark.text}
          </>
        ) : (
          <span className="daydream-spark-empty">Tap someone and they will share an idea.</span>
        )}
      </p>
      {ideaTools}
    </div>
  );

  return (
    <div className="daydream" data-layout={layout}>
      <style>{styles}</style>
      <div className="daydream-frame" ref={frameRef}>
        <canvas
          ref={canvasRef}
          role="img"
          tabIndex={0}
          aria-label={`${label} Press Enter for an idea, N for a new scene, T for the next hour, W for the weather, S for a surprise, M for music, E for sound effects, F for full screen.`}
          style={{ cursor }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            engineRef.current?.pointerDown(...at(event));
          }}
          onPointerMove={(event) => engineRef.current?.pointerMove(...at(event))}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
            engineRef.current?.pointerUp(...at(event));
          }}
          onPointerCancel={() => engineRef.current?.pointerLeave()}
          onPointerLeave={() => engineRef.current?.pointerLeave()}
          onKeyDown={onKeyDown}
        />
        {chip && caption.text ? <div className="daydream-chip">{captionText}</div> : null}
        {balloon ? (
          <div ref={balloonRef} className="daydream-balloon" style={{ left: place?.left ?? 8, visibility: place ? "visible" : "hidden" }} aria-hidden="true">
            <span className="daydream-spark-lead">{spark.lead}:</span> {spark.text}
            <span className="daydream-balloon-tail" style={{ left: place?.tail ?? 12 }} />
          </div>
        ) : null}
        {quiet ? (
          <div className="daydream-overlay">
            {audio}
            <NewSceneButton engine={engine} keys={keys} />
            {fullButton}
            {menu}
          </div>
        ) : null}
      </div>
      {quiet ? (
        <p className="daydream-hidden" aria-live="polite">
          {caption.text}
          {spark ? `. ${spark.lead}: ${spark.text}` : ""}
        </p>
      ) : comic ? (
        <>
          {row}
          <div className="daydream-caption">{captionText}</div>
          <div className="daydream-spark-row" data-comic={balloon ? "" : undefined}>
            <p className="daydream-spark" aria-live="polite">
              {spark ? (
                <>
                  <span className="daydream-spark-lead">{spark.lead}:</span> {spark.text}
                </>
              ) : (
                <span className="daydream-spark-empty">Tap someone and they will share an idea.</span>
              )}
            </p>
            {ideaTools}
          </div>
        </>
      ) : (
        <>
          {panorama ? <div className="daydream-caption">{captionText}</div> : null}
          {speech}
          {row}
        </>
      )}
    </div>
  );
}
