import type { PanelProps } from "@infinitary/contracts";
import { IconButton, RowMenu } from "@infinitary/ui";
import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./daydream.css";
import { type Caption, Daydream, type Spark } from "./engine";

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

/**
 * The widest the scene is painted, in CSS pixels. Full screen stretches the canvas past this, so a
 * big screen costs no more to paint than a large window and the picture stays crisp enough.
 */
const MAX_SCENE_WIDTH = 1280;

/** Whether this page may show an element full screen at all. */
const fullScreenAllowed = () => typeof document !== "undefined" && document.fullscreenEnabled === true;

export default function Panel({ rail, asks, store, point, keys }: PanelProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const balloonRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Daydream | null>(null);
  const summarizeRef = useRef(rail?.summarize);
  summarizeRef.current = rail?.summarize;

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
  const [label, setLabel] = useState("A small animated scene");
  const [cursor, setCursor] = useState("default");
  const [onScreen, setOnScreen] = useState(true);
  const [pageShown, setPageShown] = useState(() => document.visibilityState !== "hidden");
  const [full, setFull] = useState(false);
  const [canFull] = useState(fullScreenAllowed);
  const collapsed = rail?.collapsed ?? false;
  const shape = layoutOf(layout);

  /**
   * Fits the scene to its frame: the layout's shape on the rail, or the screen's own shape in full
   * screen, so the scene fills it edge to edge.
   */
  const fit = () => {
    const frame = frameRef.current;
    const engine = engineRef.current;
    if (!frame || !engine || frame.clientWidth <= 0) return;
    const fullNow = !!rootRef.current && document.fullscreenElement === rootRef.current;
    const aspect = fullNow ? window.innerHeight / Math.max(1, window.innerWidth) : layoutOf(layoutRef.current).aspect;
    engine.reshape(Math.min(MAX_SCENE_WIDTH, frame.clientWidth), aspect);
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const fitFrame = useRef(0);
  /** Fits once on the next frame, so a burst of size changes while full screen opens paints the scene once. */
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
    void Promise.all([readLayout(), readMusic(), readSound()]).finally(() => {
      if (alive) setPrefsReady(true);
    });
    const unsub = store.subscribe((key) => {
      if (key === "layout") void readLayout();
      if (key === "music") void readMusic();
      if (key === "sound") void readSound();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [store]);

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

  // Full screen: the whole panel takes the screen; Escape or the exit button brings it back.
  useEffect(() => {
    const change = () => {
      setFull(!!rootRef.current && document.fullscreenElement === rootRef.current);
      fitSoon();
    };
    const resized = () => {
      if (document.fullscreenElement === rootRef.current) fitSoon();
    };
    // Escape leaves full screen even where the window itself does not handle it.
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && document.fullscreenElement === rootRef.current) {
        void document.exitFullscreen().catch(() => {});
      }
    };
    document.addEventListener("fullscreenchange", change);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", resized);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", resized);
    };
  }, []);

  /** Shows the whole panel full screen, or brings it back to the rail. */
  const toggleFull = () => {
    const root = rootRef.current;
    if (!root) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    root.requestFullscreen({ navigationUI: "hide" }).catch(() => {
      setCaption({ text: "Full screen opens from the panel's own button", tone: "hint" });
    });
  };
  const toggleFullRef = useRef(toggleFull);
  toggleFullRef.current = toggleFull;

  useEffect(() => {
    engineRef.current?.setActive(!collapsed && onScreen && pageShown);
  }, [collapsed, onScreen, pageShown]);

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
        if (button === "full-screen") toggleFullRef.current();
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
    if (event.key === "m" || event.key === "M") {
      event.preventDefault();
      toggleMusic();
      return;
    }
    if (event.key === "e" || event.key === "E") {
      event.preventDefault();
      toggleSound();
      return;
    }
    if (canFull && (event.key === "f" || event.key === "F")) {
      event.preventDefault();
      toggleFull();
      return;
    }
    if (engineRef.current?.key(event.key)) event.preventDefault();
  };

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

  const musicButton = (
    <IconButton
      label={musicOn ? "Turn music off" : "Turn music on"}
      size={28}
      tone={musicOn ? "accent" : "neutral"}
      {...keys["toggle-music"]}
      onClick={toggleMusic}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
        {!musicOn ? <path d="m2 2 20 20" /> : null}
      </svg>
    </IconButton>
  );

  const soundButton = (
    <IconButton
      label={soundOn ? "Turn sound effects off" : "Turn sound effects on"}
      size={28}
      tone={soundOn ? "accent" : "neutral"}
      {...keys["toggle-sound"]}
      onClick={toggleSound}
    >
      {soundOn ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H2v6h4l5 4V5Z" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H2v6h4l5 4V5Z" />
          <path d="m22 9-6 6" />
          <path d="m16 9 6 6" />
        </svg>
      )}
    </IconButton>
  );

  const newScene = (
    <IconButton label="New scene" size={28} {...keys["new-scene"]} onClick={() => engineRef.current?.newScene(true, true)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m18 14 4 4-4 4" />
        <path d="m18 2 4 4-4 4" />
        <path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22" />
        <path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2" />
        <path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8" />
      </svg>
    </IconButton>
  );

  const fullButton = canFull ? (
    <IconButton label={full ? "Exit full screen" : "Full screen"} size={28} {...keys["full-screen"]} onClick={toggleFull}>
      {full ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 3v3a2 2 0 0 1-2 2H3" />
          <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
          <path d="M3 16h3a2 2 0 0 1 2 2v3" />
          <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 3H5a2 2 0 0 0-2 2v3" />
          <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
          <path d="M3 16v3a2 2 0 0 0 2 2h3" />
          <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
        </svg>
      )}
    </IconButton>
  ) : null;

  const ideaTools = spark ? (
    <span className="daydream-idea-tools">
      <IconButton
        label="Another idea"
        size={28}
        {...keys.idea}
        onClick={() => {
          engineRef.current?.unlockAudio();
          engineRef.current?.another();
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 18h6" />
          <path d="M10 22h4" />
          <path d="M15.1 14c.2-1 .7-1.7 1.4-2.5A4.6 4.6 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
        </svg>
      </IconButton>
      <IconButton label="Write about this idea" size={28} onClick={() => void point.draft(spark.text)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20h9" />
          <path d="M16.4 3.6a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </IconButton>
    </span>
  ) : null;

  const comic = layout === "comic";
  const quiet = layout === "quiet";
  // In full screen the idea sits in the caption box, so the comic balloon is not drawn there.
  const balloon = comic && !full && spark && speaker;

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

  return (
    <div className="daydream" ref={rootRef} data-layout={layout} data-full={full ? "" : undefined}>
      <style>{styles}</style>
      <div className="daydream-frame" ref={frameRef}>
        <canvas
          ref={canvasRef}
          role="img"
          tabIndex={0}
          aria-label={`${label} Press Enter for an idea, N for a new scene, T for the next hour, W for the weather, M for music, E for sound effects${canFull ? ", F for full screen" : ""}.`}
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
        {balloon ? (
          <div ref={balloonRef} className="daydream-balloon" style={{ left: place?.left ?? 8, visibility: place ? "visible" : "hidden" }} aria-hidden="true">
            <span className="daydream-spark-lead">{spark.lead}:</span> {spark.text}
            <span className="daydream-balloon-tail" style={{ left: place?.tail ?? 12 }} />
          </div>
        ) : null}
        {quiet ? (
          <div className="daydream-overlay">
            {musicButton}
            {soundButton}
            {newScene}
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
      ) : (
        <div className="daydream-words">
          <div className="daydream-caption">
            <span className="daydream-caption-text" data-tone={caption.tone} aria-live="polite" title={caption.text}>
              {caption.text}
            </span>
          </div>
          <div className="daydream-controls">
            <div className="daydream-audio-controls">
              {musicButton}
              {soundButton}
            </div>
            <div className="daydream-scene-controls">
              {newScene}
              {fullButton}
              {menu}
            </div>
          </div>
          <div className="daydream-spark-row" data-comic={comic && !!balloon ? "" : undefined}>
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
        </div>
      )}
    </div>
  );
}
