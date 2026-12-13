import type { PanelKeys } from "@infinitary/contracts";
import { IconButton } from "@infinitary/ui";
import type { ReactNode } from "react";
import { type CaptionMotif, type Daydream, SCENE_KEYS, type Spark } from "./engine";

/** Every control is 28 px, the rail's row height, on the rail and in full screen alike. */
const SIZE = 28;

const Icon = ({ children }: { children: ReactNode }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

type SceneAct = { run: (command: (engine: Daydream) => void) => void; keys: PanelKeys };

export function NewSceneButton({ run, keys }: SceneAct) {
  return (
    <IconButton label="New scene" restWords="New scene · N" size={SIZE} {...keys["new-scene"]} onClick={() => run((engine) => engine.newScene(true, true))}>
      <Icon>
        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
        <path d="M21 3v5h-5" />
        <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
        <path d="M8 16H3v5" />
      </Icon>
    </IconButton>
  );
}

/** The four scene actions, each naming the key that does the same while the scene has focus. */
export function SceneButtons({ run, keys }: SceneAct) {
  return (
    <>
      <NewSceneButton run={run} keys={keys} />
      <IconButton label="Next hour" restWords="Next hour · T" size={SIZE} {...keys["next-hour"]} onClick={() => run((engine) => engine.nextHour())}>
        <Icon>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 6v6l4 2" />
        </Icon>
      </IconButton>
      <IconButton label="Change the weather" restWords="Change the weather · W" size={SIZE} {...keys.weather} onClick={() => run((engine) => engine.nextWeather())}>
        <Icon>
          <path d="M12 2v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="M20 12h2" />
          <path d="m19.07 4.93-1.41 1.41" />
          <path d="M15.95 12.65a4 4 0 0 0-5.93-4.13" />
          <path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" />
        </Icon>
      </IconButton>
      <IconButton label="Show a surprise" restWords="Show a surprise · S" size={SIZE} {...keys.surprise} onClick={() => run((engine) => engine.surpriseNow())}>
        <Icon>
          <path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0l1.58 6.14a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96l-6.14 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0Z" />
          <path d="M20 3v4" />
          <path d="M22 5h-4" />
          <path d="M4 17v2" />
          <path d="M5 18H3" />
        </Icon>
      </IconButton>
    </>
  );
}

type AudioAct = { keys: PanelKeys; musicOn: boolean; soundOn: boolean; toggleMusic: () => void; toggleSound: () => void };

/**
 * Music and sound effects. Off is said by the icon, slashed, and the quieter tone, so the row keeps
 * one color; the pressed state is the switch's state for assistive technology.
 */
export function AudioButtons({ keys, musicOn, soundOn, toggleMusic, toggleSound }: AudioAct) {
  return (
    <>
      <IconButton
        label="Music"
        restWords={`${musicOn ? "Turn music off" : "Turn music on"} · M`}
        aria-pressed={musicOn}
        size={SIZE}
        tone={musicOn ? "neutral" : "quiet"}
        {...keys["toggle-music"]}
        onClick={toggleMusic}
      >
        <Icon>
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
          {musicOn ? null : <path d="m2 2 20 20" />}
        </Icon>
      </IconButton>
      <IconButton
        label="Sound effects"
        restWords={`${soundOn ? "Turn sound effects off" : "Turn sound effects on"} · E`}
        aria-pressed={soundOn}
        size={SIZE}
        tone={soundOn ? "neutral" : "quiet"}
        {...keys["toggle-sound"]}
        onClick={toggleSound}
      >
        {soundOn ? (
          <Icon>
            <path d="M11 5 6 9H2v6h4l5 4V5Z" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </Icon>
        ) : (
          <Icon>
            <path d="M16 9a5 5 0 0 1 .95 2.29" />
            <path d="M19.36 5.64a9 9 0 0 1 1.89 9.96" />
            <path d="m2 2 20 20" />
            <path d="m7 7-.59.59A1.4 1.4 0 0 1 5.42 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.42a1.4 1.4 0 0 1 .99.41l3.39 3.39a.7.7 0 0 0 1.2-.5V11" />
            <path d="M9.83 4.17a.69.69 0 0 1 1.17.49v.69" />
          </Icon>
        )}
      </IconButton>
    </>
  );
}

export function FullScreenButton({ keys, onClick }: { keys: PanelKeys; onClick: () => void }) {
  return (
    <IconButton label="Full screen" restWords="Full screen · F" size={SIZE} {...keys["full-screen"]} onClick={onClick}>
      <Icon>
        <path d="M8 3H5a2 2 0 0 0-2 2v3" />
        <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
        <path d="M3 16v3a2 2 0 0 0 2 2h3" />
        <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
      </Icon>
    </IconButton>
  );
}

type IdeaAct = { engine: () => Daydream | null; keys: PanelKeys; spark: Spark; draft: (text: string) => void };

/** Another idea from the same speaker, and starting a message with this one. */
export function IdeaTools({ engine, keys, spark, draft }: IdeaAct) {
  return (
    <span className="daydream-idea-tools">
      <IconButton
        label="Another idea"
        restWords="Another idea · Space"
        size={SIZE}
        {...keys.idea}
        onClick={() => {
          engine()?.unlockAudio();
          engine()?.another();
        }}
      >
        <Icon>
          <path d="M9 18h6" />
          <path d="M10 22h4" />
          <path d="M15.1 14c.2-1 .7-1.7 1.4-2.5A4.6 4.6 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
        </Icon>
      </IconButton>
      <IconButton label="Write about this idea" size={SIZE} onClick={() => draft(spark.text)}>
        <Icon>
          <path d="M12 20h9" />
          <path d="M16.4 3.6a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" />
        </Icon>
      </IconButton>
    </span>
  );
}

/** A small weather-or-place motif drawn beside every scene caption. */
export function CaptionMotifIcon({ motif }: { motif: CaptionMotif }) {
  return (
    <svg className="daydream-motif" data-motif={motif} viewBox="-9 -9 18 18" aria-hidden="true">
      {motif === "rain" ? (
        <path d="M-6 4Q-10-6 7-7Q9 7-3 6L3-2L-5 6L-7.5 8" fill="currentColor" />
      ) : motif === "snow" ? (
        <path d="M0-7.5V7.5M-6.5-3.8L6.5 3.8M-6.5 3.8L6.5-3.8M-2.8-5.6L0-3.5L2.8-5.6M-2.8 5.6L0 3.5L2.8 5.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      ) : motif === "flower" ? (
        <>
          <circle cx="0" cy="-4.2" r="2.7" fill="currentColor" />
          <circle cx="4" cy="-1.3" r="2.7" fill="currentColor" />
          <circle cx="2.5" cy="3.4" r="2.7" fill="currentColor" />
          <circle cx="-2.5" cy="3.4" r="2.7" fill="currentColor" />
          <circle cx="-4" cy="-1.3" r="2.7" fill="currentColor" />
          <circle cx="0" cy="0" r="2.3" fill="var(--bg-1)" />
          <circle cx="0" cy="0" r="1.4" fill="currentColor" />
        </>
      ) : motif === "moon" ? (
        <path d="M2.5-6.5A6.8 6.8 0 1 0 6.8 3.2A5.2 5.2 0 1 1 2.5-6.5Z" fill="currentColor" />
      ) : motif === "star" ? (
        <path d="M0-7.5Q1.2-1.2 7.5 0Q1.2 1.2 0 7.5Q-1.2 1.2-7.5 0Q-1.2-1.2 0-7.5Z" fill="currentColor" />
      ) : motif === "cloud" ? (
        <path d="M-5.5 4.2H5A3.2 3.2 0 0 0 5.3-2.2A4.4 4.4 0 0 0-3-3.4A3.6 3.6 0 0 0-5.5 4.2Z" fill="currentColor" />
      ) : (
        <>
          <circle cx="0" cy="0" r="3.8" fill="currentColor" />
          <path d="M0-7.4V-5.4M0 5.4V7.4M-7.4 0H-5.4M5.4 0H7.4M-5.2-5.2L-3.8-3.8M3.8 3.8L5.2 5.2M5.2-5.2L3.8-3.8M-3.8 3.8L-5.2 5.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** Both views consume recognised keys even when their actions must wait for a scene. */
export function sceneKey(key: string, run: SceneAct["run"], act: { toggleMusic: () => void; toggleSound: () => void; full?: () => void }) {
  if (key === "m" || key === "M") {
    act.toggleMusic();
    return true;
  }
  if (key === "e" || key === "E") {
    act.toggleSound();
    return true;
  }
  if (act.full && (key === "f" || key === "F")) {
    act.full();
    return true;
  }
  if (!SCENE_KEYS.has(key)) return false;
  run((engine) => engine.key(key));
  return true;
}
