import { describe, it, expect } from 'vitest';
import { BIN_POSITIONS, binXAt, pickNextBinIndex } from './dustbinLogic';
import { BIN } from '../core/constants';
import { makeRng } from '../core/math';

describe('dustbin movement', () => {
  it('only ever moves horizontally inside the front target area', () => {
    expect(BIN_POSITIONS.length).toBeGreaterThan(1);
    for (const x of BIN_POSITIONS) {
      expect(Math.abs(x)).toBeLessThanOrEqual(3);
    }
    // The bin is fixed to the front of the room; only X changes.
    expect(BIN.z).toBeLessThan(-4);
  });

  it('maps positions by index', () => {
    expect(binXAt(0)).toBe(BIN_POSITIONS[0]);
    expect(binXAt(BIN_POSITIONS.length)).toBe(BIN_POSITIONS[0]);
  });

  it('never repeats the same position twice in a row', () => {
    const rng = makeRng(55);
    let prev = 0;
    for (let i = 0; i < 300; i++) {
      const next = pickNextBinIndex(prev, rng);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(BIN_POSITIONS.length);
      expect(next).not.toBe(prev);
      prev = next;
    }
  });
});
