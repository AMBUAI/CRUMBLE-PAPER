import { describe, it, expect } from 'vitest';
import { powerToSpeed, simulateTrajectory, stepBall, type World } from './physics';
import { BALL, BIN, PHYSICS } from '../core/constants';
import { rimY, type BinGeometry } from './basket';

function makeWorld(binX = 0, overrides: Partial<World> = {}): World {
  const bin: BinGeometry = {
    x: binX,
    z: BIN.z,
    baseY: 0,
    height: BIN.height,
    innerRadius: BIN.innerRadius,
    outerRadius: BIN.outerRadius,
  };
  return {
    gravity: PHYSICS.gravity,
    ballRadius: BALL.radius,
    floorY: 0,
    ceilingY: 5,
    minX: -6,
    maxX: 6,
    minZ: -8,
    maxZ: 8,
    desks: [],
    bin,
    ...overrides,
  };
}

describe('projectile physics', () => {
  it('maps power to speed monotonically within the configured range', () => {
    expect(powerToSpeed(0)).toBeCloseTo(PHYSICS.minSpeed, 6);
    expect(powerToSpeed(1)).toBeCloseTo(PHYSICS.maxSpeed, 6);
    expect(powerToSpeed(2)).toBeCloseTo(PHYSICS.maxSpeed, 6);
    expect(powerToSpeed(0.7)).toBeGreaterThan(powerToSpeed(0.3));
  });

  it('applies gravity so a horizontal throw descends over time', () => {
    const w = makeWorld();
    let pos = { x: -4, y: 3, z: 2 };
    let vel = { x: 0, y: 0, z: -4 };
    const startY = pos.y;
    for (let i = 0; i < 30; i++) {
      const r = stepBall(pos, vel, PHYSICS.fixedDt, w, false);
      pos = r.pos;
      vel = r.vel;
    }
    expect(pos.y).toBeLessThan(startY);
  });

  it('scores a real drop through the opening', () => {
    const w = makeWorld(0);
    const top = rimY(w.bin);
    let pos = { x: 0, y: top + 0.4, z: w.bin.z };
    let vel = { x: 0, y: -1.5, z: 0 };
    let scored = false;
    for (let i = 0; i < 400 && !scored; i++) {
      const r = stepBall(pos, vel, PHYSICS.fixedDt, w, false);
      pos = r.pos;
      vel = r.vel;
      scored = r.scored;
    }
    expect(scored).toBe(true);
  });

  it('does not score when the ball only strikes the outer wall', () => {
    const w = makeWorld(0);
    const top = rimY(w.bin);
    let pos = { x: BIN.outerRadius + 0.5, y: top - 0.15, z: w.bin.z };
    let vel = { x: -3, y: 0, z: 0 };
    let scored = false;
    let hitOuter = false;
    for (let i = 0; i < 300; i++) {
      const r = stepBall(pos, vel, PHYSICS.fixedDt, w, false);
      pos = r.pos;
      vel = r.vel;
      if (r.scored) scored = true;
      if (r.contact.binOuter) hitOuter = true;
    }
    expect(scored).toBe(false);
    expect(hitOuter).toBe(true);
  });

  it('keeps the ball inside the room bounds', () => {
    const w = makeWorld();
    let pos = { x: 0, y: 2, z: 0 };
    let vel = { x: 30, y: 30, z: 30 };
    for (let i = 0; i < 1200; i++) {
      const r = stepBall(pos, vel, PHYSICS.fixedDt, w, false);
      pos = r.pos;
      vel = r.vel;
    }
    expect(pos.x).toBeGreaterThanOrEqual(w.minX - 1e-6);
    expect(pos.x).toBeLessThanOrEqual(w.maxX + 1e-6);
    expect(pos.z).toBeGreaterThanOrEqual(w.minZ - 1e-6);
    expect(pos.z).toBeLessThanOrEqual(w.maxZ + 1e-6);
    expect(pos.y).toBeGreaterThanOrEqual(w.floorY - 1e-6);
    expect(pos.y).toBeLessThanOrEqual(w.ceilingY + 1e-6);
  });

  it('previews a trajectory that ends at the first contact', () => {
    const w = makeWorld();
    const preview = simulateTrajectory({ x: 0, y: 2, z: 2 }, { x: 0, y: 1, z: -4 }, w);
    expect(preview.points.length).toBeGreaterThan(1);
    expect(preview.landed).toBe(true);
  });
});
