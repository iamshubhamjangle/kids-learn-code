// Tiny sound effects made with Web Audio, so there are no sound files to ship.
// A soft "ding-ding" for a right answer, and a short fanfare for stars.

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function note(ac: AudioContext, freq: number, at: number, length = 0.18, volume = 0.08) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "triangle";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

/** "small": a right answer. "big": stars at the end of a challenge or lesson. */
export function chime(kind: "small" | "big" = "small") {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  const notes = kind === "big" ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 987.77]; // C E G C' / E B
  notes.forEach((f, i) => note(ac, f, t + i * 0.11, kind === "big" && i === notes.length - 1 ? 0.45 : 0.2));
}
