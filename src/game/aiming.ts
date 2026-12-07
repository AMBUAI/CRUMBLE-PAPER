import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import { dirFromAngles, scale } from '../core/math';
import { powerToSpeed, simulateTrajectory, type World } from './physics';

/** Launch velocity for a given aim, independent of rendering. */
export function launchVelocity(yaw: number, pitch: number, power: number): Vec3 {
  const speed = powerToSpeed(power);
  return scale(dirFromAngles(yaw, pitch), speed);
}

function makeDotTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * A subtle dotted arc showing the predicted flight path. It uses exactly the
 * same physics as the live throw, so it stays honest with the simulation, and it
 * only reveals the path up to the first contact.
 */
export class TrajectoryPreview {
  readonly object: THREE.Points;

  private geometry: THREE.BufferGeometry;
  private positions: Float32Array;
  private maxPoints: number;

  constructor(scene: THREE.Scene, maxPoints = 160) {
    this.maxPoints = maxPoints;
    this.positions = new Float32Array(maxPoints * 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setDrawRange(0, 0);

    const material = new THREE.PointsMaterial({
      size: 0.11,
      map: makeDotTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
      color: 0xfff2c4,
      sizeAttenuation: true,
    });

    this.object = new THREE.Points(this.geometry, material);
    this.object.frustumCulled = false;
    this.object.visible = false;
    scene.add(this.object);
  }

  update(origin: Vec3, velocity: Vec3, world: World): void {
    const { points } = simulateTrajectory(origin, velocity, world, 6, 1 / 90, 3);
    const count = Math.min(points.length, this.maxPoints);
    for (let i = 0; i < count; i++) {
      const p = points[i];
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y;
      this.positions[i * 3 + 2] = p.z;
    }
    this.geometry.setDrawRange(0, count);
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  setVisible(visible: boolean): void {
    this.object.visible = visible;
  }

  dispose(): void {
    this.geometry.dispose();
    (this.object.material as THREE.Material).dispose();
    this.object.removeFromParent();
  }
}
