import { describe, it, expect } from 'vitest';
import { clamp, dirFromAngles, makeRng, smoothFactor } from './math';

describe('math helpers', () => {
  it('clamps values into range', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-2, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });

  it('points straight down -Z at yaw 0, pitch 0', () => {
    const d = dirFromAngles(0, 0);
    expect(d.x).toBeCloseTo(0, 6);
    expect(d.y).toBeCloseTo(0, 6);
    expect(d.z).toBeCloseTo(-1, 6);
  });

  it('tilts upward with positive pitch', () => {
    expect(dirFromAngles(0, 0.5).y).toBeGreaterThan(0);
  });

  it('produces the same sequence for the same seed', () => {
    const a = makeRng(42);
    const b = makeRng(42);
    expect(a()).toBe(b());
    expect(a()).toBe(b());
    expect(a()).toBe(b());
  });

  it('keeps smoothing factors inside (0, 1)', () => {
    const f = smoothFactor(5, 1 / 60);
    expect(f).toBeGreaterThan(0);
    expect(f).toBeLessThan(1);
  });
});
