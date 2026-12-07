import * as THREE from 'three';
import { AudioManager } from './core/audio';
import { Game } from './game/game';

/**
 * Entry point. Creates the WebGL renderer, hands the canvas to the game, wires
 * up input / resize / focus handling and runs the animation loop.
 *
 * The game module owns the Three.js scene and camera; this file is only the
 * adapter between the browser and the game.
 */
function bootstrap(): void {
  const app = document.getElementById('app');
  const uiRoot = document.getElementById('ui');
  if (!app || !uiRoot) throw new Error('Missing #app or #ui container');

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  canvas.style.display = 'block';
  // Canvas sits behind the UI overlay.
  app.insertBefore(canvas, uiRoot);

  const audio = new AudioManager();
  const game = new Game(canvas, uiRoot, audio);

  // ---- rendering / loop ----
  function resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    game.resize(w, h);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  game.resize(window.innerWidth, window.innerHeight);

  const clock = new THREE.Clock();
  const loop = (): void => {
    const dt = Math.min(clock.getDelta(), 0.05);
    game.update(dt);
    renderer.render(game.scene, game.camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // ---- aiming / throwing ----
  canvas.addEventListener('pointerdown', (e) => {
    audio.resume();
    game.pointerDown(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    game.pointerMove(e.clientX, e.clientY);
  });
  // Release anywhere (even off-canvas) to complete the throw.
  window.addEventListener('pointerup', () => game.pointerUp());
  window.addEventListener('pointercancel', () => game.pointerUp());

  // ---- keyboard ----
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      game.togglePause();
    } else if (e.key === 'r' || e.key === 'R') {
      game.start();
    }
  });

  // ---- focus handling ----
  window.addEventListener('blur', () => game.pause());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) game.pause();
  });

  // Resume the audio context on the very first interaction (browser policy).
  window.addEventListener('pointerdown', () => audio.resume(), { once: true });
}

bootstrap();
