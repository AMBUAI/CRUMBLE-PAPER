import type { Vec3 } from '../core/types';

/** Geometric description of the dustbin used for score / collision tests. */
export interface BinGeometry {
  x: number;
  z: number;
  baseY: number;
  height: number;
  innerRadius: number;
  outerRadius: number;
}

export function rimY(bin: BinGeometry): number {
  return bin.baseY + bin.height;
}

export interface RimCrossing {
  crossed: boolean;
  /** Horizontal distance from the bin axis at the moment the ball crosses the rim. */
  distance: number;
  /** Interpolated X / Z of the ball at the crossing point. */
  x: number;
  z: number;
}

/**
 * Find where (and whether) a ball centre crosses the rim plane moving downwards
 * between two physics samples. Returns the horizontal offset from the bin axis
 * at that exact crossing point.
 */
export function crossingAtRim(prev: Vec3, cur: Vec3, bin: BinGeometry): RimCrossing {
  const top = rimY(bin);
  if (!(prev.y > top && cur.y <= top)) {
    return { crossed: false, distance: Infinity, x: cur.x, z: cur.z };
  }
  const denom = prev.y - cur.y;
  const t = denom > 1e-9 ? (prev.y - top) / denom : 0;
  const x = prev.x + (cur.x - prev.x) * t;
  const z = prev.z + (cur.z - prev.z) * t;
  const distance = Math.hypot(x - bin.x, z - bin.z);
  return { crossed: true, distance, x, z };
}

/**
 * A genuine basket: the ball centre drops through the rim plane while it is
 * comfortably inside the opening. Hitting the rim, clipping the outer wall, or
 * merely passing nearby does NOT count.
 */
export function isCleanBasket(
  prev: Vec3,
  cur: Vec3,
  bin: BinGeometry,
  ballRadius: number,
): boolean {
  const c = crossingAtRim(prev, cur, bin);
  if (!c.crossed) return false;
  return c.distance <= bin.innerRadius - ballRadius;
}

/** True when the ball is horizontally inside the bin's open mouth. */
export function isInsideOpening(x: number, z: number, bin: BinGeometry, ballRadius = 0): boolean {
  return Math.hypot(x - bin.x, z - bin.z) <= bin.innerRadius - ballRadius;
}
