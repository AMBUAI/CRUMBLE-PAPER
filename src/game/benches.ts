import { ROW_Z, SEAT_X, BENCH_COUNT } from '../core/constants';

export interface BenchInfo {
  index: number;
  /** 0 based row, 0 = front row. */
  row: number;
  /** 0 based seat, 0 = left seat. */
  seat: number;
  x: number;
  z: number;
}

/** World position and human readable labels for a bench index (0..8). */
export function benchInfo(index: number): BenchInfo {
  const clamped = ((index % BENCH_COUNT) + BENCH_COUNT) % BENCH_COUNT;
  const row = Math.floor(clamped / SEAT_X.length);
  const seat = clamped % SEAT_X.length;
  return { index: clamped, row, seat, x: SEAT_X[seat], z: ROW_Z[row] };
}

/** 1 based labels used by the HUD, e.g. "Row 2, Seat 3". */
export function benchLabel(index: number): string {
  const info = benchInfo(index);
  return `Row ${info.row + 1}, Seat ${info.seat + 1}`;
}

/**
 * Pick the next bench position. It is guaranteed to be different from the
 * previous one (the brief forbids repeating the same seat).
 */
export function pickNextBenchIndex(prev: number, rng: () => number): number {
  if (prev < 0 || prev >= BENCH_COUNT) {
    return Math.min(BENCH_COUNT - 1, Math.floor(rng() * BENCH_COUNT));
  }
  if (BENCH_COUNT <= 1) return 0;
  let next = prev;
  while (next === prev) {
    next = Math.min(BENCH_COUNT - 1, Math.floor(rng() * BENCH_COUNT));
  }
  return next;
}
