import {
  BALL_RADIUS,
  BASE_BALL_SPEED,
  BLOCK_TYPE,
  DEAD_LINE_Y,
  GAME_WIDTH,
  HARD_COLORS,
  INITIAL_LIVES,
  ITEM_CONFIG,
  ITEM_DROP_SIZE,
  ITEM_FALL_SPEED,
  ITEM_TYPE,
  LASER_HEIGHT,
  LASER_INTERVAL,
  LASER_SPEED,
  LASER_WIDTH,
  MAX_BALLS,
  NORMAL_COLORS,
  PADDLE_BASE_WIDTH,
  PADDLE_HEIGHT,
  PADDLE_WIDE_MULTIPLIER,
  PADDLE_Y,
} from './constants.js';
import { generateStage } from './stages.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

const ITEM_CODES = [ITEM_TYPE.MULTI, ITEM_TYPE.WIDE, ITEM_TYPE.PIERCE, ITEM_TYPE.LASER];

export class GameEngine {
  constructor({ audio, onHudUpdate, onStageClear, onGameOver }) {
    this.audio = audio;
    this.onHudUpdate = onHudUpdate;
    this.onStageClear = onStageClear;
    this.onGameOver = onGameOver;

    this.status = 'idle'; // idle | ready | playing | paused | stage_clear | game_over
    this.stageNumber = 1;
    this.stageData = null;

    this.score = 0;
    this.stageStartScore = 0;
    this.lives = INITIAL_LIVES;
    this.displayCombo = 0;
    this.comboTimer = 0;

    this.paddle = {
      x: (GAME_WIDTH - PADDLE_BASE_WIDTH) * 0.5,
      y: PADDLE_Y,
      width: PADDLE_BASE_WIDTH,
      height: PADDLE_HEIGHT,
      hitFlash: 0,
    };

    this.balls = [];
    this.items = [];
    this.lasers = [];
    this.particles = [];
    this.floatingTexts = [];

    this.effects = {
      wide: 0,
      pierce: 0,
      laser: 0,
    };
    this.laserCooldown = 0;

    this.shakeTime = 0;
    this.shakeStrength = 0;
    this.elapsedTime = 0;

    this.touchIndicator = {
      active: false,
      x: GAME_WIDTH * 0.5,
      y: 700,
    };

    this._hudDirty = true;
  }

  startStage(stageNumber, initialScore = 0) {
    this.stageNumber = stageNumber;
    this.stageData = generateStage(stageNumber);
    this.score = initialScore;
    this.stageStartScore = initialScore;
    this.lives = INITIAL_LIVES;
    this.displayCombo = 0;
    this.comboTimer = 0;

    this._resetRoundState();
    this.status = 'ready';
    this._hudDirty = true;
    this.emitHud();
  }

  retryStage() {
    this.startStage(this.stageNumber, this.stageStartScore);
  }

  _resetRoundState() {
    this.effects.wide = 0;
    this.effects.pierce = 0;
    this.effects.laser = 0;
    this.laserCooldown = 0;

    this.paddle.width = PADDLE_BASE_WIDTH;
    this.paddle.x = (GAME_WIDTH - this.paddle.width) * 0.5;
    this.paddle.hitFlash = 0;

    this.items = [];
    this.lasers = [];
    this.balls = [this._createReadyBall()];
  }

  _createReadyBall() {
    return {
      x: this.paddle.x + this.paddle.width * 0.5,
      y: this.paddle.y - BALL_RADIUS - 1,
      vx: 0,
      vy: 0,
      radius: BALL_RADIUS,
      combo: 0,
      trail: [],
      pierceCooldowns: new Map(),
    };
  }

  launchBall() {
    if (this.status !== 'ready') return false;
    const speed = BASE_BALL_SPEED * this.stageData.speedMultiplier;
    // Slight deterministic/angled launch based on paddle position so it doesn't bounce strictly vertically
    const centerRatio = clamp(
      ((this.paddle.x + this.paddle.width * 0.5) - GAME_WIDTH * 0.5) / (GAME_WIDTH * 0.5),
      -1,
      1
    );
    const angle = clamp(centerRatio * 0.35 + (centerRatio >= 0 ? 0.16 : -0.16), -0.42, 0.42);
    for (const ball of this.balls) {
      ball.vx = speed * Math.sin(angle);
      ball.vy = -speed * Math.cos(angle);
    }
    this.status = 'playing';
    this.audio?.playPaddleHit();
    this._hudDirty = true;
    this.emitHud();
    return true;
  }

  pause() {
    if (this.status === 'playing' || this.status === 'ready') {
      this._prePauseStatus = this.status;
      this.status = 'paused';
      return true;
    }
    return false;
  }

  resume() {
    if (this.status === 'paused') {
      this.status = this._prePauseStatus || 'playing';
      return true;
    }
    return false;
  }

  setPaddleTargetX(logicalX) {
    if (this.status !== 'playing' && this.status !== 'ready') return;
    const half = this.paddle.width * 0.5;
    this.paddle.x = clamp(logicalX - half, 4, GAME_WIDTH - this.paddle.width - 4);
    if (this.status === 'ready' && this.balls.length > 0) {
      this.balls[0].x = this.paddle.x + half;
      this.balls[0].y = this.paddle.y - BALL_RADIUS - 1;
    }
  }

  movePaddleBy(deltaX) {
    this.setPaddleTargetX(this.paddle.x + this.paddle.width * 0.5 + deltaX);
  }

  setTouchIndicator(active, x = GAME_WIDTH * 0.5, y = 700) {
    this.touchIndicator.active = active;
    this.touchIndicator.x = clamp(x, 0, GAME_WIDTH);
    this.touchIndicator.y = clamp(y, 0, 760);
  }

  emitHud() {
    if (!this.onHudUpdate) return;
    this.onHudUpdate({
      stageNumber: this.stageNumber,
      patternName: this.stageData?.patternName ?? '',
      score: this.score,
      lives: this.lives,
      combo: this.displayCombo,
      status: this.status,
      effects: { ...this.effects },
    });
    this._hudDirty = false;
  }

  update(rawDt) {
    const dt = Math.min(0.033, Math.max(0, rawDt));
    this.elapsedTime += dt;

    // Update ambient visual timers even on ready/clear states
    this._updateParticles(dt);
    this._updateFloatingTexts(dt);
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }
    if (this.paddle.hitFlash > 0) {
      this.paddle.hitFlash = Math.max(0, this.paddle.hitFlash - dt * 5);
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.displayCombo = 0;
        this._hudDirty = true;
      }
    }

    if (this.status === 'ready') {
      this._updateMovingBlocks(dt);
      if (this._hudDirty) this.emitHud();
      return;
    }

    if (this.status !== 'playing') {
      return;
    }

    // Update active effects timers
    this._updateEffects(dt);

    // Update moving blocks
    this._updateMovingBlocks(dt);

    // Update lasers
    this._updateLasers(dt);

    // Update falling items
    this._updateItems(dt);

    // Sub-stepped ball physics to avoid tunneling
    this._updateBalls(dt);

    // Check stage clear
    if (this._countRemainingDestructible() === 0) {
      this.status = 'stage_clear';
      this.audio?.playStageClear();
      this.emitHud();
      this.onStageClear?.({
        stageNumber: this.stageNumber,
        score: this.score,
        lives: this.lives,
      });
      return;
    }

    // Check all balls lost
    if (this.balls.length === 0) {
      this.lives -= 1;
      this.displayCombo = 0;
      this.comboTimer = 0;
      this.audio?.playLifeLost();
      this._triggerShake(4.5, 0.22);

      if (this.lives <= 0) {
        this.lives = 0;
        this.status = 'game_over';
        this.audio?.playGameOver();
        this.emitHud();
        this.onGameOver?.({
          stageNumber: this.stageNumber,
          score: this.score,
        });
      } else {
        this._resetRoundState();
        this.status = 'ready';
        this.emitHud();
      }
      return;
    }

    if (this._hudDirty) {
      this.emitHud();
    }
  }

  _updateEffects(dt) {
    if (this.effects.wide > 0) {
      this.effects.wide = Math.max(0, this.effects.wide - dt);
      const targetWidth = this.effects.wide > 0
        ? PADDLE_BASE_WIDTH * PADDLE_WIDE_MULTIPLIER
        : PADDLE_BASE_WIDTH;
      if (Math.abs(this.paddle.width - targetWidth) > 0.1) {
        const center = this.paddle.x + this.paddle.width * 0.5;
        this.paddle.width = targetWidth;
        this.paddle.x = clamp(center - targetWidth * 0.5, 4, GAME_WIDTH - targetWidth - 4);
      }
    }

    if (this.effects.pierce > 0) {
      this.effects.pierce = Math.max(0, this.effects.pierce - dt);
    }

    if (this.effects.laser > 0) {
      this.effects.laser = Math.max(0, this.effects.laser - dt);
      this.laserCooldown -= dt;
      if (this.laserCooldown <= 0 && this.effects.laser > 0) {
        this.laserCooldown = LASER_INTERVAL;
        this._fireLasers();
      }
    }
  }

  _fireLasers() {
    const leftX = this.paddle.x + 8;
    const rightX = this.paddle.x + this.paddle.width - 8 - LASER_WIDTH;
    const y = this.paddle.y - LASER_HEIGHT;
    this.lasers.push(
      { x: leftX, y, width: LASER_WIDTH, height: LASER_HEIGHT },
      { x: rightX, y, width: LASER_WIDTH, height: LASER_HEIGHT }
    );
    this.audio?.playLaser();
  }

  _updateMovingBlocks(dt) {
    if (!this.stageData) return;
    for (const b of this.stageData.blocks) {
      if (!b.alive || b.type !== BLOCK_TYPE.MOVING) continue;
      b.x += b.vx * dt;
      if (b.x <= b.minX) {
        b.x = b.minX;
        b.vx = Math.abs(b.vx);
      } else if (b.x + b.width >= b.maxX) {
        b.x = b.maxX - b.width;
        b.vx = -Math.abs(b.vx);
      }
    }
  }

  _updateLasers(dt) {
    const nextLasers = [];
    for (const l of this.lasers) {
      l.y -= LASER_SPEED * dt;
      if (l.y + l.height < 0) continue;

      let hit = false;
      for (const b of this.stageData.blocks) {
        if (!b.alive) continue;
        if (
          l.x < b.x + b.width &&
          l.x + l.width > b.x &&
          l.y < b.y + b.height &&
          l.y + l.height > b.y
        ) {
          hit = true;
          this._hitBlock(b, null, false);
          break;
        }
      }
      if (!hit) {
        nextLasers.push(l);
      }
    }
    this.lasers = nextLasers;
  }

  _updateItems(dt) {
    const nextItems = [];
    for (const item of this.items) {
      item.y += ITEM_FALL_SPEED * dt;
      item.pulse += dt * 6;

      // Check collision with paddle
      const half = item.size * 0.5;
      if (
        item.x + half >= this.paddle.x &&
        item.x - half <= this.paddle.x + this.paddle.width &&
        item.y + half >= this.paddle.y &&
        item.y - half <= this.paddle.y + this.paddle.height
      ) {
        this._applyItem(item.type);
        continue;
      }

      if (item.y - half <= DEAD_LINE_Y + 12) {
        nextItems.push(item);
      }
    }
    this.items = nextItems;
  }

  _applyItem(type) {
    const cfg = ITEM_CONFIG[type];
    this.audio?.playItemPickup();
    this.score += 150;
    this._hudDirty = true;
    this._spawnParticles(this.paddle.x + this.paddle.width * 0.5, this.paddle.y, cfg.color, 14);
    this._addFloatingText(
      this.paddle.x + this.paddle.width * 0.5,
      this.paddle.y - 18,
      `${cfg.name}!`,
      cfg.color
    );

    if (type === ITEM_TYPE.MULTI) {
      const currentBalls = [...this.balls];
      const newBalls = [];
      for (const src of currentBalls) {
        if (this.balls.length + newBalls.length >= MAX_BALLS) break;
        const speed = Math.hypot(src.vx, src.vy) || BASE_BALL_SPEED * this.stageData.speedMultiplier;
        const baseAngle = Math.atan2(src.vy, src.vx);
        const offsets = [-0.36, 0.36];
        for (const off of offsets) {
          if (this.balls.length + newBalls.length >= MAX_BALLS) break;
          let vx = speed * Math.cos(baseAngle + off);
          let vy = speed * Math.sin(baseAngle + off);
          if (Math.abs(vy) < speed * 0.22) {
            vy = (vy >= 0 ? 1 : -1) * speed * 0.25;
            const norm = speed / Math.hypot(vx, vy);
            vx *= norm;
            vy *= norm;
          }
          newBalls.push({
            x: src.x,
            y: src.y,
            vx,
            vy,
            radius: src.radius,
            combo: src.combo,
            trail: [],
            pierceCooldowns: new Map(),
          });
        }
      }
      this.balls.push(...newBalls);
    } else if (type === ITEM_TYPE.WIDE) {
      this.effects.wide = cfg.duration;
      const center = this.paddle.x + this.paddle.width * 0.5;
      this.paddle.width = PADDLE_BASE_WIDTH * PADDLE_WIDE_MULTIPLIER;
      this.paddle.x = clamp(center - this.paddle.width * 0.5, 4, GAME_WIDTH - this.paddle.width - 4);
    } else if (type === ITEM_TYPE.PIERCE) {
      this.effects.pierce = cfg.duration;
    } else if (type === ITEM_TYPE.LASER) {
      const wasActive = this.effects.laser > 0;
      this.effects.laser = cfg.duration;
      if (!wasActive) {
        this.laserCooldown = 0;
      }
    }
  }

  _updateBalls(dt) {
    const speed = BASE_BALL_SPEED * this.stageData.speedMultiplier;
    const isPiercing = this.effects.pierce > 0;
    const survivingBalls = [];

    for (const ball of this.balls) {
      // Decay pierce cooldowns
      for (const [bid, rem] of ball.pierceCooldowns.entries()) {
        if (rem - dt <= 0) ball.pierceCooldowns.delete(bid);
        else ball.pierceCooldowns.set(bid, rem - dt);
      }

      // Record trail
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 12) ball.trail.shift();

      const distPerFrame = Math.hypot(ball.vx, ball.vy) * dt;
      const steps = Math.max(1, Math.ceil(distPerFrame / (ball.radius * 0.45)));
      const subDt = dt / steps;
      let lost = false;

      for (let s = 0; s < steps; s++) {
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        // Walls
        if (ball.x - ball.radius < 0) {
          ball.x = ball.radius;
          ball.vx = Math.abs(ball.vx);
          this.audio?.playWallHit();
        } else if (ball.x + ball.radius > GAME_WIDTH) {
          ball.x = GAME_WIDTH - ball.radius;
          ball.vx = -Math.abs(ball.vx);
          this.audio?.playWallHit();
        }

        if (ball.y - ball.radius < 0) {
          ball.y = ball.radius;
          ball.vy = Math.abs(ball.vy);
          this.audio?.playWallHit();
        }

        // Paddle collision
        if (ball.vy > 0 && this._circleIntersectsRect(ball.x, ball.y, ball.radius, this.paddle)) {
          const paddleCenter = this.paddle.x + this.paddle.width * 0.5;
          const hitOffset = clamp((ball.x - paddleCenter) / (this.paddle.width * 0.5), -1, 1);
          const bounceAngle = hitOffset * (Math.PI * 0.36); // Max ~65 deg

          ball.vx = speed * Math.sin(bounceAngle);
          ball.vy = -speed * Math.cos(bounceAngle);
          ball.y = this.paddle.y - ball.radius - 0.5;
          ball.combo = 0;
          ball.pierceCooldowns.clear();

          this.paddle.hitFlash = 1;
          this.audio?.playPaddleHit();
          this._spawnParticles(ball.x, this.paddle.y, '#00f3ff', 6);
        }

        // Block collisions
        for (const b of this.stageData.blocks) {
          if (!b.alive) continue;
          const hit = this._circleRectCollisionInfo(ball.x, ball.y, ball.radius, b);
          if (!hit) continue;

          if (isPiercing && b.type !== BLOCK_TYPE.INDESTRUCTIBLE) {
            if (!ball.pierceCooldowns.has(b.id)) {
              ball.pierceCooldowns.set(b.id, 0.2);
              this._hitBlock(b, ball, true);
            }
            continue;
          }

          // Standard bounce reflection
          ball.x += hit.nx * (hit.penetration + 0.25);
          ball.y += hit.ny * (hit.penetration + 0.25);

          const dot = ball.vx * hit.nx + ball.vy * hit.ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * hit.nx;
            ball.vy -= 2 * dot * hit.ny;
          }

          // Anti-horizontal-loop guard
          const mag = Math.hypot(ball.vx, ball.vy) || 1;
          ball.vx = (ball.vx / mag) * speed;
          ball.vy = (ball.vy / mag) * speed;
          if (Math.abs(ball.vy) < speed * 0.18) {
            const signY = ball.vy >= 0 ? 1 : -1;
            ball.vy = signY * speed * 0.22;
            const signX = ball.vx >= 0 ? 1 : -1;
            ball.vx = signX * Math.sqrt(Math.max(0, speed * speed - ball.vy * ball.vy));
          }

          this._hitBlock(b, ball, false);
          break; // One reflection per sub-step for clean corner physics
        }

        if (ball.y - ball.radius > DEAD_LINE_Y) {
          lost = true;
          break;
        }
      }

      if (!lost) {
        survivingBalls.push(ball);
      }
    }

    this.balls = survivingBalls;
  }

  _hitBlock(block, ball, forceDestroy = false) {
    if (!block.alive) return;

    if (block.type === BLOCK_TYPE.INDESTRUCTIBLE) {
      this.audio?.playMetalHit(true);
      this._spawnParticles(block.x + block.width * 0.5, block.y + block.height * 0.5, '#cbd5e1', 6);
      this._triggerShake(1.2, 0.06);
      return;
    }

    block.hp = forceDestroy ? 0 : block.hp - 1;

    if (block.hp > 0) {
      // Hard block damaged but still alive
      block.color = HARD_COLORS[block.hp] || HARD_COLORS[2];
      this.score += 30;
      this.audio?.playMetalHit(false);
      this._spawnParticles(block.x + block.width * 0.5, block.y + block.height * 0.5, block.color, 8);
      this._triggerShake(1.4, 0.07);
      this._hudDirty = true;
      return;
    }

    // Block destroyed!
    block.alive = false;

    let combo = 1;
    if (ball) {
      ball.combo += 1;
      combo = ball.combo;
    } else {
      // Laser break increments display combo gently or keeps chain alive
      combo = Math.max(1, this.displayCombo + 1);
    }
    this.displayCombo = combo;
    this.comboTimer = 2.2;

    const basePoints = block.type === BLOCK_TYPE.MOVING
      ? 200
      : block.maxHp > 1
        ? 150
        : 100;
    const multiplier = Math.min(8, combo);
    const gained = basePoints * multiplier;
    this.score += gained;
    this._hudDirty = true;

    this.audio?.playBlockBreak(combo);
    const cx = block.x + block.width * 0.5;
    const cy = block.y + block.height * 0.5;
    this._spawnParticles(cx, cy, block.color, 16);
    this._triggerShake(Math.min(3.0, 1.1 + combo * 0.2), 0.09);

    const comboLabel = multiplier > 1 ? `+${gained} x${multiplier}` : `+${gained}`;
    this._addFloatingText(cx, cy, comboLabel, block.color);

    // Drop item roll
    if (Math.random() < this.stageData.itemDropRate) {
      const code = ITEM_CODES[Math.floor(Math.random() * ITEM_CODES.length)];
      this.items.push({
        type: code,
        x: cx,
        y: cy,
        size: ITEM_DROP_SIZE,
        color: ITEM_CONFIG[code].color,
        pulse: 0,
      });
    }
  }

  _countRemainingDestructible() {
    if (!this.stageData) return 0;
    let count = 0;
    for (const b of this.stageData.blocks) {
      if (b.alive && b.type !== BLOCK_TYPE.INDESTRUCTIBLE) {
        count++;
      }
    }
    return count;
  }

  _circleIntersectsRect(cx, cy, r, rect) {
    const closestX = clamp(cx, rect.x, rect.x + rect.width);
    const closestY = clamp(cy, rect.y, rect.y + rect.height);
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= r * r;
  }

  _circleRectCollisionInfo(cx, cy, r, rect) {
    const closestX = clamp(cx, rect.x, rect.x + rect.width);
    const closestY = clamp(cy, rect.y, rect.y + rect.height);
    const dx = cx - closestX;
    const dy = cy - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq > r * r) return null;

    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      return {
        nx: dx / dist,
        ny: dy / dist,
        penetration: r - dist,
      };
    }

    // Fallback if circle center is inside the rectangle
    const leftPen = cx - rect.x;
    const rightPen = rect.x + rect.width - cx;
    const topPen = cy - rect.y;
    const bottomPen = rect.y + rect.height - cy;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
    if (minPen === leftPen) return { nx: -1, ny: 0, penetration: r + leftPen };
    if (minPen === rightPen) return { nx: 1, ny: 0, penetration: r + rightPen };
    if (minPen === topPen) return { nx: 0, ny: -1, penetration: r + topPen };
    return { nx: 0, ny: 1, penetration: r + bottomPen };
  }

  _spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 220) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 210;
      const life = 0.28 + Math.random() * 0.34;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.2 + Math.random() * 3.5,
        color,
        life,
        maxLife: life,
        isSquare: i % 2 === 0,
      });
    }
  }

  _updateParticles(dt) {
    const next = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy = p.vy * 0.96 + 120 * dt;
      next.push(p);
    }
    this.particles = next;
  }

  _addFloatingText(x, y, text, color) {
    if (this.floatingTexts.length >= 18) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x: clamp(x, 45, GAME_WIDTH - 45),
      y,
      text,
      color,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  _updateFloatingTexts(dt) {
    const next = [];
    for (const ft of this.floatingTexts) {
      ft.life -= dt;
      if (ft.life <= 0) continue;
      ft.y -= 34 * dt;
      next.push(ft);
    }
    this.floatingTexts = next;
  }

  _triggerShake(strength, duration) {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }
}
