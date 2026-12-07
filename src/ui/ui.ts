import { THROWS_PER_SET } from '../core/constants';

/** Kinds of floating feedback message, each gets its own colour / motion. */
export type FlashKind = 'basket' | 'miss' | 'seat' | 'set';

export interface HudState {
  score: number;
  best: number;
  setNumber: number;
  setsTotal: number;
  throwsUsed: number;
  seatLabel: string;
  power: number;
  charging: boolean;
}

export interface UICallbacks {
  onPlay(): void;
  onRestart(): void;
  onResume(): void;
  onMainMenu(): void;
  onToggleSound(): void;
  onToggleFullscreen(): void;
  onThrowStart(): void;
  onThrowEnd(): void;
  onPause(): void;
}

const STYLE_ID = 'crumbled-paper-styles';

const CSS = `
#ui, #ui * { -webkit-tap-highlight-color: transparent; }
.cp-root { position: absolute; inset: 0; pointer-events: none; user-select: none;
  font-family: "Trebuchet MS", "Segoe UI", system-ui, sans-serif; color: #f2f5ff; }
.cp-hidden { display: none !important; }

/* ---------------- HUD ---------------- */
.cp-hud { position: absolute; inset: 0; opacity: 0; transition: opacity .25s ease; }
.cp-hud.cp-on { opacity: 1; }
.cp-hud-top { position: absolute; top: 0; left: 0; right: 0; display: flex; gap: 8px;
  justify-content: space-between; align-items: flex-start; padding: 12px 14px;
  padding-top: max(12px, env(safe-area-inset-top)); }
.cp-chip { background: rgba(16,22,40,.62); border: 1px solid rgba(160,190,255,.22);
  border-radius: 12px; padding: 6px 12px; backdrop-filter: blur(6px); box-shadow: 0 6px 18px rgba(0,0,0,.28); }
.cp-chip .cp-k { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; opacity: .62; }
.cp-chip .cp-v { font-size: 20px; font-weight: 700; line-height: 1.1; }
.cp-col { display: flex; flex-direction: column; gap: 8px; }
.cp-center { display: flex; flex-direction: column; gap: 6px; align-items: center; }
.cp-center .cp-chip { text-align: center; }
.cp-center .cp-v { font-size: 15px; }
.cp-icons { display: flex; gap: 8px; }
.cp-icon { pointer-events: auto; cursor: pointer; width: 44px; height: 44px; border-radius: 12px;
  background: rgba(16,22,40,.62); border: 1px solid rgba(160,190,255,.22); color: #f2f5ff;
  font-size: 18px; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(6px); }
.cp-icon:active { transform: scale(.94); }

.cp-hud-bottom { position: absolute; left: 0; right: 0; bottom: 0; display: flex;
  align-items: flex-end; justify-content: space-between; gap: 12px;
  padding: 14px; padding-bottom: max(14px, env(safe-area-inset-bottom)); }
.cp-ammo { display: flex; gap: 6px; align-items: center; }
.cp-dot { width: 15px; height: 15px; border-radius: 50%; border: 2px solid rgba(190,210,255,.55);
  background: rgba(20,28,52,.5); transition: transform .15s ease, background .15s ease; }
.cp-dot.cp-used { background: rgba(255,255,255,.14); border-color: rgba(160,180,220,.3); transform: scale(.82); }

.cp-power { position: absolute; left: 50%; bottom: 78px; transform: translateX(-50%);
  width: min(320px, 56vw); text-align: center; }
.cp-power .cp-pk { font-size: 10px; letter-spacing: .16em; text-transform: uppercase; opacity: .7; margin-bottom: 5px; }
.cp-powerbar { height: 12px; border-radius: 8px; overflow: hidden; background: rgba(14,20,38,.66);
  border: 1px solid rgba(160,190,255,.24); }
.cp-powerfill { height: 100%; width: 0%; border-radius: 8px;
  background: linear-gradient(90deg, #6fe39a, #ffd35c 55%, #ff7a6b); transition: width .05s linear; }
.cp-power.cp-charging .cp-powerbar { box-shadow: 0 0 14px rgba(255,180,90,.55); }

.cp-throw { pointer-events: auto; cursor: pointer; margin-left: auto; width: 96px; height: 96px;
  border-radius: 50%; border: 3px solid rgba(180,205,255,.5); color: #10203f; font-weight: 800;
  font-size: 15px; letter-spacing: .06em; background: radial-gradient(circle at 35% 30%, #ffffff, #bcd4ff 60%, #7fa6ee);
  box-shadow: 0 10px 24px rgba(0,0,0,.4); display: flex; align-items: center; justify-content: center; }
.cp-throw:active { transform: scale(.95); }
.cp-throw.cp-disabled { opacity: .45; pointer-events: none; }

/* ---------------- Feedback flash ---------------- */
.cp-flash { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%) scale(.8);
  font-size: clamp(26px, 6vw, 46px); font-weight: 800; letter-spacing: .03em; opacity: 0;
  text-shadow: 0 4px 18px rgba(0,0,0,.55); white-space: nowrap; }
.cp-flash.cp-show { animation: cp-pop 1.15s ease forwards; }
.cp-flash.cp-basket { color: #8ff0b1; }
.cp-flash.cp-miss { color: #ff9b8f; }
.cp-flash.cp-seat { color: #9ec4ff; }
.cp-flash.cp-set { color: #ffd873; }
@keyframes cp-pop {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(.7); }
  18% { opacity: 1; transform: translate(-50%, -50%) scale(1.08); }
  75% { opacity: 1; transform: translate(-50%, -58%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -78%) scale(.96); }
}

/* ---------------- Screens ---------------- */
.cp-screen { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: 22px; pointer-events: auto; background: radial-gradient(circle at 50% 25%, rgba(30,44,84,.55), rgba(6,9,20,.86)); }
.cp-screen.cp-clear { background: rgba(6,9,20,.55); }
.cp-panel { width: min(460px, 92vw); background: linear-gradient(180deg, rgba(24,32,58,.96), rgba(14,19,36,.96));
  border: 1px solid rgba(160,190,255,.24); border-radius: 20px; padding: 26px 24px; text-align: center;
  box-shadow: 0 24px 60px rgba(0,0,0,.55); max-height: 92vh; overflow-y: auto; }
.cp-title { font-size: clamp(28px, 8vw, 44px); font-weight: 800; letter-spacing: .06em; margin: 0 0 4px;
  background: linear-gradient(90deg, #ffffff, #a9c6ff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.cp-sub { font-size: 13px; opacity: .72; margin: 0 0 20px; letter-spacing: .04em; }
.cp-btn { display: block; width: 100%; margin: 9px 0; padding: 14px 18px; border-radius: 13px; cursor: pointer;
  font-size: 16px; font-weight: 700; letter-spacing: .04em; color: #0f1c38; border: none;
  background: linear-gradient(180deg, #cfe0ff, #8fb6f5); box-shadow: 0 8px 18px rgba(0,0,0,.3); }
.cp-btn.cp-ghost { background: rgba(255,255,255,.08); color: #e8eeff; border: 1px solid rgba(170,195,255,.3); box-shadow: none; }
.cp-btn:active { transform: translateY(1px) scale(.99); }
.cp-stats { display: flex; gap: 12px; justify-content: center; margin: 6px 0 18px; }
.cp-stat { flex: 1; background: rgba(10,15,30,.5); border: 1px solid rgba(160,190,255,.2); border-radius: 13px; padding: 12px 8px; }
.cp-stat .cp-k { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; opacity: .65; }
.cp-stat .cp-v { font-size: 26px; font-weight: 800; }
.cp-banner { font-size: 12px; letter-spacing: .2em; text-transform: uppercase; opacity: .68; margin-bottom: 6px; }
.cp-newbest { color: #ffd873; font-weight: 700; font-size: 14px; margin-bottom: 14px; }
.cp-help { text-align: left; font-size: 14px; line-height: 1.6; opacity: .9; margin: 0 0 18px; padding-left: 18px; }
.cp-help li { margin-bottom: 7px; }
.cp-sound-row { display: flex; justify-content: space-between; align-items: center; font-size: 14px; opacity: .9;
  margin-bottom: 16px; padding: 10px 14px; border-radius: 12px; background: rgba(10,15,30,.4); border: 1px solid rgba(160,190,255,.18); }
.cp-credit { margin-top: 16px; font-size: 11px; letter-spacing: .2em; text-transform: uppercase; opacity: .58; }
.cp-credit b { color: #a9c6ff; font-weight: 700; }
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * All of the DOM-based interface: main menu, how-to-play, the in-game HUD,
 * floating feedback, pause overlay and the game-over summary. The game logic
 * only talks to this class through small, explicit methods.
 */
export class UI {
  private readonly cb: UICallbacks;

  private readonly hud: HTMLDivElement;
  private readonly scoreValue: HTMLElement;
  private readonly bestValue: HTMLElement;
  private readonly seatValue: HTMLElement;
  private readonly setValue: HTMLElement;
  private readonly dots: HTMLElement[] = [];
  private readonly powerWrap: HTMLDivElement;
  private readonly powerFill: HTMLElement;
  private readonly throwBtn: HTMLButtonElement;
  private readonly flashEl: HTMLDivElement;

  private readonly fsButton: HTMLButtonElement;
  private readonly menuFsBtn: HTMLButtonElement;

  private readonly menuScreen: HTMLDivElement;
  private readonly menuBest: HTMLElement;
  private readonly soundLabel: HTMLElement;
  private readonly soundToggle: HTMLButtonElement;

  private readonly howToScreen: HTMLDivElement;
  private readonly pauseScreen: HTMLDivElement;
  private readonly overScreen: HTMLDivElement;
  private readonly overFinal: HTMLElement;
  private readonly overBest: HTMLElement;
  private readonly overNewBest: HTMLElement;

  private flashTimer = 0;

  constructor(root: HTMLElement, cb: UICallbacks) {
    this.cb = cb;

    if (!document.getElementById(STYLE_ID)) {
      const style = el('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const container = el('div', 'cp-root');

    // ---- HUD ----
    this.hud = el('div', 'cp-hud');
    const top = el('div', 'cp-hud-top');
    const left = el('div', 'cp-col');
    const scoreChip = el('div', 'cp-chip');
    scoreChip.append(el('div', 'cp-k', 'Score'));
    this.scoreValue = el('div', 'cp-v', '0');
    scoreChip.append(this.scoreValue);
    const bestChip = el('div', 'cp-chip');
    bestChip.append(el('div', 'cp-k', 'Best'));
    this.bestValue = el('div', 'cp-v', '0');
    bestChip.append(this.bestValue);
    left.append(scoreChip, bestChip);

    const center = el('div', 'cp-center');
    const seatChip = el('div', 'cp-chip');
    this.seatValue = el('div', 'cp-v', 'Row 1, Seat 1');
    seatChip.append(this.seatValue);
    const setChip = el('div', 'cp-chip');
    this.setValue = el('div', 'cp-v', 'Set 1 / 5');
    setChip.append(this.setValue);
    center.append(seatChip, setChip);

    const right = el('div', 'cp-icons');
    this.fsButton = el('button', 'cp-icon', '⛶');
    this.fsButton.type = 'button';
    this.fsButton.setAttribute('aria-label', 'Fullscreen');
    this.fsButton.addEventListener('click', () => this.cb.onToggleFullscreen());
    this.soundToggle = el('button', 'cp-icon', '🔊');
    this.soundToggle.type = 'button';
    this.soundToggle.setAttribute('aria-label', 'Toggle sound');
    this.soundToggle.addEventListener('click', () => this.cb.onToggleSound());
    const pauseBtn = el('button', 'cp-icon', '⏸');
    pauseBtn.type = 'button';
    pauseBtn.setAttribute('aria-label', 'Pause');
    pauseBtn.addEventListener('click', () => this.cb.onPause());
    right.append(this.fsButton, this.soundToggle, pauseBtn);
    top.append(left, center, right);

    const bottom = el('div', 'cp-hud-bottom');
    const ammo = el('div', 'cp-ammo');
    for (let i = 0; i < THROWS_PER_SET; i++) {
      const dot = el('div', 'cp-dot');
      this.dots.push(dot);
      ammo.append(dot);
    }
    this.throwBtn = el('button', 'cp-throw', 'THROW');
    this.throwBtn.type = 'button';
    this.throwBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onThrowStart();
    });
    const endThrow = (e: Event) => {
      e.preventDefault();
      this.cb.onThrowEnd();
    };
    this.throwBtn.addEventListener('pointerup', endThrow);
    this.throwBtn.addEventListener('pointercancel', endThrow);
    this.throwBtn.addEventListener('pointerleave', endThrow);
    bottom.append(ammo, this.throwBtn);

    this.powerWrap = el('div', 'cp-power');
    this.powerWrap.append(el('div', 'cp-pk', 'Power'));
    const powerBar = el('div', 'cp-powerbar');
    this.powerFill = el('div', 'cp-powerfill');
    powerBar.append(this.powerFill);
    this.powerWrap.append(powerBar);

    this.hud.append(top, bottom, this.powerWrap);

    // ---- Feedback flash ----
    this.flashEl = el('div', 'cp-flash');

    // ---- Main menu ----
    this.menuScreen = el('div', 'cp-screen cp-menu');
    const menuPanel = el('div', 'cp-panel');
    menuPanel.append(el('h1', 'cp-title', 'CRUMBLED PAPER'));
    menuPanel.append(el('p', 'cp-sub', 'Sink the paper ball from your classroom bench.'));
    const menuStats = el('div', 'cp-stats');
    const bestStat = el('div', 'cp-stat');
    bestStat.append(el('div', 'cp-k', 'Best Score'));
    this.menuBest = el('div', 'cp-v', '0');
    bestStat.append(this.menuBest);
    menuStats.append(bestStat);
    menuPanel.append(menuStats);
    const playBtn = el('button', 'cp-btn', '▶  Play');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => this.cb.onPlay());
    const howBtn = el('button', 'cp-btn cp-ghost', 'How to Play');
    howBtn.type = 'button';
    howBtn.addEventListener('click', () => this.showHowTo());
    this.menuFsBtn = el('button', 'cp-btn cp-ghost', '⛶  Fullscreen');
    this.menuFsBtn.type = 'button';
    this.menuFsBtn.addEventListener('click', () => this.cb.onToggleFullscreen());
    this.soundLabel = el('span', '', 'Sound: On');
    const soundRow = el('div', 'cp-sound-row');
    soundRow.append(this.soundLabel);
    const soundSmall = el('button', 'cp-btn cp-ghost', 'Toggle');
    soundSmall.type = 'button';
    soundSmall.style.width = 'auto';
    soundSmall.style.margin = '0';
    soundSmall.style.padding = '8px 16px';
    soundSmall.addEventListener('click', () => this.cb.onToggleSound());
    soundRow.append(soundSmall);
    const credit = el('div', 'cp-credit');
    credit.append(el('span', '', 'Developed by '));
    credit.append(el('b', '', 'PRAKALP STUDIOS'));
    menuPanel.append(playBtn, howBtn, this.menuFsBtn, soundRow, credit);
    this.menuScreen.append(menuPanel);

    // ---- How to play ----
    this.howToScreen = el('div', 'cp-screen cp-hidden');
    const howPanel = el('div', 'cp-panel');
    howPanel.append(el('h2', 'cp-title', 'How to Play'));
    howPanel.append(el('p', 'cp-sub', 'Throwing mechanics & controls'));
    const list = el('ul', 'cp-help');
    const tips = [
      'You sit at a random bench. Each set gives you 5 paper balls — one throw per ball.',
      'Desktop: move the mouse to aim, hold the mouse button to charge power, release to throw.',
      'Mobile: drag on the screen to aim, then press and hold the THROW button to charge and release to launch.',
      'The dotted arc previews the real flight path — use it to line up your shot.',
      'A clean basket needs the ball to drop through the opening. Clipping the rim or wall does not count.',
      'Every basket scores a point and nudges the dustbin along the front of the room.',
      'After all 5 throws you move to a different bench. R restarts, Esc pauses.',
      'Score as many baskets as you can across the whole run!',
    ];
    for (const t of tips) list.append(el('li', '', t));
    howPanel.append(list);
    const backBtn = el('button', 'cp-btn', '◀  Back');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => this.hideHowTo());
    howPanel.append(backBtn);
    this.howToScreen.append(howPanel);

    // ---- Pause ----
    this.pauseScreen = el('div', 'cp-screen cp-clear cp-hidden');
    const pausePanel = el('div', 'cp-panel');
    pausePanel.append(el('div', 'cp-banner', 'Paused'));
    pausePanel.append(el('h2', 'cp-title', 'Taking a Break'));
    const resumeBtn = el('button', 'cp-btn', '▶  Resume');
    resumeBtn.type = 'button';
    resumeBtn.addEventListener('click', () => this.cb.onResume());
    const restartBtn = el('button', 'cp-btn cp-ghost', '↻  Restart');
    restartBtn.type = 'button';
    restartBtn.addEventListener('click', () => this.cb.onRestart());
    const menuBtn = el('button', 'cp-btn cp-ghost', '⌂  Main Menu');
    menuBtn.type = 'button';
    menuBtn.addEventListener('click', () => this.cb.onMainMenu());
    pausePanel.append(resumeBtn, restartBtn, menuBtn);
    this.pauseScreen.append(pausePanel);

    // ---- Game over ----
    this.overScreen = el('div', 'cp-screen cp-hidden');
    const overPanel = el('div', 'cp-panel');
    overPanel.append(el('div', 'cp-banner', 'Run Complete'));
    overPanel.append(el('h2', 'cp-title', 'GAME OVER'));
    const overStats = el('div', 'cp-stats');
    const finalStat = el('div', 'cp-stat');
    finalStat.append(el('div', 'cp-k', 'Final Score'));
    this.overFinal = el('div', 'cp-v', '0');
    finalStat.append(this.overFinal);
    const overBestStat = el('div', 'cp-stat');
    overBestStat.append(el('div', 'cp-k', 'Best Score'));
    this.overBest = el('div', 'cp-v', '0');
    overBestStat.append(this.overBest);
    overStats.append(finalStat, overBestStat);
    overPanel.append(overStats);
    this.overNewBest = el('div', 'cp-newbest cp-hidden', '★ New personal best!');
    overPanel.append(this.overNewBest);
    const againBtn = el('button', 'cp-btn', '↻  Play Again');
    againBtn.type = 'button';
    againBtn.addEventListener('click', () => this.cb.onRestart());
    const overMenuBtn = el('button', 'cp-btn cp-ghost', '⌂  Main Menu');
    overMenuBtn.type = 'button';
    overMenuBtn.addEventListener('click', () => this.cb.onMainMenu());
    overPanel.append(againBtn, overMenuBtn);
    this.overScreen.append(overPanel);

    container.append(this.hud, this.flashEl, this.menuScreen, this.howToScreen, this.pauseScreen, this.overScreen);
    root.appendChild(container);
  }

  // ---- screens ----
  showMenu(best: number): void {
    this.menuBest.textContent = String(best);
    this.menuScreen.classList.remove('cp-hidden');
    this.howToScreen.classList.add('cp-hidden');
    this.pauseScreen.classList.add('cp-hidden');
    this.overScreen.classList.add('cp-hidden');
  }

  hideMenu(): void {
    this.menuScreen.classList.add('cp-hidden');
  }

  showHowTo(): void {
    this.howToScreen.classList.remove('cp-hidden');
    this.menuScreen.classList.add('cp-hidden');
  }

  hideHowTo(): void {
    this.howToScreen.classList.add('cp-hidden');
    this.menuScreen.classList.remove('cp-hidden');
  }

  showHud(): void {
    this.hud.classList.add('cp-on');
  }

  hideHud(): void {
    this.hud.classList.remove('cp-on');
  }

  showPause(): void {
    this.pauseScreen.classList.remove('cp-hidden');
  }

  hidePause(): void {
    this.pauseScreen.classList.add('cp-hidden');
  }

  showGameOver(finalScore: number, best: number, isNewBest: boolean): void {
    this.overFinal.textContent = String(finalScore);
    this.overBest.textContent = String(best);
    this.overNewBest.classList.toggle('cp-hidden', !isNewBest);
    this.overScreen.classList.remove('cp-hidden');
  }

  hideGameOver(): void {
    this.overScreen.classList.add('cp-hidden');
  }

  // ---- HUD updates ----
  updateHud(state: HudState): void {
    this.scoreValue.textContent = String(state.score);
    this.bestValue.textContent = String(state.best);
    this.seatValue.textContent = state.seatLabel;
    this.setValue.textContent = `Set ${state.setNumber} / ${state.setsTotal}`;
    for (let i = 0; i < this.dots.length; i++) {
      this.dots[i].classList.toggle('cp-used', i < state.throwsUsed);
    }
    const pct = Math.round(Math.max(0, Math.min(1, state.power)) * 100);
    this.powerFill.style.width = `${pct}%`;
    this.powerWrap.classList.toggle('cp-charging', state.charging);
  }

  setThrowEnabled(enabled: boolean): void {
    this.throwBtn.classList.toggle('cp-disabled', !enabled);
  }

  setSound(enabled: boolean): void {
    const text = `Sound: ${enabled ? 'On' : 'Off'}`;
    this.soundLabel.textContent = text;
    this.soundToggle.textContent = enabled ? '🔊' : '🔇';
  }

  setFullscreen(on: boolean): void {
    this.fsButton.textContent = on ? '⤡' : '⛶';
    this.fsButton.setAttribute('aria-label', on ? 'Exit fullscreen' : 'Fullscreen');
    this.menuFsBtn.textContent = on ? '⤡  Exit Fullscreen' : '⛶  Fullscreen';
  }

  flash(text: string, kind: FlashKind): void {
    window.clearTimeout(this.flashTimer);
    this.flashEl.textContent = text;
    this.flashEl.className = `cp-flash cp-${kind}`;
    // Force a reflow so the animation restarts even for repeated messages.
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('cp-show');
    this.flashTimer = window.setTimeout(() => {
      this.flashEl.classList.remove('cp-show');
    }, 1200);
  }
}
