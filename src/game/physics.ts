import type { AABB, Vec3 } from '../core/types';
import { PHYSICS, BALL } from '../core/constants';
import { type BinGeometry, crossingAtRim, rimY } from './basket';

/** Everything the ball can collide with, in world space. */
export interface World {
  gravity: number;
  ballRadius: number;
  floorY: number;
  ceilingY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Desk / bench tops the ball can bounce off. */
  desks: AABB[];
  bin: BinGeometry;
}

export interface ContactFlags {
  floor: boolean;
  desk: boolean;
  wall: boolean;
  ceiling: boolean;
  binOuter: boolean;
  rim: boolean;
}

export interface StepResult {
  pos: Vec3;
  vel: Vec3;
  contact: ContactFlags;
  /** Set to true on the exact step the ball drops cleanly through the opening. */
  scored: boolean;
  /** True while the ball is inside the dustbin. */
  inBin: boolean;
}

const CONTACT_NONE: Readonly<ContactFlags> = {
  floor: false,
  desk: false,
  wall: false,
  ceiling: false,
  binOuter: false,
  rim: false,
};

function freshContact(): ContactFlags {
  return { ...CONTACT_NONE };
}

/**
 * Advance the paper ball by one fixed physics step.
 *
 * Semi-implicit Euler integration keeps the parabolic arc stable, and every
 * collision type required by the brief (dustbin, desks, floor, walls, ceiling)
 * is resolved here so both live gameplay and the trajectory preview share one
 * source of truth.
 */
export function stepBall(pos: Vec3, vel: Vec3, dt: number, w: World, inBin: boolean): StepResult {
  const r = w.ballRadius;
  const rest = PHYSICS.restitution;
  const fric = PHYSICS.friction;
  const bin = w.bin;
  const top = rimY(bin);

  const px = pos.x;
  const py = pos.y;
  const pz = pos.z;

  let vx = vel.x;
  let vy = vel.y - w.gravity * dt;
  let vz = vel.z;

  let nx = px + vx * dt;
  let ny = py + vy * dt;
  let nz = pz + vz * dt;

  const contact = freshContact();
  let scored = false;
  let inside = inBin;

  // --- Dustbin: clean basket, rim deflection, outer wall bounce -----------
  if (!inside) {
    const cross = crossingAtRim({ x: px, y: py, z: pz }, { x: nx, y: ny, z: nz }, bin);
    if (cross.crossed) {
      if (cross.distance <= bin.innerRadius - r) {
        scored = true;
        inside = true;
      } else if (cross.distance <= bin.outerRadius + r) {
        // Clipped the rim: deflect it, this is a miss, never a basket.
        ny = top + r;
        vy = Math.abs(vy) * 0.35;
        const ox = cross.x - bin.x;
        const oz = cross.z - bin.z;
        const on = Math.hypot(ox, oz) || 1;
        nx = bin.x + (ox / on) * (bin.outerRadius + r * 0.5);
        nz = bin.z + (oz / on) * (bin.outerRadius + r * 0.5);
        contact.rim = true;
      }
    }
  }

  if (inside && !scored) {
    // Falling inside the bin: stay within the inner wall, rest on the base.
    const dx = nx - bin.x;
    const dz = nz - bin.z;
    const d = Math.hypot(dx, dz);
    const maxD = Math.max(0.02, bin.innerRadius - r);
    if (d > maxD) {
      const inv = 1 / (d || 1e-6);
      const ux = dx * inv;
      const uz = dz * inv;
      nx = bin.x + ux * maxD;
      nz = bin.z + uz * maxD;
      const vdotn = vx * ux + vz * uz;
      vx = (vx - 2 * vdotn * ux) * 0.5;
      vz = (vz - 2 * vdotn * uz) * 0.5;
      contact.rim = true;
    }
    if (ny - r <= bin.baseY) {
      ny = bin.baseY + r;
      if (vy < 0) vy = -vy * 0.3;
      vx *= 0.5;
      vz *= 0.5;
      contact.floor = true;
    }
  } else if (!inside && !contact.rim) {
    // Outside the bin: bounce off the cylindrical outer wall (never a score).
    if (ny < top + r && ny > bin.baseY - r) {
      const dx = nx - bin.x;
      const dz = nz - bin.z;
      const d = Math.hypot(dx, dz);
      if (d >= bin.innerRadius - r && d <= bin.outerRadius + r) {
        const prevD = Math.hypot(px - bin.x, pz - bin.z);
        const fromOutside =
          prevD >= bin.outerRadius || d >= (bin.innerRadius + bin.outerRadius) * 0.5;
        const inv = 1 / (d || 1e-6);
        const ux = dx * inv;
        const uz = dz * inv; // outward normal
        const vdotn = vx * ux + vz * uz;
        if (fromOutside) {
          nx = bin.x + ux * (bin.outerRadius + r);
          nz = bin.z + uz * (bin.outerRadius + r);
          vx = (vx - 2 * vdotn * ux) * 0.45;
          vz = (vz - 2 * vdotn * uz) * 0.45;
          contact.binOuter = true;
        } else {
          nx = bin.x + ux * (bin.innerRadius - r);
          nz = bin.z + uz * (bin.innerRadius - r);
          vx = (vx - 2 * vdotn * ux) * 0.5;
          vz = (vz - 2 * vdotn * uz) * 0.5;
          contact.rim = true;
        }
      }
    }
  }

  // --- Room bounds --------------------------------------------------------
  if (nx < w.minX + r) {
    nx = w.minX + r;
    if (vx < 0) vx = -vx * rest;
    contact.wall = true;
  } else if (nx > w.maxX - r) {
    nx = w.maxX - r;
    if (vx > 0) vx = -vx * rest;
    contact.wall = true;
  }
  if (nz < w.minZ + r) {
    nz = w.minZ + r;
    if (vz < 0) vz = -vz * rest;
    contact.wall = true;
  } else if (nz > w.maxZ - r) {
    nz = w.maxZ - r;
    if (vz > 0) vz = -vz * rest;
    contact.wall = true;
  }
  if (ny > w.ceilingY - r) {
    ny = w.ceilingY - r;
    if (vy > 0) vy = -vy * rest;
    contact.ceiling = true;
  }

  // --- Room floor ---------------------------------------------------------
  if (!inside && ny - r <= w.floorY) {
    ny = w.floorY + r;
    if (vy < 0) vy = -vy * rest;
    vx *= fric;
    vz *= fric;
    if (Math.abs(vy) < 0.55) vy = 0;
    contact.floor = true;
  }

  // --- Desks / benches ----------------------------------------------------
  if (!inside) {
    for (const d of w.desks) {
      const minx = d.min.x - r;
      const maxx = d.max.x + r;
      const miny = d.min.y - r;
      const maxy = d.max.y + r;
      const minz = d.min.z - r;
      const maxz = d.max.z + r;
      if (nx > minx && nx < maxx && ny > miny && ny < maxy && nz > minz && nz < maxz) {
        const pX = Math.min(nx - minx, maxx - nx);
        const pY = Math.min(ny - miny, maxy - ny);
        const pZ = Math.min(nz - minz, maxz - nz);
        if (pY <= pX && pY <= pZ) {
          if (ny - miny < maxy - ny) {
            ny = miny;
            if (vy > 0) vy = -vy * rest;
          } else {
            ny = maxy;
            if (vy < 0) vy = -vy * rest;
          }
          vx *= fric;
          vz *= fric;
        } else if (pX <= pZ) {
          if (nx - minx < maxx - nx) {
            nx = minx;
            if (vx > 0) vx = -vx * rest;
          } else {
            nx = maxx;
            if (vx < 0) vx = -vx * rest;
          }
          vy *= fric;
          vz *= fric;
        } else {
          if (nz - minz < maxz - nz) {
            nz = minz;
            if (vz > 0) vz = -vz * rest;
          } else {
            nz = maxz;
            if (vz < 0) vz = -vz * rest;
          }
          vx *= fric;
          vy *= fric;
        }
        contact.desk = true;
      }
    }
  }

  return { pos: { x: nx, y: ny, z: nz }, vel: { x: vx, y: vy, z: vz }, contact, scored, inBin: inside };
}

export interface TrajectoryPreview {
  points: Vec3[];
  scored: boolean;
  /** True if the simulation stopped because it hit something. */
  landed: boolean;
}

/**
 * Simulate a throw with the same physics used in gameplay so the aiming
 * preview matches the real trajectory. Stops at the first contact.
 */
export function simulateTrajectory(
  origin: Vec3,
  velocity: Vec3,
  world: World,
  maxTime: number = PHYSICS.maxFlightTime,
  dt: number = PHYSICS.fixedDt,
  stride = 3,
): TrajectoryPreview {
  let pos: Vec3 = { ...origin };
  let vel: Vec3 = { ...velocity };
  let inBin = false;
  let scored = false;
  let landed = false;
  const points: Vec3[] = [{ ...pos }];

  let t = 0;
  let steps = 0;
  while (t < maxTime) {
    const res = stepBall(pos, vel, dt, world, inBin);
    pos = res.pos;
    vel = res.vel;
    if (res.scored) scored = true;
    inBin = res.inBin;
    steps++;
    if (steps % stride === 0 || res.scored) points.push({ ...pos });
    t += dt;
    const hitSomething =
      res.contact.floor ||
      res.contact.desk ||
      res.contact.wall ||
      res.contact.ceiling ||
      res.contact.binOuter ||
      res.contact.rim;
    if (res.scored || hitSomething) {
      points.push({ ...pos });
      landed = true;
      break;
    }
  }
  return { points, scored, landed };
}

/** Convenience: convert a power value (0..1) into a launch speed. */
export function powerToSpeed(power: number): number {
  const p = power < 0 ? 0 : power > 1 ? 1 : power;
  return PHYSICS.minSpeed + p * (PHYSICS.maxSpeed - PHYSICS.minSpeed);
}

/** Default ball radius helper for callers that only have a World. */
export function worldBallRadius(): number {
  return BALL.radius;
}
