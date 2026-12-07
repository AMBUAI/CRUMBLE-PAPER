/** Shared lightweight value types used by the pure game-logic modules. */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Axis-aligned bounding box. */
export interface AABB {
  min: Vec3;
  max: Vec3;
}

export type Rng = () => number;
