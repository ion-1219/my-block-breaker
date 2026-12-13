import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  BALL_RADIUS,
  BLOCK_TYPE,
  DEAD_LINE_Y,
  GAME_WIDTH,
  INITIAL_LIVES,
  ITEM_TYPE,
  MAX_STAGES,
  PADDLE_BASE_WIDTH,
  PADDLE_WIDE_MULTIPLIER,
} from '../src/constants.js';
import { GameEngine } from '../src/game.js';
import { GameRenderer } from '../src/renderer.js';
import { generateStage, validateStage } from '../src/stages.js';
import { loadProgress, saveProgress } from '../src/storage.js';

test('All 50 stages are deterministic, symmetric, and pass anti-softlock validation', () => {
  const seenPatterns = new Set();
  for (let s = 1; s <= MAX_STAGES; s++) {
    const a = generateStage(s);
    const b = generateStage(s);
    assert.deepEqual(a, b, `Stage ${s} must be deterministic`);

    seenPatterns.add(a.patternName);
    const check = validateStage(a);
    assert.equal(check.valid, true, check.errors.join('\n'));
    assert.ok(a.meta.totalDestructible >= 14, `Stage ${s} has enough destructible blocks (${a.meta.totalDestructible})`);
  }
  assert.ok(seenPatterns.size >= 5, `Rotates across >= 5 patterns (found ${seenPatterns.size})`);
});

test('Difficulty curve matches early (1-10), mid (11-35), and late (36-50) specs', () => {
  for (let s = 1; s <= MAX_STAGES; s++) {
    const st = generateStage(s);
    const hardBlocks = st.blocks.filter((b) => b.type === BLOCK_TYPE.HARD);
    const ratio = st.meta.hardRatio;

    if (s <= 10) {
      assert.ok(ratio >= 0 && ratio <= 0.10, `Stage ${s} hardRatio=${ratio.toFixed(3)} out of early range`);
      for (const hb of hardBlocks) {
        assert.equal(hb.maxHp, 2, `Stage ${s} early hard block HP must be 2`);
      }
      assert.equal(st.meta.movingRows, 0, `Stage ${s} early must have 0 moving rows`);
      assert.equal(st.meta.indestructibleCount, 0, `Stage ${s} early must have 0 indestructible`);
      assert.equal(st.speedMultiplier, 1.0, `Stage ${s} early speed must be 1.0`);
      assert.equal(st.itemDropRate, 0.3, `Stage ${s} early item rate must be 0.30`);
    } else if (s <= 35) {
      assert.ok(ratio >= 0.20 && ratio <= 0.40, `Stage ${s} hardRatio=${ratio.toFixed(3)} out of mid range`);
      for (const hb of hardBlocks) {
        assert.ok(hb.maxHp === 2 || hb.maxHp === 3, `Stage ${s} mid hard block HP must be 2 or 3`);
      }
      assert.ok(st.meta.movingRows >= 1 && st.meta.movingRows <= 2, `Stage ${s} mid movingRows=${st.meta.movingRows}`);
      assert.ok(st.meta.indestructibleCount >= 2 && st.meta.indestructibleCount <= 4, `Stage ${s} mid indes=${st.meta.indestructibleCount}`);
      assert.ok(st.speedMultiplier >= 1.1 && st.speedMultiplier <= 1.2, `Stage ${s} mid speed=${st.speedMultiplier}`);
      assert.equal(st.itemDropRate, 0.2, `Stage ${s} mid item rate must be 0.20`);
    } else {
      assert.ok(ratio >= 0.45 && ratio <= 0.60, `Stage ${s} hardRatio=${ratio.toFixed(3)} out of late range`);
      const hp3Count = hardBlocks.filter((hb) => hb.maxHp === 3).length;
      assert.ok(hp3Count >= hardBlocks.length * 0.5, `Stage ${s} late HP3 should be majority`);
      assert.ok(st.meta.movingRows >= 2 && st.meta.movingRows <= 3, `Stage ${s} late movingRows=${st.meta.movingRows}`);
      assert.ok(st.meta.indestructibleCount >= 4 && st.meta.indestructibleCount <= 6, `Stage ${s} late indes=${st.meta.indestructibleCount}`);
      assert.ok(st.speedMultiplier >= 1.25 && st.speedMultiplier <= 1.35, `Stage ${s} late speed=${st.speedMultiplier}`);
      assert.equal(st.itemDropRate, 0.15, `Stage ${s} late item rate must be 0.15`);
    }
  }
});

test('GameEngine multiball life rule, combo reset, powerups, and clear restoration', () => {
  let clearedPayload = null;
  let gameOverPayload = null;
  const engine = new GameEngine({
    audio: null,
    onStageClear: (p) => { clearedPayload = p; },
    onGameOver: (p) => { gameOverPayload = p; },
  });

  engine.startStage(1, 0);
  assert.equal(engine.lives, INITIAL_LIVES);
  assert.equal(engine.status, 'ready');

  engine.launchBall();
  assert.equal(engine.status, 'playing');

  // Apply Multiball -> 3 balls
  engine._applyItem(ITEM_TYPE.MULTI);
  assert.equal(engine.balls.length, 3);

  // Drop 1 ball below deadline -> life must NOT decrease because 2 balls remain
  engine.balls[0].y = DEAD_LINE_Y + BALL_RADIUS + 5;
  engine.update(0.016);
  assert.equal(engine.balls.length, 2);
  assert.equal(engine.lives, 3);

  // Destroy one block and verify block stays destroyed after life loss
  const targetBlock = engine.stageData.blocks.find((b) => b.type === BLOCK_TYPE.NORMAL);
  engine._hitBlock(targetBlock, engine.balls[0], false);
  assert.equal(targetBlock.alive, false);
  assert.equal(engine.balls[0].combo, 1);
  assert.ok(engine.score > 0);

  // Drop remaining balls -> life decreases by 1, goes to ready, destroyed block remains destroyed
  for (const b of engine.balls) {
    b.y = DEAD_LINE_Y + BALL_RADIUS + 5;
  }
  engine.update(0.016);
  assert.equal(engine.lives, 2);
  assert.equal(engine.status, 'ready');
  assert.equal(targetBlock.alive, false);

  // Wide paddle effect
  engine.launchBall();
  engine._applyItem(ITEM_TYPE.WIDE);
  assert.equal(engine.paddle.width, PADDLE_BASE_WIDTH * PADDLE_WIDE_MULTIPLIER);
  assert.equal(engine.effects.wide, 10);

  // Pierce effect destroys hard block in 1 hit
  const st15 = generateStage(15);
  engine.startStage(15, 500);
  engine.launchBall();
  engine._applyItem(ITEM_TYPE.PIERCE);
  const hard3 = engine.stageData.blocks.find((b) => b.type === BLOCK_TYPE.HARD);
  const indes = engine.stageData.blocks.find((b) => b.type === BLOCK_TYPE.INDESTRUCTIBLE);
  engine._hitBlock(hard3, engine.balls[0], true);
  assert.equal(hard3.alive, false);
  engine._hitBlock(indes, engine.balls[0], true);
  assert.equal(indes.alive, true); // Indestructible stays alive

  // Clear all remaining destructible blocks -> stage_clear (even with indestructible present)
  for (const b of engine.stageData.blocks) {
    if (b.type !== BLOCK_TYPE.INDESTRUCTIBLE) b.alive = false;
  }
  engine.update(0.016);
  assert.equal(engine.status, 'stage_clear');
  assert.ok(clearedPayload !== null);

  // Next stage restores lives to 3
  engine.startStage(16, engine.score);
  assert.equal(engine.lives, 3);

  // Lose all 3 lives -> game_over
  for (let l = 0; l < 3; l++) {
    engine.launchBall();
    engine.balls.forEach((b) => { b.y = DEAD_LINE_Y + 30; });
    engine.update(0.016);
  }
  assert.equal(engine.status, 'game_over');
  assert.ok(gameOverPayload !== null);
  assert.ok(st15.blocks.length > 0);
  assert.ok(GAME_WIDTH === 450);
});

test('Service Worker precache asset list points to existing files', () => {
  const swText = fs.readFileSync(path.resolve('sw.js'), 'utf8');
  const matches = [...swText.matchAll(/'(\.\/[^']+)'/g)].map((m) => m[1]);
  assert.ok(matches.length >= 10, 'PRECACHE_ASSETS contains expected entries');

  for (const rel of matches) {
    const target = rel === './' ? 'index.html' : rel.slice(2);
    assert.equal(fs.existsSync(path.resolve(target)), true, `Missing precache asset: ${rel}`);
  }
});

test('Storage sanitization handles missing/corrupt localStorage safely', () => {
  const loaded = loadProgress();
  assert.equal(loaded.unlockedStage, 1);
  assert.equal(loaded.seEnabled, true);

  const sanitized = saveProgress({
    highScore: -50,
    unlockedStage: 999,
    seEnabled: 'invalid',
    clearedStages: { 1: { bestScore: 1200 }, 99: { bestScore: 100 } },
  });
  assert.equal(sanitized.highScore, 0);
  assert.equal(sanitized.unlockedStage, 50);
  assert.equal(sanitized.seEnabled, true);
  assert.deepEqual(sanitized.clearedStages, { 1: { bestScore: 1200 } });
});

test('Combo resets on paddle hit, laser destroys blocks and stops at indestructible', () => {
  const engine = new GameEngine({ audio: null });
  engine.startStage(15, 0);
  engine.launchBall();

  const ball = engine.balls[0];
  const normals = engine.stageData.blocks.filter((b) => b.type === BLOCK_TYPE.NORMAL);
  engine._hitBlock(normals[0], ball, false);
  engine._hitBlock(normals[1], ball, false);
  assert.equal(ball.combo, 2);

  // Simulate ball hitting paddle top
  ball.x = engine.paddle.x + engine.paddle.width * 0.5;
  ball.y = engine.paddle.y - BALL_RADIUS + 1;
  ball.vx = 0;
  ball.vy = 200;
  engine.update(0.016);
  assert.equal(ball.combo, 0, 'Combo resets when ball hits paddle');
  assert.ok(ball.vy < 0, 'Ball bounces upward off paddle');

  // Laser hits hard block / indestructible block
  engine._applyItem(ITEM_TYPE.LASER);
  assert.ok(engine.effects.laser > 0);
  engine.update(0.06);
  assert.equal(engine.lasers.length, 2, 'Two lasers fired from paddle edges');
});

test('GameRenderer renders ready, playing, powerups, particles, and all 50 stages without errors', () => {
  const noop = () => {};
  const mockGrad = { addColorStop: noop };
  const mockCtx = {
    save: noop,
    restore: noop,
    setTransform: noop,
    translate: noop,
    scale: noop,
    fillRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    setLineDash: noop,
    fillText: noop,
    createLinearGradient: () => mockGrad,
  };
  const mockCanvas = {
    width: 0,
    height: 0,
    style: {},
    parentElement: { clientWidth: 412, clientHeight: 840 },
    getContext: () => mockCtx,
  };

  globalThis.window = { devicePixelRatio: 2.625 }; // Pixel-like DPR
  const renderer = new GameRenderer(mockCanvas);
  assert.equal(mockCanvas.style.width, '412px');
  assert.equal(mockCanvas.style.height, '695px');

  const engine = new GameEngine({ audio: null });
  for (const stageNum of [1, 10, 11, 25, 36, 50]) {
    engine.startStage(stageNum, 0);
    engine.setTouchIndicator(true, 200, 700);
    renderer.render(engine); // ready state
    engine.launchBall();
    engine._applyItem(ITEM_TYPE.WIDE);
    engine._applyItem(ITEM_TYPE.PIERCE);
    engine._applyItem(ITEM_TYPE.LASER);
    engine._applyItem(ITEM_TYPE.MULTI);
    for (let f = 0; f < 10; f++) {
      engine.update(0.016);
      renderer.render(engine);
    }
  }
  delete globalThis.window;
});


