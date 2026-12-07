/** Local persistence for the best score and the sound preference. */

const BEST_KEY = 'crumbled-paper:best';
const SOUND_KEY = 'crumbled-paper:sound';

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage may be unavailable (private mode); ignore */
  }
}

export function loadBestScore(): number {
  const raw = safeGet(BEST_KEY);
  const n = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function saveBestScore(score: number): void {
  safeSet(BEST_KEY, String(Math.max(0, Math.floor(score))));
}

export function loadSoundEnabled(): boolean {
  const raw = safeGet(SOUND_KEY);
  return raw === null ? true : raw === '1';
}

export function saveSoundEnabled(enabled: boolean): void {
  safeSet(SOUND_KEY, enabled ? '1' : '0');
}
