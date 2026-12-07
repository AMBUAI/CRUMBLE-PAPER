import * as THREE from 'three';
import {
  AIM,
  BALL,
  BIN,
  CAMERA,
  CLASSROOM,
  HAND_ORIGIN,
  PHYSICS,
  SETS_PER_GAME,
  THROWS_PER_SET,
  TIMING,
} from '../core/constants';
import { clamp, makeRng, smoothFactor } from '../core/math';
import type { Vec3 } from '../core/types';
import { AudioManager } from '../core/audio';
import { loadBestScore, loadSoundEnabled, saveBestScore, saveSoundEnabled } from '../core/storage';
import { createClassroom, type Classroom } from './classroom';
import { benchInfo, benchLabel, pickNextBenchIndex } from './benches';
import { binXAt, pickNextBinIndex } from './dustbinLogic';
import { createPaperBall } from './paperBall';
import { stepBall, type World } from './physics';
import { launchVelocity, TrajectoryPreview } from './aiming';
import { PlayerCamera } from './camera';
import { UI } from '../ui/ui';

type Status = 'menu' | 'playing' | 'paused' | 'gameover';
type Phase = 'ready' | 'flying' | 'resolving' | 'transition';

const MENU_BENCH = 7; // back-centre bench: a nice overview for the main menu.

/** Fold a value into a 0..1 ping-pong (triangle) wave. */
function pingPong(x: number): number {
  const m = ((x % 2) + 2) % 2;
  return m <= 1 ? m : 2 - m;
}

type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
};
type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void>;
};

/** True when the page is currently shown in fullscreen (any vendor prefix). */
function isFullscreen(): boolean {
  const doc = document as FsDocument;
  return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * The game orchestrator. It owns the scene, the classroom, the paper balls and
 * the player's camera, and it drives the whole loop: aiming, charging, the
 * projectile flight, basket scoring, dustbin movement and the bench rotation.
 * The DOM interface is a separate module it talks to through a small API.
 */
export class Game {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  private readonly ui: UI;
  private readonly audio: AudioManager;
  private readonly classroom: Classroom;
  private readonly playerCam: PlayerCamera;
  private readonly preview: TrajectoryPreview;
  private readonly canvas: HTMLCanvasElement;
  private readonly rng: () => number;

  private status: Status = 'menu';
  private phase: Phase = 'ready';

  // Aiming / power
  private yaw: number = AIM.defaultYaw;
  private pitch: number = AIM.defaultPitch;
  private power: number = AIM.defaultPower;
  private charging = false;
  private chargeTime = 0;

  // Run state
  private score = 0;
  private best = 0;
  private bestAtStart = 0;
  private setNumber = 1;
  private throwsUsed = 0;
  private benchIndex = MENU_BENCH;
  private binIndex = 2;

  // Projectile state
  private handBall: THREE.Mesh;
  private flyingBall: THREE.Mesh;
  private readonly landedBalls: { mesh: THREE.Mesh; timer: number }[] = [];
  private ballPos: Vec3 = { x: 0, y: 0, z: 0 };
  private ballVel: Vec3 = { x: 0, y: 0, z: 0 };
  private inBin = false;
  private flightTime = 0;
  private settleTimer = 0;
  private spinX = 5;
  private spinZ = 4;

  // Flow timers / flags
  private phaseTimer = 0;
  private seatFlashDone = false;
  private pendingBinMove = false;
  private basketCounted = false;
  private binPulse = 0;
  private menuTime = 0;

  /** Keeps the fullscreen button label in sync with the browser state. */
  private readonly syncFullscreen = (): void => {
    this.ui.setFullscreen(isFullscreen());
  };

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement, audio: AudioManager) {
    this.canvas = canvas;
    this.audio = audio;
    this.rng = makeRng((Date.now() ^ 0x9e3779b9) >>> 0);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e1424);
    this.scene.fog = new THREE.Fog(0x121a2e, 24, 62);

    this.classroom = createClassroom(this.scene);
    this.playerCam = new PlayerCamera(
      canvas.clientWidth / Math.max(1, canvas.clientHeight) || 1,
    );
    this.camera = this.playerCam.camera;

    this.handBall = createPaperBall(BALL.radius, 11);
    this.flyingBall = createPaperBall(BALL.radius, 29);
    this.flyingBall.visible = false;
    this.scene.add(this.handBall, this.flyingBall);

    this.preview = new TrajectoryPreview(this.scene);

    this.best = loadBestScore();
    const soundOn = loadSoundEnabled();
    this.audio.setEnabled(soundOn);

    this.ui = new UI(uiRoot, {
      onPlay: () => this.start(),
      onRestart: () => this.start(),
      onResume: () => this.resume(),
      onMainMenu: () => this.toMenu(),
      onToggleSound: () => this.toggleSound(),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onThrowStart: () => this.beginCharge(),
      onThrowEnd: () => this.endCharge(),
      onPause: () => this.pause(),
    });
    this.ui.setSound(soundOn);
    this.ui.setFullscreen(isFullscreen());
    document.addEventListener('fullscreenchange', this.syncFullscreen);
    document.addEventListener('webkitfullscreenchange', this.syncFullscreen);
    this.ui.showMenu(this.best);
    this.ui.setThrowEnabled(false);

    this.seatTo(MENU_BENCH, true);
    this.handBall.visible = false;
  }

  // ------------------------------------------------------------------ input

  pointerMove(clientX: number, clientY: number): void {
    if (this.status !== 'playing') return;
    const rect = this.canvas.getBoundingClientRect();
    const nx = clamp(((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -1, 1);
    const ny = clamp(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1, -1, 1);
    this.yaw = clamp(nx * AIM.yawLimit, -AIM.yawLimit, AIM.yawLimit);
    this.pitch = clamp(AIM.defaultPitch - ny * 0.7, AIM.minPitch, AIM.maxPitch);
  }

  pointerDown(clientX: number, clientY: number): void {
    if (this.status !== 'playing') return;
    this.pointerMove(clientX, clientY);
    this.beginCharge();
  }

  pointerUp(): void {
    this.endCharge();
  }

  private beginCharge(): void {
    if (this.status !== 'playing' || this.phase !== 'ready') return;
    this.audio.resume();
    if (!this.charging) {
      this.charging = true;
      this.chargeTime = 0;
    }
  }

  private endCharge(): void {
    if (!this.charging) return;
    this.charging = false;
    if (this.status === 'playing' && this.phase === 'ready') this.throwBall();
  }

  // ------------------------------------------------------------- lifecycle

  start(): void {
    this.status = 'playing';
    this.phase = 'ready';
    this.charging = false;
    this.chargeTime = 0;
    this.power = AIM.defaultPower;
    this.yaw = AIM.defaultYaw;
    this.pitch = AIM.defaultPitch;

    this.score = 0;
    this.setNumber = 1;
    this.throwsUsed = 0;
    this.bestAtStart = this.best;
    this.pendingBinMove = false;
    this.basketCounted = false;

    this.clearLandedBalls();
    this.seatTo(pickNextBenchIndex(-1, this.rng), true);

    this.binIndex = Math.floor(this.rng() * BIN.xPositions.length);
    this.classroom.bin.snapTo(binXAt(this.binIndex));

    this.flyingBall.visible = false;
    this.handBall.visible = true;
    this.preview.setVisible(true);

    this.ui.hideMenu();
    this.ui.hideGameOver();
    this.ui.hidePause();
    this.ui.showHud();
    this.ui.setThrowEnabled(true);
    this.refreshHud();
    this.audio.resume();
  }

  private toMenu(): void {
    this.status = 'menu';
    this.phase = 'ready';
    this.charging = false;
    this.clearLandedBalls();
    this.handBall.visible = false;
    this.flyingBall.visible = false;
    this.preview.setVisible(false);
    this.ui.hideHud();
    this.ui.hidePause();
    this.ui.hideGameOver();
    this.ui.showMenu(this.best);
    this.seatTo(MENU_BENCH, true);
  }

  /** Pause from the UI, keyboard or when the window loses focus. */
  pause(): void {
    if (this.status !== 'playing') return;
    this.status = 'paused';
    this.charging = false;
    this.ui.setThrowEnabled(false);
    this.ui.showPause();
    this.audio.playUi();
  }

  /** Toggle pause (Escape key / pause button). */
  togglePause(): void {
    if (this.status === 'playing') this.pause();
    else if (this.status === 'paused') this.resume();
  }

  private resume(): void {
    if (this.status !== 'paused') return;
    this.status = 'playing';
    this.ui.hidePause();
    this.ui.setThrowEnabled(this.phase === 'ready');
    this.audio.playUi();
  }

  private toggleSound(): void {
    const on = !this.audio.enabled;
    this.audio.setEnabled(on);
    saveSoundEnabled(on);
    this.ui.setSound(on);
    if (on) {
      this.audio.resume();
      this.audio.playUi();
    }
  }

  /** Enter / exit browser fullscreen (falls back to vendor prefixes). */
  private toggleFullscreen(): void {
    const doc = document as FsDocument;
    const el = document.documentElement as FsElement;
    const request = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
    const exit = doc.exitFullscreen?.bind(doc) ?? doc.webkitExitFullscreen?.bind(doc);
    if (!isFullscreen()) {
      const result = request?.();
      if (result) void result.catch(() => undefined);
    } else {
      const result = exit?.();
      if (result) void result.catch(() => undefined);
    }
  }

  private gameOver(): void {
    this.status = 'gameover';
    this.charging = false;
    this.handBall.visible = false;
    this.flyingBall.visible = false;
    this.preview.setVisible(false);
    this.ui.setThrowEnabled(false);
    this.refreshHud();
    const isNewBest = this.score > this.bestAtStart;
    this.ui.hideHud();
    this.ui.showGameOver(this.score, this.best, isNewBest);
    this.audio.playSetComplete();
  }

  // ------------------------------------------------------------------ loop

  update(dt: number): void {
    this.classroom.update(dt);
    this.updateBinPulse(dt);

    switch (this.status) {
      case 'menu': {
        this.menuTime += dt;
        const swayYaw = Math.sin(this.menuTime * 0.25) * 0.22;
        this.playerCam.update(dt, swayYaw, CAMERA.defaultLookPitch - 0.06);
        return;
      }
      case 'paused':
        return;
      case 'gameover': {
        this.updateLandedBalls(dt);
        this.playerCam.update(dt, this.yaw, this.pitch);
        return;
      }
      case 'playing':
        break;
    }

    this.updatePlaying(dt);
    this.updateLandedBalls(dt);
    this.playerCam.update(dt, this.yaw, this.pitch);
  }

  private updatePlaying(dt: number): void {
    switch (this.phase) {
      case 'ready':
        this.updateReady(dt);
        break;
      case 'flying':
        this.updateFlying(dt);
        break;
      case 'resolving':
        this.updateResolving(dt);
        break;
      case 'transition':
        this.updateTransition(dt);
        break;
    }
  }

  private updateReady(dt: number): void {
    if (this.charging) {
      this.chargeTime += dt;
      this.power = pingPong(AIM.defaultPower + this.chargeTime * AIM.chargeRate);
    } else {
      this.power += (AIM.defaultPower - this.power) * smoothFactor(6, dt);
    }

    const origin = this.handOrigin();
    this.handBall.visible = true;
    this.handBall.position.set(origin.x, origin.y, origin.z);
    this.handBall.rotation.y += dt * 0.9;

    const world = this.buildWorld();
    const velocity = launchVelocity(this.yaw, this.pitch, this.power);
    this.preview.setVisible(true);
    this.preview.update(origin, velocity, world);

    this.refreshHud();
  }

  private updateFlying(dt: number): void {
    this.flightTime += dt;
    const world = this.buildWorld();

    let acc = dt;
    while (acc > 0 && this.phase === 'flying') {
      const step = Math.min(PHYSICS.fixedDt, acc);
      acc -= step;

      const res = stepBall(this.ballPos, this.ballVel, step, world, this.inBin);
      this.ballPos = res.pos;
      this.ballVel = res.vel;
      this.inBin = res.inBin;

      if (res.scored && !this.basketCounted) {
        this.basketCounted = true;
        this.onBasket();
      }

      const speed = Math.hypot(this.ballVel.x, this.ballVel.y, this.ballVel.z);
      const resting =
        res.contact.floor || res.contact.desk || res.contact.binOuter || res.contact.rim;
      if (resting && speed < 0.7) this.settleTimer += step;
      else this.settleTimer = 0;

      if (this.settleTimer >= PHYSICS.settleTime || this.flightTime >= PHYSICS.maxFlightTime) {
        this.finishFlight();
      }
    }

    if (this.phase === 'flying') {
      this.flyingBall.position.set(this.ballPos.x, this.ballPos.y, this.ballPos.z);
      this.flyingBall.rotation.x += dt * this.spinX;
      this.flyingBall.rotation.z += dt * this.spinZ;
    }
  }

  private updateResolving(dt: number): void {
    this.phaseTimer -= dt;
    if (this.phaseTimer > 0) return;

    this.throwsUsed += 1;
    if (this.throwsUsed >= THROWS_PER_SET) {
      this.beginSetComplete();
    } else {
      this.handBack();
    }
    this.refreshHud();
  }

  private updateTransition(dt: number): void {
    this.phaseTimer -= dt;
    if (!this.seatFlashDone && this.phaseTimer <= TIMING.seatTransition - 0.55) {
      this.seatFlashDone = true;
      this.ui.flash('NEW SEAT!', 'seat');
      this.audio.playSeat();
    }
    if (this.phaseTimer <= 0) {
      this.handBack();
    }
  }

  private handBack(): void {
    this.phase = 'ready';
    this.charging = false;
    this.chargeTime = 0;
    this.power = AIM.defaultPower;
    this.handBall.visible = true;
    this.preview.setVisible(true);
    this.ui.setThrowEnabled(true);
  }

  // ------------------------------------------------------------- gameplay

  private throwBall(): void {
    const origin = this.handOrigin();
    const velocity = launchVelocity(this.yaw, this.pitch, this.power);

    this.ballPos = { x: origin.x, y: origin.y, z: origin.z };
    this.ballVel = velocity;
    this.inBin = false;
    this.flightTime = 0;
    this.settleTimer = 0;
    this.basketCounted = false;
    this.spinX = 4 + this.rng() * 4;
    this.spinZ = 3 + this.rng() * 4;

    this.handBall.visible = false;
    this.flyingBall.visible = true;
    this.flyingBall.position.set(origin.x, origin.y, origin.z);
    this.flyingBall.rotation.set(0, 0, 0);

    this.phase = 'flying';
    this.preview.setVisible(false);
    this.ui.setThrowEnabled(false);
    this.audio.playThrow();
  }

  private finishFlight(): void {
    if (this.basketCounted) {
      // The ball dropped inside the bin, so hide it and slide the bin away.
      this.flyingBall.visible = false;
      if (this.pendingBinMove) {
        this.pendingBinMove = false;
        this.binIndex = pickNextBinIndex(this.binIndex, this.rng);
        this.classroom.bin.setTargetX(binXAt(this.binIndex));
      }
    } else {
      this.landedBalls.push({ mesh: this.flyingBall, timer: TIMING.ballLinger });
      this.pruneLandedBalls();
      this.audio.playMiss();
      this.ui.flash('MISSED!', 'miss');
    }

    // Grab a fresh ball mesh for the next throw.
    this.flyingBall = createPaperBall(BALL.radius, (Math.floor(this.rng() * 1000) + 1) | 0);
    this.flyingBall.visible = false;
    this.scene.add(this.flyingBall);

    this.phase = 'resolving';
    this.phaseTimer = TIMING.resolvePause;
  }

  private onBasket(): void {
    this.score += 1;
    if (this.score > this.best) {
      this.best = this.score;
      saveBestScore(this.best);
    }
    this.pendingBinMove = true;
    this.binPulse = 1;
    this.ui.flash('BASKET!  +1', 'basket');
    this.audio.playBasket();
    this.refreshHud();
  }

  private beginSetComplete(): void {
    if (this.setNumber >= SETS_PER_GAME) {
      this.gameOver();
      return;
    }
    this.phase = 'transition';
    this.phaseTimer = TIMING.seatTransition;
    this.seatFlashDone = false;
    this.throwsUsed = 0;
    this.setNumber += 1;
    this.handBall.visible = false;
    this.preview.setVisible(false);
    this.ui.setThrowEnabled(false);
    this.ui.flash('SET COMPLETE', 'set');
    this.audio.playSetComplete();

    // Pick the next bench immediately so the camera can glide across.
    this.seatTo(pickNextBenchIndex(this.benchIndex, this.rng), false);
  }

  // ---------------------------------------------------------------- helpers

  private seatTo(index: number, snap: boolean): void {
    this.benchIndex = index;
    const b = benchInfo(index);
    if (snap) this.playerCam.snapToSeat(b.x, b.z);
    else this.playerCam.setSeat(b.x, b.z);
  }

  private handOrigin(): Vec3 {
    const b = benchInfo(this.benchIndex);
    return {
      x: b.x + HAND_ORIGIN.side,
      y: HAND_ORIGIN.y,
      z: b.z - HAND_ORIGIN.forward,
    };
  }

  private buildWorld(): World {
    return {
      gravity: PHYSICS.gravity,
      ballRadius: BALL.radius,
      floorY: CLASSROOM.floorY,
      ceilingY: CLASSROOM.ceilingY,
      minX: CLASSROOM.minX,
      maxX: CLASSROOM.maxX,
      minZ: CLASSROOM.frontZ,
      maxZ: CLASSROOM.backZ,
      desks: this.classroom.desks,
      bin: this.classroom.bin.geometry(),
    };
  }

  private updateLandedBalls(dt: number): void {
    for (let i = this.landedBalls.length - 1; i >= 0; i--) {
      const lb = this.landedBalls[i];
      lb.timer -= dt;
      if (lb.timer <= 0) {
        this.scene.remove(lb.mesh);
        lb.mesh.geometry.dispose();
        this.landedBalls.splice(i, 1);
      }
    }
  }

  private pruneLandedBalls(): void {
    while (this.landedBalls.length > TIMING.maxLandedBalls) {
      const lb = this.landedBalls.shift();
      if (lb) {
        this.scene.remove(lb.mesh);
        lb.mesh.geometry.dispose();
      }
    }
  }

  private clearLandedBalls(): void {
    for (const lb of this.landedBalls) {
      this.scene.remove(lb.mesh);
      lb.mesh.geometry.dispose();
    }
    this.landedBalls.length = 0;
  }

  private updateBinPulse(dt: number): void {
    if (this.binPulse <= 0) return;
    this.binPulse = Math.max(0, this.binPulse - dt * 3);
    const s = 1 + 0.12 * this.binPulse;
    this.classroom.bin.group.scale.set(s, s, s);
  }

  private refreshHud(): void {
    this.ui.updateHud({
      score: this.score,
      best: this.best,
      setNumber: this.setNumber,
      setsTotal: SETS_PER_GAME,
      throwsUsed: this.throwsUsed,
      seatLabel: benchLabel(this.benchIndex),
      power: this.power,
      charging: this.charging,
    });
  }

  resize(width: number, height: number): void {
    this.playerCam.setAspect(width / Math.max(1, height));
  }
}
