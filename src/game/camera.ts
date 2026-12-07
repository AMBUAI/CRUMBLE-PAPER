import * as THREE from 'three';
import { CAMERA } from '../core/constants';
import { clamp, smoothFactor } from '../core/math';

/**
 * The player's viewpoint: a relaxed "sitting at your desk" camera that lives
 * behind and above the current bench and gently follows the aim.
 *
 * It always looks towards the front of the classroom (where the whiteboard and
 * dustbin are) and blends a fraction of the aim direction into the look target,
 * so aiming feels responsive without ever losing sight of the target area.
 */
export class PlayerCamera {
  readonly camera: THREE.PerspectiveCamera;

  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly targetPos = new THREE.Vector3();
  private readonly targetLook = new THREE.Vector3();

  private seatX = 0;
  private seatZ = 0;

  constructor(aspect = 1) {
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, aspect, CAMERA.near, CAMERA.far);
    this.placeImmediate(0, 0, 0, CAMERA.defaultLookPitch);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Smoothly glide to a new bench (the brief forbids a hard cut). */
  setSeat(x: number, z: number): void {
    this.seatX = x;
    this.seatZ = z;
  }

  /** Jump straight to a bench with no animation (used on a fresh start). */
  snapToSeat(x: number, z: number, yaw = 0, pitch = CAMERA.defaultLookPitch): void {
    this.placeImmediate(x, z, yaw, pitch);
  }

  update(dt: number, yaw: number, pitch: number): void {
    this.computeTargets(yaw, pitch);
    const pf = smoothFactor(CAMERA.posSmooth, dt);
    const lf = smoothFactor(CAMERA.lookSmooth, dt);
    this.pos.lerp(this.targetPos, pf);
    this.look.lerp(this.targetLook, lf);
    this.apply();
  }

  private placeImmediate(x: number, z: number, yaw: number, pitch: number): void {
    this.seatX = x;
    this.seatZ = z;
    this.computeTargets(yaw, pitch);
    this.pos.copy(this.targetPos);
    this.look.copy(this.targetLook);
    this.apply();
  }

  private computeTargets(yaw: number, pitch: number): void {
    // Camera sits behind the bench, pulled a little towards the centre aisle.
    const camX = this.seatX * CAMERA.sideFactor;
    const camZ = Math.min(this.seatZ + CAMERA.behind, CAMERA.maxPosZ);
    this.targetPos.set(camX, CAMERA.height, camZ);

    // Look point is a spot near the front of the room, nudged by the aim.
    const aheadX = this.seatX * CAMERA.aheadSide;
    const aheadY = CAMERA.aheadHeight;
    const aheadZ = clamp(this.seatZ - CAMERA.aheadDistance, -3.0, 4.0);
    const lookX = aheadX + Math.sin(yaw) * CAMERA.aimYawShift * CAMERA.aimBlend;
    const lookY = aheadY + Math.sin(pitch) * CAMERA.aimPitchShift * CAMERA.aimBlend;
    this.targetLook.set(lookX, lookY, aheadZ);
  }

  private apply(): void {
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }
}
