import type { PanelProps } from "@infinitary/contracts";
import { RowMenu } from "@infinitary/ui";
import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AudioButtons, CaptionMotifIcon, FullScreenButton, IdeaTools, NewSceneButton, SceneButtons, sceneKey } from "./controls";
import styles from "./daydream.css";
import { type Caption, Daydream, type SceneSpec, type Spark } from "./engine";
import { SCENE_KEY, STAGE_CARD, watchStage } from "./one-scene";
import { useAudio, useChoice, useCommands, watchSize } from "./view";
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

/** Bound the first layout read so a stalled store cannot hold the rail and its commands indefinitely. */
const LAYOUT_WAIT_MS = 250;

const layoutOf = (id: unknown) => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS.find((l) => l.id === DEFAULT_LAYOUT) ?? LAYOUTS[0];

const savedLayout = (value: unknown) => LAYOUTS.find((l) => l.id === value)?.id;

export default function Panel({ rail, asks, store, point, keys, cards }: PanelProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const balloonRef = useRef<HTMLDivElement>(null);
  const speechRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Daydream | null>(null);
  const summarizeRef = useRef(rail?.summarize);
  summarizeRef.current = rail?.summarize;
  const choice = useChoice(store, "layout", DEFAULT_LAYOUT, savedLayout);
  const layout = choice.value ?? DEFAULT_LAYOUT;
  const choose = choice.choose;
  const { connect, musicOn, soundOn, toggleMusic, toggleSound } = useAudio(store, engineRef);
  const { run, attach } = useCommands(store);
  const [caption, setCaption] = useState<Caption>({ text: "", tone: "scene", motif: "sun" });
  const [spark, setSpark] = useState<Spark | null>(null);
  const [speaker, setSpeaker] = useState<{ x: number; y: number } | null>(null);
  const [place, setPlace] = useState<{ left: number; tail: number } | null>(null);
  const [tail, setTail] = useState<number | null>(null);
  const [label, setLabel] = useState("A small animated scene");
  const [cursor, setCursor] = useState("default");
  const collapsed = rail?.collapsed ?? false;
  const refresh = useRef<() => void>(() => {});
  const collapsedRef = useRef(collapsed);
  const ownsScene = useRef(false);
  const stageVisits = useRef(0);

  useEffect(() => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    if (!frame || !canvas) return;
    let alive = true;
    let fitFrame = 0;
    let onScreen = false;
    let initial: SceneSpec | undefined;
    const active = () => ownsScene.current && !collapsedRef.current && onScreen && document.visibilityState !== "hidden";
    const visibility = () => engineRef.current?.setActive(active(), collapsedRef.current);
    const publish = (spec: SceneSpec) => {
      if (ownsScene.current) void store.set(SCENE_KEY, spec).catch(() => {});
    };
    const fit = () => {
      if (!alive) return;
      const width = Math.min(MAX_SCENE_WIDTH, frame.clientWidth || 276);
      const aspect = layoutOf(choice.latest()).aspect;
      if (engineRef.current) {
        if (frame.clientWidth) engineRef.current.reshape(width, aspect);
        visibility();
        return;
      }
      clearTimeout(layoutFallback);
      const engine = new Daydream(canvas, {
        caption: setCaption,
        spark: setSpark,
        speaker: setSpeaker,
        label: setLabel,
        cursor: setCursor,
        summary: (line) => summarizeRef.current?.(line ? [{ line, tone: "info" }] : null),
        scene: publish,
      }, width, aspect, initial, collapsedRef.current);
      engineRef.current = engine;
      connect(engine);
      visibility();
      if (ownsScene.current) attach(engine);
    };
    const layoutFallback = window.setTimeout(fit, LAYOUT_WAIT_MS);
    const fitSoon = () => {
      // The observer also reports the initial size, often before the saved layout arrives.
      if (!engineRef.current && choice.latest() === undefined) return;
      cancelAnimationFrame(fitFrame);
      fitFrame = requestAnimationFrame(fit);
    };
    refresh.current = fit;
    stageVisits.current = 0;
    const stop = watchStage(cards, store, () => {
      stageVisits.current++;
      ownsScene.current = false;
      attach(null);
      visibility();
    }, (returning, value) => {
      const engine = engineRef.current;
      const spec = sceneOf(value);
      if (spec && engine && !sameScene(engine.current, spec)) engine.restore(spec);
      if (spec && !engine) initial = spec;
      ownsScene.current = true;
      if (engine) {
        if (!returning) {
          const { kind, hour, weather, seed } = engine.current;
          publish({ kind, hour, weather, seed });
        }
        visibility();
        attach(engine);
      }
    });
    fitSoon();
    const stopResize = watchSize(frame, () => !!engineRef.current, fitSoon);
    const seen = new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      visibility();
    });
    seen.observe(frame);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      alive = false;
      ownsScene.current = false;
      stop();
      stopResize();
      seen.disconnect();
      clearTimeout(layoutFallback);
      cancelAnimationFrame(fitFrame);
      document.removeEventListener("visibilitychange", visibility);
      attach(null);
      engineRef.current?.destroy();
      engineRef.current = null;
      summarizeRef.current?.(null);
    };
  }, [cards, store]);

  useEffect(() => {
    collapsedRef.current = collapsed;
    if (choice.latest() !== undefined || engineRef.current) refresh.current();
  }, [collapsed, choice.value]);

  const showFull = () => {
    // An early press can wait for startup, but must not reopen a stage that has since closed.
    const visit = stageVisits.current;
    if (visit && !ownsScene.current) return;
    run((engine) => {
      if (visit !== stageVisits.current) return;
      const { kind, hour, weather, seed } = engine.current;
      void store.set(SCENE_KEY, { kind, hour, weather, seed }).catch(() => {}).then(() => {
        if (engineRef.current === engine && ownsScene.current && visit === stageVisits.current) void cards.emit({ ...STAGE_CARD });
      });
    });
  };

  useEffect(() => asks.subscribe((button) => {
    if (button === "new-scene") run((engine) => engine.newScene(true, true));
    if (button === "surprise") run((engine) => engine.surpriseNow());
    if (button === "next-hour") run((engine) => engine.nextHour());
    if (button === "weather") run((engine) => engine.nextWeather());
    if (button === "idea") run((engine) => {
      engine.unlockAudio();
      engine.speak();
    });
    if (button === "toggle-music") toggleMusic();
    if (button === "toggle-sound") toggleSound();
    if (button === "layout") {
      const current = choice.latest() ?? DEFAULT_LAYOUT;
      choose(LAYOUTS[(LAYOUTS.findIndex((l) => l.id === current) + 1) % LAYOUTS.length].id);
    }
  }), [asks, store]);

  const at = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    const k = (engineRef.current?.width ?? box.width) / Math.max(1, box.width);
    return [(event.clientX - box.left) * k, (event.clientY - box.top) * k];
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.repeat && (event.key === "d" || event.key === "D")) return;
    if (sceneKey(event.key, run, { toggleMusic, toggleSound, full: showFull })) event.preventDefault();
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
        { id: "next-hour", label: "Next hour", detail: "Or tap the sun or the moon", onSelect: () => run((engine) => engine.nextHour()) },
        { id: "weather", label: "Change the weather", onSelect: () => run((engine) => engine.nextWeather()) },
        { id: "surprise", label: "Show a surprise now", onSelect: () => run((engine) => engine.surpriseNow()) },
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
  const captionWithMotif = (
    <>
      {caption.text ? <CaptionMotifIcon motif={caption.motif} /> : null}
      {captionText}
    </>
  );

  const row = (
    <div className="daydream-row">
      <div className="daydream-group">
        <SceneButtons run={run} keys={keys} />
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
          aria-label={`${label} Press Enter for an idea, D for a scene detail, N for a new scene, T for the next hour, W for the weather, S for a surprise, M for music, E for sound effects, F for full screen.`}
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
        {chip && caption.text ? <div className="daydream-chip">{captionWithMotif}</div> : null}
        {balloon ? (
          <div ref={balloonRef} className="daydream-balloon" style={{ left: place?.left ?? 8, visibility: place ? "visible" : "hidden" }} aria-hidden="true">
            <span className="daydream-spark-lead">{spark.lead}:</span> {spark.text}
            <span className="daydream-balloon-tail" style={{ left: place?.tail ?? 12 }} />
          </div>
        ) : null}
        {quiet ? (
          <div className="daydream-overlay">
            {audio}
            <NewSceneButton run={run} keys={keys} />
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
          <div className="daydream-caption">{captionWithMotif}</div>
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
          {panorama ? <div className="daydream-caption">{captionWithMotif}</div> : null}
          {speech}
          {row}
        </>
      )}
    </div>
  );
}
