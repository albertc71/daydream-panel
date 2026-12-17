import type { PanelProps } from "@infinitary/contracts";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { AudioButtons, CaptionMotifIcon, IdeaTools, SceneButtons, sceneKey } from "../controls";
import styles from "../daydream.css";
import { type Caption, Daydream, type SceneSpec, type Spark } from "../engine";
import { useAudio, useCommands, watchSize } from "../view";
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

  const { connect, audioRead, musicOn, soundOn, toggleMusic, toggleSound } = useAudio(store, engineRef);
  const { run, attach } = useCommands(store);
  const [caption, setCaption] = useState<Caption>({ text: "", tone: "scene", motif: "sun" });
  const [spark, setSpark] = useState<Spark | null>(null);
  const [label, setLabel] = useState("A small animated scene");
  const [cursor, setCursor] = useState("default");
  useEffect(() => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    if (!frame || !canvas) return;
    let alive = true;
    let revision = 0;
    let fitFrame = 0;
    let initial: SceneSpec | null | undefined;
    const visibility = () => engineRef.current?.setActive(document.visibilityState !== "hidden");
    const fit = () => {
      fitFrame = 0;
      if (!alive || initial === undefined || !frame.clientWidth || !frame.clientHeight) return;
      const width = Math.min(MAX_SCENE_WIDTH, frame.clientWidth);
      const aspect = frame.clientHeight / frame.clientWidth;
      if (engineRef.current) return engineRef.current.reshape(width, aspect);
      const engine = new Daydream(canvas, {
        caption: setCaption,
        spark: setSpark,
        speaker: () => {},
        label: setLabel,
        cursor: setCursor,
        summary: () => {},
        scene: (spec) => {
          // The constructor reports its first draw too. Only edits belong back in the store.
          if (engineRef.current) void store.set(SCENE_KEY, spec).catch(() => {});
        },
      }, width, aspect, initial ?? undefined);
      engineRef.current = engine;
      connect(engine);
      visibility();
      attach(engine);
    };
    const fitSoon = () => {
      if (alive && !fitFrame) fitFrame = requestAnimationFrame(fit);
    };
    const read = async () => {
      const token = ++revision;
      initial = undefined;
      const value = await store.get(SCENE_KEY).catch(() => undefined);
      if (!alive || token !== revision) return;
      initial = sceneOf(value);
      // Switches still unread get one frame to arrive, so an early key does not play as if sound were off.
      if (!audioRead()) return fitSoon();
      // Otherwise paint now: a frame's wait only delays the first picture. One with no size yet is fitted by the observer.
      cancelAnimationFrame(fitFrame);
      fit();
    };
    const unsubscribe = store.subscribe((key) => {
      if (alive && key === SCENE_KEY && !engineRef.current) void read();
    });
    void store.set(STAGE_KEY, { shown: true, at: Date.now() }).catch(() => {});
    void read();
    const stopResize = watchSize(frame, () => !!engineRef.current, fitSoon);
    document.addEventListener("visibilitychange", visibility);
    canvas.focus({ preventScroll: true });
    return () => {
      alive = false;
      unsubscribe();
      stopResize();
      cancelAnimationFrame(fitFrame);
      document.removeEventListener("visibilitychange", visibility);
      attach(null);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [store]);

  // A stream of pointer moves extends one deadline rather than replacing a timer on every event.
  const deadline = useRef(0);
  const rest = useRef(0);
  const sleepBar = () => {
    const remaining = deadline.current - performance.now();
    if (remaining > 0) {
      rest.current = window.setTimeout(sleepBar, Math.ceil(remaining));
      return;
    }
    rest.current = 0;
    const bar = barRef.current;
    if (bar && !bar.contains(document.activeElement)) bar.setAttribute("data-asleep", "");
  };
  const wakeBar = () => {
    const bar = barRef.current;
    if (!bar) return;
    if (bar.hasAttribute("data-asleep")) bar.removeAttribute("data-asleep");
    deadline.current = performance.now() + BAR_REST_MS;
    if (!rest.current) rest.current = window.setTimeout(sleepBar, BAR_REST_MS);
  };
  useEffect(() => {
    wakeBar();
    return () => {
      clearTimeout(rest.current);
      rest.current = 0;
    };
  }, []);

  const at = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    // The frame can change shape while its last bitmap is still on screen.
    const view = engineRef.current;
    const kx = (view?.width ?? box.width) / Math.max(1, box.width);
    const ky = (view?.height ?? box.height) / Math.max(1, box.height);
    return [(event.clientX - box.left) * kx, (event.clientY - box.top) * ky];
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.repeat && (event.key === "d" || event.key === "D")) return;
    if (sceneKey(event.key, run, { toggleMusic, toggleSound })) event.preventDefault();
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
          aria-label={`${label} Press Enter for an idea, D for a scene detail, N for a new scene, T for the next hour, W for the weather, S for a surprise, M for music, E for sound effects.`}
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
        <div className="daydream-stage-caption">
          {caption.text ? <CaptionMotifIcon motif={caption.motif} /> : null}
          <span className="daydream-caption-text" data-tone={caption.tone} aria-live="polite" title={caption.text}>
            {caption.text}
          </span>
        </div>
        {spark ? (
          <div className="daydream-spark-row">
            <p className="daydream-spark" aria-live="polite">
              <span className="daydream-spark-lead">{spark.lead}:</span> {spark.text}
            </p>
            <IdeaTools engine={engine} keys={keys} spark={spark} draft={(text) => void point.draft(text)} />
          </div>
        ) : null}
      </div>
      <div className="daydream-stage-bar" ref={barRef} onFocus={wakeBar} onBlur={wakeBar}>
        <SceneButtons run={run} keys={keys} />
        <AudioButtons keys={keys} musicOn={musicOn} soundOn={soundOn} toggleMusic={toggleMusic} toggleSound={toggleSound} />
      </div>
    </div>
  );
}
