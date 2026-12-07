import { describe, it, expect } from 'vitest';
import { crossingAtRim, isCleanBasket, isInsideOpening, rimY, type BinGeometry } from './basket';
import { BALL, BIN } from '../core/constants';

const bin: BinGeometry = {
  x: 0,
  z: -5.4,
  baseY: 0,
  height: BIN.height,
  innerRadius: BIN.innerRadius,
  outerRadius: BIN.outerRadius,
};

const top = rimY(bin);

describe('basket detection', () => {
  it('detects a downward crossing of the rim plane', () => {
    const c = crossingAtRim({ x: 0.05, y: top + 0.1, z: bin.z }, { x: 0.05, y: top - 0.1, z: bin.z }, bin);
    expect(c.crossed).toBe(true);
    expect(c.distance).toBeCloseTo(0.05, 5);
  });

  it('ignores an upward crossing (ball travelling up through the plane)', () => {
    const c = crossingAtRim({ x: 0, y: top - 0.1, z: bin.z }, { x: 0, y: top + 0.1, z: bin.z }, bin);
    expect(c.crossed).toBe(false);
  });

  it('counts a clean central drop as a basket', () => {
    expect(isCleanBasket({ x: 0, y: top + 0.2, z: bin.z }, { x: 0, y: top - 0.2, z: bin.z }, bin, BALL.radius)).toBe(true);
  });

  it('rejects a drop that clips the rim', () => {
    const off = bin.innerRadius - BALL.radius + 0.05;
    expect(isCleanBasket({ x: off, y: top + 0.2, z: bin.z }, { x: off, y: top - 0.2, z: bin.z }, bin, BALL.radius)).toBe(false);
  });

  it('rejects a drop that passes well outside the bin', () => {
    const off = bin.outerRadius + 0.4;
    expect(isCleanBasket({ x: off, y: top + 0.2, z: bin.z }, { x: off, y: top - 0.2, z: bin.z }, bin, BALL.radius)).toBe(false);
  });

  it('reports whether a point lies inside the opening', () => {
    expect(isInsideOpening(0, bin.z, bin)).toBe(true);
    expect(isInsideOpening(1, bin.z, bin)).toBe(false);
  });
});
