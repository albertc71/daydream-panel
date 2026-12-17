import type { PanelProps, StoreValue } from "@infinitary/contracts";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { Daydream } from "./engine";

type Store = PanelProps["store"];

/** Start promptly, then wait for a short lull in a drag. Long drags still get periodic fresh pictures. */
export function watchSize(frame: HTMLElement, ready: () => boolean, fitSoon: () => void) {
  let timer = 0;
  let started = 0;
  const observer = new ResizeObserver(() => {
    if (!ready()) return fitSoon();
    const now = performance.now();
    if (!timer) started = now;
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      fitSoon();
    }, Math.min(75, Math.max(0, started + 200 - now)));
  });
  observer.observe(frame);
  return () => {
    observer.disconnect();
    clearTimeout(timer);
  };
}

/** A notification or a local edit supersedes any older read, even before React commits the edit. */
export function useChoice<T extends string | boolean>(store: Store, key: string, fallback: T, parse: (value: StoreValue | undefined) => T | undefined) {
  const [value, setValue] = useState<T>();
  const current = useRef<T | undefined>(undefined);
  const revision = useRef(0);
  const applied = useRef(0);
  const apply = (next: T) => {
    applied.current = revision.current;
    current.current = next;
    setValue(next);
  };
  useEffect(() => {
    current.current = undefined;
    setValue(undefined);
    const read = async () => {
      const token = ++revision.current;
      const saved = await store.get(key).catch(() => undefined);
      if (revision.current === token) apply(parse(saved) ?? current.current ?? fallback);
    };
    void read();
    const stop = store.subscribe((changed) => {
      if (changed === key) void read();
    });
    return () => {
      revision.current++;
      stop();
    };
  }, [store, key, fallback, parse]);
  const choose = (next: T) => {
    revision.current++;
    apply(next);
    void store.set(key, next).catch(() => {});
  };
  // The value stays while a newer one is being read, so having one does not say it is up to date.
  const settled = () => current.current !== undefined && applied.current === revision.current;
  return { value, latest: () => current.current, settled, choose };
}

const booleanOf = (value: StoreValue | undefined) => typeof value === "boolean" ? value : undefined;

export function useAudio(store: Store, engine: RefObject<Daydream | null>) {
  const music = useChoice(store, "music", true, booleanOf);
  const sound = useChoice(store, "sound", true, booleanOf);
  const connect = (view: Daydream) => {
    view.setMusic(music.latest() ?? false);
    view.setSound(sound.latest() ?? false);
  };
  useEffect(() => {
    if (engine.current) connect(engine.current);
  }, [music.value, sound.value]);
  useEffect(() => {
    const wake = () => engine.current?.unlockAudio();
    window.addEventListener("pointerdown", wake, { capture: true, passive: true });
    window.addEventListener("keydown", wake, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", wake, true);
      window.removeEventListener("keydown", wake, true);
    };
  }, [engine]);
  const toggleMusic = () => {
    const next = !(music.latest() ?? true);
    music.choose(next);
    engine.current?.setMusic(next);
  };
  const toggleSound = () => {
    const next = !(sound.latest() ?? true);
    sound.choose(next);
    engine.current?.setSound(next, next);
  };
  const audioRead = () => music.settled() && sound.settled();
  return { connect, audioRead, musicOn: music.value ?? true, soundOn: sound.value ?? true, toggleMusic, toggleSound };
}

type Command = (engine: Daydream) => void;

/** Buttons and keys are live before the scene arrives. Replay them only on the owning view. */
export function useCommands(store: Store) {
  const target = useRef<Daydream | null>(null);
  const pending = useRef<Command[]>([]);
  const run = (command: Command) => {
    if (target.current) command(target.current);
    else pending.current.push(command);
  };
  const attach = (engine: Daydream | null) => {
    target.current = engine;
    if (engine) for (const command of pending.current.splice(0)) command(engine);
  };
  useEffect(() => () => {
    target.current = null;
    pending.current = [];
  }, [store]);
  return { run, attach };
}
