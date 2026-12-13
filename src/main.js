import { SoundEngine } from './audio.js';
import { GAME_HEIGHT, GAME_WIDTH, MAX_STAGES } from './constants.js';
import { GameEngine } from './game.js';
import { GameRenderer } from './renderer.js';
import { loadProgress, saveProgress } from './storage.js';

const SVG_SOUND_ON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const SVG_SOUND_OFF = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;

const dom = {
  screens: {
    title: document.getElementById('screen-title'),
    select: document.getElementById('screen-select'),
    game: document.getElementById('screen-game'),
  },
  overlays: {
    pause: document.getElementById('overlay-pause'),
    clear: document.getElementById('overlay-clear'),
    gameover: document.getElementById('overlay-gameover'),
  },
  titleHighScore: document.getElementById('title-highscore'),
  titleUnlocked: document.getElementById('title-unlocked'),
  btnPlay: document.getElementById('btn-play'),
  btnPlayLabel: document.getElementById('btn-play-label'),
  btnToSelect: document.getElementById('btn-to-select'),
  btnTitleSe: document.getElementById('btn-title-se'),
  btnTitleSeLabel: document.getElementById('btn-title-se-label'),

  btnSelectBack: document.getElementById('btn-select-back'),
  selectProgressLabel: document.getElementById('select-progress-label'),
  selectHighScore: document.getElementById('select-highscore'),
  stageGrid: document.getElementById('stage-grid'),
  stageScrollArea: document.getElementById('stage-scroll-area'),

  hudStage: document.getElementById('hud-stage'),
  hudPattern: document.getElementById('hud-pattern'),
  hudScore: document.getElementById('hud-score'),
  hudCombo: document.getElementById('hud-combo'),
  hudLives: document.getElementById('hud-lives'),
  btnHudSe: document.getElementById('btn-hud-se'),
  btnHudPause: document.getElementById('btn-hud-pause'),

  playArea: document.getElementById('play-area'),
  canvas: document.getElementById('game-canvas'),

  pauseStageInfo: document.getElementById('pause-stage-info'),
  btnResume: document.getElementById('btn-resume'),
  btnPauseRetry: document.getElementById('btn-pause-retry'),
  btnPauseSe: document.getElementById('btn-pause-se'),
  btnPauseSelect: document.getElementById('btn-pause-select'),
  btnPauseTitle: document.getElementById('btn-pause-title'),

  clearTitle: document.getElementById('clear-title'),
  clearSub: document.getElementById('clear-sub'),
  clearScore: document.getElementById('clear-score'),
  clearHighScore: document.getElementById('clear-highscore'),
  btnNextStage: document.getElementById('btn-next-stage'),
  btnClearSelect: document.getElementById('btn-clear-select'),

  gameoverSub: document.getElementById('gameover-sub'),
  gameoverScore: document.getElementById('gameover-score'),
  gameoverHighScore: document.getElementById('gameover-highscore'),
  btnGameoverRetry: document.getElementById('btn-gameover-retry'),
  btnGameoverSelect: document.getElementById('btn-gameover-select'),
};

let progress = loadProgress();
const audio = new SoundEngine(progress.seEnabled);
const renderer = new GameRenderer(dom.canvas);

function persist() {
  progress = saveProgress(progress);
}

function showScreen(name) {
  Object.entries(dom.screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });
  hideAllOverlays();
  if (name === 'title') {
    refreshTitleView();
  } else if (name === 'select') {
    refreshStageSelect();
  } else if (name === 'game') {
    renderer.resize();
    requestAnimationFrame(() => renderer.resize());
  }
}

function hideAllOverlays() {
  Object.values(dom.overlays).forEach((el) => el.classList.add('hidden'));
}

function showOverlay(name) {
  hideAllOverlays();
  if (dom.overlays[name]) {
    dom.overlays[name].classList.remove('hidden');
  }
}

function syncSeButtons() {
  const on = progress.seEnabled;
  audio.setEnabled(on);
  dom.btnTitleSeLabel.textContent = `SOUND SE: ${on ? 'ON' : 'OFF'}`;
  dom.btnPauseSe.textContent = `SOUND SE: ${on ? 'ON' : 'OFF'}`;
  dom.btnHudSe.innerHTML = on ? SVG_SOUND_ON : SVG_SOUND_OFF;
  dom.btnHudSe.classList.toggle('muted', !on);
}

function toggleSe() {
  audio.unlock();
  progress.seEnabled = !progress.seEnabled;
  persist();
  syncSeButtons();
  if (progress.seEnabled) {
    audio.playUiClick();
  }
}

function refreshTitleView() {
  dom.titleHighScore.textContent = progress.highScore.toLocaleString();
  dom.titleUnlocked.textContent = `${progress.unlockedStage} / ${MAX_STAGES}`;
  dom.btnPlayLabel.textContent = progress.unlockedStage > 1
    ? `PLAY STAGE ${progress.unlockedStage}`
    : 'PLAY STAGE 1';
  syncSeButtons();
}

function refreshStageSelect() {
  dom.selectHighScore.textContent = progress.highScore.toLocaleString();
  dom.selectProgressLabel.textContent = `UNLOCKED ${progress.unlockedStage} / ${MAX_STAGES}`;

  const frag = document.createDocumentFragment();
  for (let i = 1; i <= MAX_STAGES; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';

    const unlocked = i <= progress.unlockedStage;
    const cleared = Boolean(progress.clearedStages[i]);
    const tierClass = i <= 10 ? 'tier-early' : i <= 35 ? 'tier-mid' : 'tier-late';

    btn.className = `stage-cell ${tierClass}`;
    if (!unlocked) btn.classList.add('locked');
    if (cleared) btn.classList.add('cleared');
    if (i === progress.unlockedStage) btn.classList.add('current');
    btn.disabled = !unlocked;

    const num = document.createElement('span');
    num.className = 'stage-num tabular';
    num.textContent = String(i);

    const status = document.createElement('span');
    status.className = 'stage-status';
    if (!unlocked) {
      status.textContent = 'LOCK';
    } else if (cleared) {
      status.textContent = 'CLEAR';
    } else {
      status.textContent = 'OPEN';
    }

    btn.append(num, status);
    if (unlocked) {
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.playUiClick();
        startStageSession(i, 0);
      });
    }
    frag.appendChild(btn);
  }
  dom.stageGrid.replaceChildren(frag);
}

const engine = new GameEngine({
  audio,
  onHudUpdate(hud) {
    dom.hudStage.textContent = `STAGE ${hud.stageNumber}/${MAX_STAGES}`;
    dom.hudPattern.textContent = hud.patternName;
    dom.hudScore.textContent = hud.score.toLocaleString();

    if (hud.score > progress.highScore) {
      progress.highScore = hud.score;
      persist();
    }

    if (hud.combo >= 2) {
      dom.hudCombo.textContent = `x${Math.min(8, hud.combo)}`;
      dom.hudCombo.classList.remove('hidden');
    } else {
      dom.hudCombo.classList.add('hidden');
    }

    const pips = dom.hudLives.children;
    for (let i = 0; i < pips.length; i++) {
      pips[i].classList.toggle('active', i < hud.lives);
    }
  },
  onStageClear({ stageNumber, score }) {
    if (score > progress.highScore) {
      progress.highScore = score;
    }
    const prevBest = progress.clearedStages[stageNumber]?.bestScore || 0;
    progress.clearedStages[stageNumber] = {
      bestScore: Math.max(prevBest, score),
    };
    if (stageNumber < MAX_STAGES && progress.unlockedStage < stageNumber + 1) {
      progress.unlockedStage = stageNumber + 1;
    }
    persist();

    const isAllClear = stageNumber >= MAX_STAGES;
    dom.clearTitle.textContent = isAllClear ? 'ALL 50 STAGES CLEAR!' : `STAGE ${stageNumber} CLEAR!`;
    dom.clearSub.textContent = isAllClear
      ? 'CYBER MATRIX CONQUERED'
      : 'LIVES RESTORED TO 3 FOR NEXT STAGE';
    dom.clearScore.textContent = score.toLocaleString();
    dom.clearHighScore.textContent = progress.highScore.toLocaleString();
    dom.btnNextStage.classList.toggle('hidden', isAllClear);
    showOverlay('clear');
  },
  onGameOver({ stageNumber, score }) {
    if (score > progress.highScore) {
      progress.highScore = score;
      persist();
    }
    dom.gameoverSub.textContent = `STAGE ${stageNumber} / ${MAX_STAGES}`;
    dom.gameoverScore.textContent = score.toLocaleString();
    dom.gameoverHighScore.textContent = progress.highScore.toLocaleString();
    showOverlay('gameover');
  },
});

function startStageSession(stageNum, carryScore = 0) {
  showScreen('game');
  engine.startStage(stageNum, carryScore);
}

// ==================== MOBILE GESTURE & AUDIO UNLOCK ====================
function handleGlobalUnlock() {
  audio.unlock();
}
window.addEventListener('pointerdown', handleGlobalUnlock, { passive: true });
window.addEventListener('touchstart', handleGlobalUnlock, { passive: true });
window.addEventListener('keydown', handleGlobalUnlock, { passive: true });

// Disable pull-to-refresh, double-tap zoom, pinch zoom, and context menu
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());

function closestElement(target, selector) {
  const el = target instanceof Element ? target : target?.parentElement;
  return el?.closest?.(selector) ?? null;
}

document.addEventListener('touchmove', (e) => {
  const scrollWrap = closestElement(e.target, '.stage-scroll-area');
  if (!scrollWrap) {
    e.preventDefault();
  }
}, { passive: false });

// ==================== PADDLE TOUCH / MOUSE / KEYBOARD CONTROLS ====================
function clientToLogicalCoords(clientX, clientY) {
  const rect = dom.canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: GAME_WIDTH * 0.5, y: 700 };
  }
  // Slight 4% inner edge normalization so thumbs reach the screen edges comfortably
  const rawNormX = (clientX - rect.left) / rect.width;
  const edgePad = 0.04;
  const mappedNormX = Math.max(0, Math.min(1, (rawNormX - edgePad) / (1 - edgePad * 2)));
  const rawNormY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
  return {
    x: mappedNormX * GAME_WIDTH,
    y: rawNormY * GAME_HEIGHT,
  };
}

const pointerState = {
  activeId: null,
  pointerType: 'touch',
  downClientX: 0,
  downClientY: 0,
  moved: false,
};

dom.playArea.addEventListener('pointerdown', (e) => {
  if (closestElement(e.target, '.overlay, button')) return;
  audio.unlock();

  if (engine.status !== 'playing' && engine.status !== 'ready') return;
  e.preventDefault();

  pointerState.activeId = e.pointerId;
  pointerState.pointerType = e.pointerType || 'touch';
  pointerState.downClientX = e.clientX;
  pointerState.downClientY = e.clientY;
  pointerState.moved = false;

  try {
    dom.playArea.setPointerCapture(e.pointerId);
  } catch {
    // Ignore if synthetic event
  }

  const pos = clientToLogicalCoords(e.clientX, e.clientY);
  engine.setTouchIndicator(true, pos.x, pos.y);

  if (engine.status === 'playing') {
    engine.setPaddleTargetX(pos.x);
  } else if (engine.status === 'ready' && pointerState.pointerType === 'mouse') {
    engine.launchBall();
  }
});

dom.playArea.addEventListener('pointermove', (e) => {
  if (engine.status !== 'playing' && engine.status !== 'ready') return;

  // Mouse hover support for PC debugging even without holding button
  if (e.pointerType === 'mouse' && pointerState.activeId === null) {
    const pos = clientToLogicalCoords(e.clientX, e.clientY);
    engine.setPaddleTargetX(pos.x);
    return;
  }

  if (pointerState.activeId !== e.pointerId) return;
  e.preventDefault();

  const dist = Math.hypot(e.clientX - pointerState.downClientX, e.clientY - pointerState.downClientY);
  if (dist > 8) {
    pointerState.moved = true;
  }

  const pos = clientToLogicalCoords(e.clientX, e.clientY);
  engine.setTouchIndicator(true, pos.x, pos.y);

  if (engine.status === 'playing' || pointerState.moved) {
    engine.setPaddleTargetX(pos.x);
  }
});

function handlePointerEnd(e) {
  if (pointerState.activeId !== e.pointerId) return;
  const wasTap = !pointerState.moved && pointerState.pointerType !== 'mouse';
  pointerState.activeId = null;
  engine.setTouchIndicator(false);

  if (wasTap && engine.status === 'ready') {
    engine.launchBall();
  }
}

dom.playArea.addEventListener('pointerup', handlePointerEnd);
dom.playArea.addEventListener('pointercancel', handlePointerEnd);

// Keyboard support for PC debugging
const keysHeld = { left: false, right: false };
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysHeld.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysHeld.right = true;
  if (e.key === ' ' || e.key === 'Enter') {
    if (dom.screens.game.classList.contains('active') && engine.status === 'ready') {
      e.preventDefault();
      engine.launchBall();
    }
  }
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    if (dom.screens.game.classList.contains('active')) {
      if (engine.status === 'playing' || engine.status === 'ready') {
        openPause();
      } else if (engine.status === 'paused') {
        closePause();
      }
    }
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysHeld.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysHeld.right = false;
});

// ==================== UI NAVIGATION HANDLERS ====================
function openPause() {
  if (engine.pause()) {
    dom.pauseStageInfo.textContent = `STAGE ${engine.stageNumber} / ${MAX_STAGES}`;
    syncSeButtons();
    showOverlay('pause');
  }
}

function closePause() {
  if (engine.resume()) {
    hideAllOverlays();
  }
}

dom.btnPlay.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  startStageSession(progress.unlockedStage, 0);
});

dom.btnToSelect.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  showScreen('select');
});

dom.btnTitleSe.addEventListener('click', toggleSe);
dom.btnHudSe.addEventListener('click', toggleSe);
dom.btnPauseSe.addEventListener('click', toggleSe);

dom.btnSelectBack.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  showScreen('title');
});

dom.btnHudPause.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  if (engine.status === 'paused') {
    closePause();
  } else {
    openPause();
  }
});

dom.btnResume.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  closePause();
});

dom.btnPauseRetry.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  hideAllOverlays();
  engine.retryStage();
});

dom.btnPauseSelect.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  engine.status = 'idle';
  showScreen('select');
});

dom.btnPauseTitle.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  engine.status = 'idle';
  showScreen('title');
});

dom.btnNextStage.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  const nextStage = Math.min(MAX_STAGES, engine.stageNumber + 1);
  // Lives automatically reset to 3 inside startStage while carrying score forward
  startStageSession(nextStage, engine.score);
});

dom.btnClearSelect.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  engine.status = 'idle';
  showScreen('select');
});

dom.btnGameoverRetry.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  hideAllOverlays();
  engine.retryStage();
});

dom.btnGameoverSelect.addEventListener('click', () => {
  audio.unlock();
  audio.playUiClick();
  engine.status = 'idle';
  showScreen('select');
});

// Auto-pause if app goes background on phone
document.addEventListener('visibilitychange', () => {
  if (document.hidden && dom.screens.game.classList.contains('active')) {
    if (engine.status === 'playing' || engine.status === 'ready') {
      openPause();
    }
  }
});

window.addEventListener('resize', () => {
  renderer.resize();
});

// ==================== GAME LOOP ====================
let lastTime = performance.now();
function loop(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  if (keysHeld.left) engine.movePaddleBy(-440 * Math.min(0.033, dt));
  if (keysHeld.right) engine.movePaddleBy(440 * Math.min(0.033, dt));

  engine.update(dt);
  if (dom.screens.game.classList.contains('active')) {
    renderer.render(engine);
  }

  requestAnimationFrame(loop);
}

// ==================== INIT & SERVICE WORKER ====================
refreshTitleView();
showScreen('title');
requestAnimationFrame(loop);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore SW registration failure on unsupported local origins
    });
  });
}
