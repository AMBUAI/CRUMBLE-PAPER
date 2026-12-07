/**
 * Central tuning constants. All gameplay systems read their geometry / physics
 * numbers from here so the world stays on a single consistent coordinate system.
 *
 * Coordinate system (Three.js, right handed, +Y up):
 *   +X  -> right side of the classroom
 *   -X  -> left side of the classroom
 *   -Z  -> front of the classroom (whiteboard, teacher desk, dustbin)
 *   +Z  -> back of the classroom (player benches sit here, camera behind)
 *    0  -> floor, +Y up towards the ceiling
 */

export const CLASSROOM = {
  floorY: 0,
  ceilingY: 5,
  minX: -6,
  maxX: 6,
  frontZ: -8,
  backZ: 8,
} as const;

/** Horizontal X position of each seat column (Seat 1 / 2 / 3, left -> right). */
export const SEAT_X = [-3.2, 0, 3.2] as const;

/** Z position of each bench row (Row 1 front .. Row 3 back). */
export const ROW_Z = [-1.2, 1.2, 3.6] as const;

export const ROWS = ROW_Z.length;
export const SEATS = SEAT_X.length;
export const BENCH_COUNT = ROWS * SEATS;

export const DESK = {
  topY: 0.74,
  topThickness: 0.06,
  width: 1.3,
  depth: 0.62,
  seatDepth: 0.4,
} as const;

export const BIN = {
  /** Allowed horizontal positions along the front of the room. */
  xPositions: [-2.4, -1.2, 0, 1.2, 2.4] as const,
  z: -5.4,
  baseY: 0,
  height: 0.82,
  innerRadius: 0.34,
  outerRadius: 0.38,
  moveTime: 0.9,
} as const;

export const BALL = {
  radius: 0.115,
} as const;

/** Where the ball leaves the throwing hand, relative to the player's bench. */
export const HAND_ORIGIN = {
  y: 1.16,
  forward: 0.3,
  side: 0.14,
} as const;

export const PHYSICS = {
  gravity: 10,
  minSpeed: 6.5,
  maxSpeed: 16.5,
  fixedDt: 1 / 120,
  restitution: 0.42,
  friction: 0.72,
  /** Hard cap so a throw always resolves. */
  maxFlightTime: 6,
  /** After the first significant landing, how long to keep simulating. */
  settleTime: 0.85,
} as const;

export const AIM = {
  /** Maximum yaw either side of straight ahead (radians). */
  yawLimit: 1.0,
  minPitch: -0.2,
  maxPitch: 0.95,
  defaultYaw: 0,
  defaultPitch: 0.55,
  defaultPower: 0.45,
  /** Power units gained per second while charging. */
  chargeRate: 1.15,
} as const;

export const THROWS_PER_SET = 5;

/** A full run lasts this many sets (each set = THROWS_PER_SET throws). */
export const SETS_PER_GAME = 5;

export const TIMING = {
  /** Pause after a throw resolves before the next ball is handed over. */
  resolvePause: 0.75,
  /** How long the settle / camera transition feels. */
  seatTransition: 1.5,
  /** Time a landed paper ball lingers before fading out. */
  ballLinger: 6,
  maxLandedBalls: 8,
} as const;

export const CAMERA = {
  fov: 55,
  near: 0.05,
  far: 120,
  /** Camera height above the floor while seated. */
  height: 2.95,
  /** How far behind the bench the camera sits. */
  behind: 3.15,
  /** Camera X is pulled this fraction of the way towards the centre aisle. */
  sideFactor: 0.5,
  /** Never let the camera drift past this Z (keeps it inside the room). */
  maxPosZ: 7.1,
  /** Neutral pitch used by the look point. */
  defaultLookPitch: 0.45,
  /** Look point: lateral / vertical spot and how far ahead of the bench it sits. */
  aheadSide: 0.35,
  aheadHeight: 1.25,
  aheadDistance: 6.0,
  /** How much of the aim direction bleeds into the look target. */
  aimBlend: 0.42,
  aimYawShift: 4.5,
  aimPitchShift: 3.2,
  posSmooth: 3.4,
  lookSmooth: 5.0,
} as const;
