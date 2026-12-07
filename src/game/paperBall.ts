import * as THREE from 'three';
import { makeRng } from '../core/math';

let sharedMaterial: THREE.MeshStandardMaterial | null = null;

/** Smooth, slightly warm paper material shared by every crumpled ball. */
export function paperMaterial(): THREE.MeshStandardMaterial {
  if (!sharedMaterial) {
    sharedMaterial = new THREE.MeshStandardMaterial({
      color: 0xf6f3ec,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });
  }
  return sharedMaterial;
}

/**
 * A crumpled paper ball built from a lightly displaced icosahedron so it reads
 * as folded paper rather than a smooth sphere. Procedural and dependency free.
 */
export function createPaperBall(radius: number, seed = 7): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const rng = makeRng(seed);
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    // Random radius wobble creates the irregular folds / creases.
    const wobble = 0.82 + rng() * 0.3;
    v.copy(dir.multiplyScalar(radius * wobble));
    // A little tangential jitter breaks the spherical silhouette.
    v.x += (rng() - 0.5) * radius * 0.22;
    v.y += (rng() - 0.5) * radius * 0.22;
    v.z += (rng() - 0.5) * radius * 0.22;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, paperMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
