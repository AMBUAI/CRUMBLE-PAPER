import { BIN } from '../core/constants';

/** Horizontal positions (X) the dustbin is allowed to occupy along the front. */
export const BIN_POSITIONS: readonly number[] = BIN.xPositions;

export function binXAt(index: number): number {
  const n = BIN_POSITIONS.length;
  const clamped = ((index % n) + n) % n;
  return BIN_POSITIONS[clamped];
}

/**
 * Pick the next dustbin position after a successful basket. It is guaranteed to
 * differ from the previous position and stays inside the front target area.
 */
export function pickNextBinIndex(prev: number, rng: () => number): number {
  const n = BIN_POSITIONS.length;
  if (n <= 1) return 0;
  if (prev < 0 || prev >= n) return Math.min(n - 1, Math.floor(rng() * n));
  let next = prev;
  while (next === prev) {
    next = Math.min(n - 1, Math.floor(rng() * n));
  }
  return next;
}
