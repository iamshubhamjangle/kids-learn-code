"use client";
// Replays a run on the stage: each printed line becomes a speech bubble and a
// line on Pip's screen, and the running line lights up in the code.
//   normal  - printed lines, about half a second apart
//   slow    - every executed line, highlighted one by one
//   step    - one event per click

import { useCallback, useRef, useState } from "react";
import type { PyEvent } from "@/lib/types";

export function usePlayback() {
  const [screen, setScreen] = useState<string[]>([]);
  const [bubble, setBubble] = useState<string | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stepper = useRef<{ events: PyEvent[]; i: number } | null>(null);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const reset = useCallback(() => {
    clear();
    stepper.current = null;
    setScreen([]);
    setBubble(null);
    setLine(null);
    setPlaying(false);
  }, []);

  const apply = (ev: PyEvent) => {
    setLine(ev.line);
    if (ev.type === "out") {
      setScreen((s) => [...s, ev.text]);
      setBubble(ev.text);
    }
  };

  const play = useCallback(
    (events: PyEvent[], speed: "normal" | "slow" = "normal", onDone?: () => void) => {
      reset();
      setPlaying(true);
      const evs = speed === "slow" ? events.slice(0, 200) : events.filter((e) => e.type === "out");
      const base = speed === "slow" ? 650 : 550;
      const gap = Math.max(60, Math.min(base, (speed === "slow" ? 12000 : 4000) / Math.max(1, evs.length)));
      evs.forEach((ev, i) => timers.current.push(setTimeout(() => apply(ev), 200 + i * gap)));
      if (speed === "slow" && events.length > evs.length) {
        // too long to show line by line: finish with the rest of the output
        const rest = events.slice(evs.length).filter((e) => e.type === "out");
        timers.current.push(setTimeout(() => rest.forEach(apply), 200 + evs.length * gap));
      }
      timers.current.push(
        setTimeout(
          () => {
            setPlaying(false);
            if (speed === "normal") setLine(null);
            onDone?.();
          },
          300 + evs.length * gap,
        ),
      );
    },
    [reset],
  );

  /** Advance one event. Returns true when the run is fully shown. */
  const stepOnce = useCallback(
    (events: PyEvent[]) => {
      if (!stepper.current || stepper.current.events !== events) {
        reset();
        stepper.current = { events, i: 0 };
      }
      const s = stepper.current;
      if (s.i < events.length) apply(events[s.i++]);
      return s.i >= events.length;
    },
    [reset],
  );

  /** Show a finished run at once (coming back to a step). */
  const showAll = useCallback(
    (events: PyEvent[]) => {
      reset();
      const outs = events.filter((e): e is Extract<PyEvent, { type: "out" }> => e.type === "out");
      setScreen(outs.map((o) => o.text));
      setBubble(outs.length ? outs[outs.length - 1].text : null);
    },
    [reset],
  );

  return { screen, bubble, line, playing, play, stepOnce, showAll, reset, setBubble };
}
