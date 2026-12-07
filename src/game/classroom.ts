import * as THREE from 'three';
import { BIN, CLASSROOM, DESK, ROW_Z, SEAT_X } from '../core/constants';
import type { AABB } from '../core/types';
import { smoothFactor } from '../core/math';
import { createPaperBall } from './paperBall';
import type { BinGeometry } from './basket';

export interface Dustbin {
  group: THREE.Group;
  /** Current animated X position. */
  currentX: number;
  readonly z: number;
  readonly baseY: number;
  readonly height: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
  /** Smoothly move towards a new horizontal position. */
  setTargetX(x: number): void;
  snapTo(x: number): void;
  update(dt: number): void;
  /** Live geometry for physics / scoring (uses the current animated X). */
  geometry(): BinGeometry;
}

export interface Classroom {
  group: THREE.Group;
  /** Static collision boxes for every desk top. */
  desks: AABB[];
  bin: Dustbin;
  /** Bench x/z in row-major order (index 0..8), matching benches.ts. */
  benchPositions: { x: number; z: number }[];
  update(dt: number): void;
  dispose(): void;
}

function canvasTexture(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  size = 256,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeFloorTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = '#c9c3b4';
    ctx.fillRect(0, 0, size, size);
    // Subtle speckle for a worn tile look.
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(120,112,96,${0.04 + Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
    ctx.strokeStyle = 'rgba(90,84,70,0.5)';
    ctx.lineWidth = 3;
    const half = size / 2;
    ctx.strokeRect(0, 0, half, half);
    ctx.strokeRect(half, 0, half, half);
    ctx.strokeRect(0, half, half, half);
    ctx.strokeRect(half, half, half, half);
  });
}

function makeBoardTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = '#f3f6f1';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(70,110,150,0.55)';
    ctx.lineWidth = 2;
    // Faint "notes" written on the board.
    ctx.beginPath();
    ctx.moveTo(30, 60);
    ctx.lineTo(size - 40, 60);
    ctx.moveTo(30, 96);
    ctx.lineTo(size - 90, 96);
    ctx.moveTo(30, 132);
    ctx.lineTo(size - 60, 132);
    ctx.moveTo(30, 168);
    ctx.lineTo(size - 120, 168);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(size - 70, 190, 34, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/** Open metal-mesh texture for the waste basket walls. */
function makeMeshTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, size) => {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = '#8b98a8';
    ctx.lineWidth = 6;
    const step = size / 5;
    for (let i = 0; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }
  });
}

function makeWoodTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = '#a9773f';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = `rgba(90,58,28,${0.06 + Math.random() * 0.14})`;
      ctx.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + (Math.random() - 0.5) * 18, size * 0.7, y + (Math.random() - 0.5) * 18, size, y + (Math.random() - 0.5) * 10);
      ctx.stroke();
    }
  });
}

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}

function createDesk(
  x: number,
  z: number,
  wood: THREE.Material,
  metal: THREE.Material,
  deskTopMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  const top = new THREE.Mesh(
    new THREE.BoxGeometry(DESK.width, DESK.topThickness, DESK.depth),
    deskTopMat,
  );
  top.position.set(0, DESK.topY + DESK.topThickness / 2, -0.16);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const legGeo = new THREE.BoxGeometry(0.07, DESK.topY, 0.07);
  const legOffsets: [number, number][] = [
    [-DESK.width / 2 + 0.08, -0.16 - DESK.depth / 2 + 0.08],
    [DESK.width / 2 - 0.08, -0.16 - DESK.depth / 2 + 0.08],
    [-DESK.width / 2 + 0.08, -0.16 + DESK.depth / 2 - 0.08],
    [DESK.width / 2 - 0.08, -0.16 + DESK.depth / 2 - 0.08],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, metal);
    leg.position.set(lx, DESK.topY / 2, lz);
    leg.castShadow = true;
    g.add(leg);
  }

  // Attached bench seat behind the desk.
  const seat = new THREE.Mesh(new THREE.BoxGeometry(DESK.width * 0.9, 0.06, DESK.seatDepth), wood);
  seat.position.set(0, 0.45, 0.42);
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);

  const seatLegGeo = new THREE.BoxGeometry(0.06, 0.45, 0.06);
  for (const lx of [-DESK.width / 2 + 0.1, DESK.width / 2 - 0.1]) {
    const leg = new THREE.Mesh(seatLegGeo, metal);
    leg.position.set(lx, 0.225, 0.42);
    leg.castShadow = true;
    g.add(leg);
  }

  const back = new THREE.Mesh(new THREE.BoxGeometry(DESK.width * 0.9, 0.32, 0.05), wood);
  back.position.set(0, 0.78, 0.42 + DESK.seatDepth / 2 - 0.03);
  back.castShadow = true;
  g.add(back);

  g.position.set(x, 0, z);
  return g;
}

function createDustbin(meshTex: THREE.Texture): Dustbin {
  const group = new THREE.Group();
  const { height, innerRadius, outerRadius, baseY } = BIN;

  const wallMat = new THREE.MeshStandardMaterial({
    map: meshTex,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    metalness: 0.55,
    roughness: 0.45,
    color: 0xcfd6df,
  });
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(outerRadius, outerRadius * 0.92, height, 28, 1, true),
    wallMat,
  );
  wall.position.y = baseY + height / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(outerRadius, 0.028, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xe6ebf2, metalness: 0.7, roughness: 0.35 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = baseY + height;
  rim.castShadow = true;
  group.add(rim);

  const bottom = new THREE.Mesh(
    new THREE.CylinderGeometry(outerRadius * 0.92, outerRadius * 0.92, 0.04, 28),
    new THREE.MeshStandardMaterial({ color: 0x76808d, metalness: 0.5, roughness: 0.5 }),
  );
  bottom.position.y = baseY + 0.02;
  bottom.receiveShadow = true;
  group.add(bottom);

  const dust = new THREE.Mesh(
    new THREE.CircleGeometry(innerRadius * 0.96, 24),
    new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 1 }),
  );
  dust.rotation.x = -Math.PI / 2;
  dust.position.y = baseY + 0.05;
  group.add(dust);

  let currentX: number = BIN.xPositions[0];
  let targetX: number = currentX;
  group.position.set(currentX, 0, BIN.z);

  return {
    group,
    get currentX() {
      return currentX;
    },
    z: BIN.z,
    baseY,
    height,
    innerRadius,
    outerRadius,
    setTargetX(x: number) {
      targetX = x;
    },
    snapTo(x: number) {
      currentX = x;
      targetX = x;
      group.position.x = x;
    },
    update(dt: number) {
      const t = smoothFactor(6.5, dt);
      currentX += (targetX - currentX) * t;
      group.position.x = currentX;
    },
    geometry(): BinGeometry {
      return {
        x: currentX,
        z: BIN.z,
        baseY,
        height,
        innerRadius,
        outerRadius,
      };
    },
  };
}

export function createClassroom(scene: THREE.Scene): Classroom {
  const group = new THREE.Group();
  scene.add(group);

  const woodTex = makeWoodTexture();
  woodTex.repeat.set(2, 2);
  const wood = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xb98a55, roughness: 0.72, metalness: 0.02 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a929d, roughness: 0.45, metalness: 0.6 });
  const deskTopMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xa9793f, roughness: 0.55, metalness: 0.03 });

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe8edf4, roughness: 0.95 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xf6f8fc, roughness: 1 });

  const roomW = CLASSROOM.maxX - CLASSROOM.minX;
  const roomD = CLASSROOM.backZ - CLASSROOM.frontZ;
  const roomH = CLASSROOM.ceilingY - CLASSROOM.floorY;
  const cx = (CLASSROOM.minX + CLASSROOM.maxX) / 2;
  const cz = (CLASSROOM.frontZ + CLASSROOM.backZ) / 2;

  // Floor
  const floorTex = makeFloorTexture();
  floorTex.repeat.set(6, 8);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0, cz);
  floor.receiveShadow = true;
  group.add(floor);

  // Ceiling
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(cx, roomH, cz);
  group.add(ceiling);

  // Walls (inward facing)
  const makeWall = (w: number, h: number, x: number, y: number, z: number, rotY: number) => {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    wall.position.set(x, y, z);
    wall.rotation.y = rotY;
    wall.receiveShadow = true;
    group.add(wall);
    return wall;
  };
  makeWall(roomW, roomH, cx, roomH / 2, CLASSROOM.frontZ, 0); // front
  makeWall(roomW, roomH, cx, roomH / 2, CLASSROOM.backZ, Math.PI); // back
  makeWall(roomD, roomH, CLASSROOM.minX, roomH / 2, cz, Math.PI / 2); // left
  makeWall(roomD, roomH, CLASSROOM.maxX, roomH / 2, cz, -Math.PI / 2); // right

  // Baseboards
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x3d4a5c, roughness: 0.7 });
  const baseFront = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.18, 0.06), baseMat);
  baseFront.position.set(cx, 0.09, CLASSROOM.frontZ + 0.04);
  group.add(baseFront);
  const baseBack = baseFront.clone();
  baseBack.position.set(cx, 0.09, CLASSROOM.backZ - 0.04);
  group.add(baseBack);

  // Whiteboard on the front wall
  const boardTex = makeBoardTexture();
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.1),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.35, metalness: 0.05 }),
  );
  board.position.set(-0.6, 2.3, CLASSROOM.frontZ + 0.05);
  group.add(board);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x6d7683, roughness: 0.5, metalness: 0.4 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.3, 0.06), frameMat);
  frame.position.set(-0.6, 2.3, CLASSROOM.frontZ + 0.02);
  group.add(frame);

  // Wall clock (right side of the front wall)
  const clock = new THREE.Group();
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 24),
    new THREE.MeshStandardMaterial({ color: 0xfbfbf6, roughness: 0.6 }),
  );
  clock.add(clockFace);
  const clockRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.33, 0.04, 10, 24),
    new THREE.MeshStandardMaterial({ color: 0x33383f, roughness: 0.5 }),
  );
  clock.add(clockRim);
  clock.position.set(4.1, 3.0, CLASSROOM.frontZ + 0.07);
  group.add(clock);

  // Windows on the left wall: bright panels with frames
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xbfe0ff,
    emissive: 0xa9d3ff,
    emissiveIntensity: 0.55,
    roughness: 0.15,
    metalness: 0.05,
  });
  const winFrameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const wz = -3.5 + i * 3.5;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.7), windowGlassMat);
    glass.position.set(CLASSROOM.minX + 0.06, 2.5, wz);
    glass.rotation.y = Math.PI / 2;
    group.add(glass);
    const frameH = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.9, 2.6), winFrameMat);
    frameH.position.set(CLASSROOM.minX + 0.04, 2.5, wz);
    group.add(frameH);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.07), winFrameMat);
    mullion.position.set(CLASSROOM.minX + 0.06, 2.5, wz);
    group.add(mullion);
  }

  // Ceiling lights
  const lightPanelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff4d6,
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });
  for (const lz of [-4, 0.5, 4.5]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.4), lightPanelMat);
    panel.position.set(0, roomH - 0.14, lz);
    group.add(panel);
  }

  // Teacher's desk near the front
  const teacherDesk = new THREE.Group();
  const tTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.9), deskTopMat);
  tTop.position.y = 0.78;
  tTop.castShadow = true;
  tTop.receiveShadow = true;
  teacherDesk.add(tTop);
  const tBody = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.74, 0.82), wood);
  tBody.position.y = 0.37;
  tBody.castShadow = true;
  teacherDesk.add(tBody);
  teacherDesk.position.set(-4.1, 0, -6.6);
  group.add(teacherDesk);

  // Nine student benches (3x3)
  const benchPositions: { x: number; z: number }[] = [];
  const desks: AABB[] = [];
  for (let row = 0; row < ROW_Z.length; row++) {
    for (let seat = 0; seat < SEAT_X.length; seat++) {
      const x = SEAT_X[seat];
      const z = ROW_Z[row];
      const desk = createDesk(x, z, wood, metal, deskTopMat);
      group.add(desk);
      benchPositions.push({ x, z });
      desks.push({
        min: { x: x - DESK.width / 2, y: DESK.topY, z: z - 0.16 - DESK.depth / 2 },
        max: { x: x + DESK.width / 2, y: DESK.topY + DESK.topThickness, z: z - 0.16 + DESK.depth / 2 },
      });
    }
  }

  // A few spare crumpled paper balls on the very back bench for ambience.
  const ambience = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const ball = createPaperBall(0.09, 100 + i);
    ball.position.set(-4.6 + i * 0.22, 0.55, 3.4);
    ambience.add(ball);
  }
  group.add(ambience);

  // Dustbin
  const bin = createDustbin(makeMeshTexture());
  group.add(bin.group);

  // Lighting: warm ceiling fill + sunlight through the left windows.
  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x6f5c46, 0.65);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff3dd, 1.15);
  sun.position.set(-9, 8.5, 3);
  sun.target.position.set(0, 1, -3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 40;
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11;
  sun.shadow.camera.bottom = -11;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);

  const fill1 = new THREE.PointLight(0xfff2d8, 0.5, 16, 2);
  fill1.position.set(0, 4.4, 0.5);
  scene.add(fill1);
  const fill2 = new THREE.PointLight(0xfff2d8, 0.4, 14, 2);
  fill2.position.set(0, 4.4, 4.5);
  scene.add(fill2);

  return {
    group,
    desks,
    benchPositions,
    bin,
    update(dt: number) {
      bin.update(dt);
    },
    dispose() {
      disposeGroup(group);
      scene.remove(hemi);
      scene.remove(sun);
      scene.remove(sun.target);
      scene.remove(fill1);
      scene.remove(fill2);
    },
  };
}
