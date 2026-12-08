import type { PanelProps } from "@infinitary/contracts";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { AudioButtons, IdeaTools, SceneButtons, sceneKey } from "../controls";
import styles from "../daydream.css";
import { type Caption, Daydream, type Spark } from "../engine";
import { SCENE_KEY, STAGE_KEY } from "../one-scene";
import { MAX_SCENE_WIDTH, sceneOf } from "../scene-spec";

/** How long the pointer rests before the control bar fades, in milliseconds. */
const BAR_REST_MS = 3000;

/**
 * Daydream full screen: a card as wide and tall as the stage, the scene filling it edge to edge in
 * the card's own shape. The app's Hide and Esc close it, and its Maximize makes it bigger.
 */
export default function Stage({ store, point, keys }: PanelProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Daydream | null>(null);

  const [musicOn, setMusicOn] = useState(true);
  const musicOnRef = useRef(true);
  musicOnRef.current = musicOn;
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(true);
  soundOnRef.current = soundOn;
  const [prefsReady, setPrefsReady] = useState(false);
  const [caption, setCaption] = useState<Caption>({ text: "", tone: "scene" });
  const [spark, setSpark] = useState<Spark | null>(null);
  const [label, setLabel] = useState("A small animated scene");
  const [cursor, setCursor] = useState("default");
  const [pageShown, setPageShown] = useState(() => document.visibilityState !== "hidden");
  const [awake, setAwake] = useState(true);

  /** The card's own shape, so the scene fills it with no gap and no stretch. */
  const fit = () => {
    const frame = frameRef.current;
    const engine = engineRef.current;
    if (!frame || !engine || frame.clientWidth <= 0 || frame.clientHeight <= 0) return;
    engine.reshape(Math.min(MAX_SCENE_WIDTH, frame.clientWidth), frame.clientHeight / frame.clientWidth);
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const fitFrame = useRef(0);

  useEffect(() => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    if (!frame || !canvas) return;
    // The rail hears this and waits while the card shows, so one soundtrack plays.
    void store.set(STAGE_KEY, { shown: true, at: Date.now() });
    const width = frame.clientWidth || 960;
    // The engine starts on a scene of its own; it writes nothing until the rail's scene is shown,
    // or that first scene would overwrite the one the card is to open on.
    let opened = false;
    const engine = new Daydream(
      canvas,
      {
        caption: setCaption,
        spark: setSpark,
        speaker: () => {},
        label: setLabel,
        cursor: setCursor,
        summary: () => {},
        scene: (spec) => {
          if (opened) void store.set(SCENE_KEY, spec);
        },
      },
      Math.min(MAX_SCENE_WIDTH, width),
      (frame.clientHeight || width * 0.56) / width,
    );
    engineRef.current = engine;
    // Open on the rail's place, hour and weather.
    void store.get(SCENE_KEY).then((value) => {
      const spec = sceneOf(value);
      if (engineRef.current !== engine) return;
      if (spec) engine.show(spec);
      opened = true;
    });
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(fitFrame.current);
      fitFrame.current = requestAnimationFrame(() => fitRef.current());
    });
    resize.observe(frame);
    const visibility = () => setPageShown(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", visibility);
    canvas.focus({ preventScroll: true });
    return () => {
      resize.disconnect();
      cancelAnimationFrame(fitFrame.current);
      document.removeEventListener("visibilitychange", visibility);
      engine.destroy();
      engineRef.current = null;
    };
  }, [store]);

  useEffect(() => {
    let alive = true;
    const readMusic = () =>
      store.get("music").then((value) => {
        if (alive && typeof value === "boolean") setMusicOn(value);
      });
    const readSound = () =>
      store.get("sound").then((value) => {
        if (alive && typeof value === "boolean") setSoundOn(value);
      });
    void Promise.all([readMusic(), readSound()]).finally(() => {
      if (alive) setPrefsReady(true);
    });
    const unsub = store.subscribe((key) => {
      if (key === "music") void readMusic();
      if (key === "sound") void readSound();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [store]);

  useEffect(() => {
    if (prefsReady) engineRef.current?.setMusic(musicOn);
  }, [prefsReady, musicOn]);

  useEffect(() => {
    if (prefsReady) engineRef.current?.setSound(soundOn);
  }, [prefsReady, soundOn]);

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
    engineRef.current?.setActive(pageShown);
  }, [pageShown]);

  // The bar fades once the pointer rests, so the picture stays clear; it never fades while the
  // keyboard is in it, and a move, a tap or Tab brings it back. Each wake starts the count again.
  const [rest, setRest] = useState(0);
  const wakeBar = () => {
    setAwake(true);
    setRest((n) => n + 1);
  };
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!barRef.current?.contains(document.activeElement)) setAwake(false);
    }, BAR_REST_MS);
    return () => clearTimeout(timer);
  }, [rest]);

  const toggleMusic = () => {
    const next = !musicOnRef.current;
    setMusicOn(next);
    engineRef.current?.setMusic(next);
    if (next) engineRef.current?.unlockAudio();
    void store.set("music", next);
  };

  const toggleSound = () => {
    const next = !soundOnRef.current;
    setSoundOn(next);
    engineRef.current?.setSound(next, next);
    if (next) engineRef.current?.unlockAudio();
    void store.set("sound", next);
  };

  const at = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    const k = (engineRef.current?.width ?? box.width) / Math.max(1, box.width);
    return [(event.clientX - box.left) * k, (event.clientY - box.top) * k];
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (sceneKey(event.key, engineRef.current, { toggleMusic, toggleSound })) event.preventDefault();
  };

  const engine = () => engineRef.current;

  return (
    <div
      className="daydream-stage"
      onPointerMove={wakeBar}
      onPointerDown={wakeBar}
      onKeyDown={(event) => {
        if (event.key === "Tab") wakeBar();
      }}
    >
      <style>{styles}</style>
      <div className="daydream-stage-frame" ref={frameRef}>
        <canvas
          ref={canvasRef}
          role="img"
          tabIndex={0}
          aria-label={`${label} Press Enter for an idea, N for a new scene, T for the next hour, W for the weather, S for a surprise, M for music, E for sound effects.`}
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
      </div>
      <div className="daydream-stage-words">
        <span className="daydream-caption-text" data-tone={caption.tone} aria-live="polite" title={caption.text}>
          {caption.text}
        </span>
        {spark ? (
          <div className="daydream-spark-row">
            <p className="daydream-spark" aria-live="polite">
              <span className="daydream-spark-lead">{spark.lead}:</span> {spark.text}
            </p>
            <IdeaTools engine={engine} keys={keys} spark={spark} draft={(text) => void point.draft(text)} />
          </div>
        ) : null}
      </div>
      <div className="daydream-stage-bar" ref={barRef} data-asleep={awake ? undefined : ""} onBlur={wakeBar}>
        <SceneButtons engine={engine} keys={keys} />
        <AudioButtons keys={keys} musicOn={musicOn} soundOn={soundOn} toggleMusic={toggleMusic} toggleSound={toggleSound} />
      </div>
    </div>
  );
}
