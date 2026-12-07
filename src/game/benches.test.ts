import { describe, it, expect } from 'vitest';
import { benchInfo, benchLabel, pickNextBenchIndex } from './benches';
import { BENCH_COUNT } from '../core/constants';
import { makeRng } from '../core/math';

describe('bench grid', () => {
  it('builds exactly nine benches in a 3x3 grid', () => {
    expect(BENCH_COUNT).toBe(9);
    const infos = Array.from({ length: BENCH_COUNT }, (_, i) => benchInfo(i));
    expect(new Set(infos.map((b) => `${b.x},${b.z}`)).size).toBe(9);
    expect(infos[0]).toMatchObject({ row: 0, seat: 0 });
    expect(infos[4]).toMatchObject({ row: 1, seat: 1 });
    expect(infos[8]).toMatchObject({ row: 2, seat: 2 });
  });

  it('labels benches by row and seat (1 based)', () => {
    expect(benchLabel(0)).toBe('Row 1, Seat 1');
    expect(benchLabel(4)).toBe('Row 2, Seat 2');
    expect(benchLabel(8)).toBe('Row 3, Seat 3');
  });

  it('never picks the same bench twice in a row', () => {
    const rng = makeRng(123);
    let prev = 0;
    for (let i = 0; i < 300; i++) {
      const next = pickNextBenchIndex(prev, rng);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(BENCH_COUNT);
      expect(next).not.toBe(prev);
      prev = next;
    }
  });

  it('can choose any seat as the very first bench', () => {
    const start = pickNextBenchIndex(-1, makeRng(7));
    expect(start).toBeGreaterThanOrEqual(0);
    expect(start).toBeLessThan(BENCH_COUNT);
  });
});
