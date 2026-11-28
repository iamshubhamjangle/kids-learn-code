// Phase 0 keeps progress in the browser. Phase 1 sends the same shape to the API.

export interface Progress {
  lessons: Record<string, { stars: number; done: boolean; parked?: boolean }>;
  cards: string[];
  autoRead: boolean;
}

const KEY = "pipnauts.progress.v1";
// Read-aloud starts on: the youngest Pipnauts can't read yet.
const EMPTY: Progress = { lessons: {}, cards: [], autoRead: true };

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode or storage full: progress just isn't kept */
  }
}

export function totalStars(p: Progress): number {
  return Object.values(p.lessons).reduce((n, l) => n + (l.stars ?? 0), 0);
}
