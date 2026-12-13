import {
  BLOCK_TYPE,
  DEAD_LINE_Y,
  GAME_HEIGHT,
  GAME_WIDTH,
  ITEM_CONFIG,
  ITEM_TYPE,
  NEON_PALETTE,
  PADDLE_Y,
} from './constants.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(GAME_WIDTH * this.dpr);
    this.canvas.height = Math.round(GAME_HEIGHT * this.dpr);

    const parent = this.canvas.parentElement;
    if (parent) {
      const pw = parent.clientWidth;
      const ph = parent.clientHeight;
      if (pw > 0 && ph > 0) {
        const scale = Math.min(pw / GAME_WIDTH, ph / GAME_HEIGHT);
        this.canvas.style.width = `${Math.floor(GAME_WIDTH * scale)}px`;
        this.canvas.style.height = `${Math.floor(GAME_HEIGHT * scale)}px`;
      }
    }
  }

  render(engine) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Subtle screen shake
    if (engine.shakeTime > 0) {
      const mag = engine.shakeStrength * (engine.shakeTime / 0.15);
      const sx = (Math.random() - 0.5) * mag * 2;
      const sy = (Math.random() - 0.5) * mag * 2;
      ctx.translate(sx, sy);
    }

    this._drawBackground(ctx, engine.elapsedTime);
    this._drawTouchControlZone(ctx, engine);

    if (engine.stageData) {
      this._drawMovingTracks(ctx, engine.stageData.blocks);
      this._drawBlocks(ctx, engine.stageData.blocks, engine.elapsedTime);
    }

    this._drawActivePowerBars(ctx, engine);
    this._drawItems(ctx, engine.items);
    this._drawLasers(ctx, engine.lasers);
    this._drawPaddle(ctx, engine);
    this._drawBalls(ctx, engine);
    this._drawParticles(ctx, engine.particles);
    this._drawFloatingTexts(ctx, engine.floatingTexts);

    if (engine.status === 'ready') {
      this._drawReadyPrompt(ctx, engine.elapsedTime);
    }

    ctx.restore();
  }

  _drawBackground(ctx, time) {
    // Deep dark cyber base
    const grad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    grad.addColorStop(0, '#050510');
    grad.addColorStop(0.7, '#080b1c');
    grad.addColorStop(1, '#040612');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Faint cyber grid
    const gridSize = 30;
    const scrollY = (time * 12) % gridSize;
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= GAME_WIDTH; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, DEAD_LINE_Y);
    }
    for (let y = scrollY; y <= DEAD_LINE_Y; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(GAME_WIDTH, y);
    }
    ctx.stroke();

    // Neon side wall accents
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.lineTo(1, DEAD_LINE_Y);
    ctx.moveTo(GAME_WIDTH - 1, 0);
    ctx.lineTo(GAME_WIDTH - 1, DEAD_LINE_Y);
    ctx.moveTo(0, 1);
    ctx.lineTo(GAME_WIDTH, 1);
    ctx.stroke();

    // Dead line laser boundary
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(255, 0, 234, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, DEAD_LINE_Y);
    ctx.lineTo(GAME_WIDTH, DEAD_LINE_Y);
    ctx.stroke();
    ctx.restore();
  }

  _drawTouchControlZone(ctx, engine) {
    const zoneY = DEAD_LINE_Y;
    const zoneH = GAME_HEIGHT - zoneY;

    // Darker ergonomic touch pad area below the paddle
    ctx.fillStyle = 'rgba(0, 14, 30, 0.72)';
    ctx.fillRect(0, zoneY, GAME_WIDTH, zoneH);

    // Subtle chevron/track pattern inside touch pad
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 25; x < GAME_WIDTH; x += 40) {
      ctx.moveTo(x, zoneY + 14);
      ctx.lineTo(x, GAME_HEIGHT - 14);
    }
    ctx.stroke();

    // Guide label
    ctx.save();
    ctx.fillStyle = 'rgba(0, 243, 255, 0.32)';
    ctx.font = '600 11px "Orbitron", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('◀  TOUCH & DRAG ZONE (PADDLE TRACKING)  ▶', GAME_WIDTH * 0.5, zoneY + zoneH * 0.5);

    // Live holographic finger tracker when dragging
    const paddleCenter = engine.paddle.x + engine.paddle.width * 0.5;
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(paddleCenter, engine.paddle.y + engine.paddle.height);
    ctx.lineTo(paddleCenter, GAME_HEIGHT);
    ctx.stroke();

    if (engine.touchIndicator.active) {
      const tx = engine.touchIndicator.x;
      const ty = Math.max(zoneY + 16, engine.touchIndicator.y);
      ctx.shadowColor = NEON_PALETTE.cyan;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMovingTracks(ctx, blocks) {
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.16)';
    ctx.lineWidth = 1.5;
    for (const b of blocks) {
      if (!b.alive || b.type !== BLOCK_TYPE.MOVING) continue;
      const cy = b.y + b.height * 0.5;
      ctx.beginPath();
      ctx.moveTo(b.minX + 4, cy);
      ctx.lineTo(b.maxX - 4, cy);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawBlocks(ctx, blocks, time) {
    for (const b of blocks) {
      if (!b.alive) continue;
      const { x, y, width, height, color, type, hp, maxHp } = b;

      ctx.save();

      if (type === BLOCK_TYPE.INDESTRUCTIBLE) {
        // Metallic unbreakable wall block
        drawRoundedRect(ctx, x, y, width, height, 4);
        ctx.fillStyle = 'rgba(71, 85, 105, 0.52)';
        ctx.fill();

        // Diagonal warning hazard stripes clipped inside
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.24)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let sx = -height; sx < width + height; sx += 9) {
          ctx.moveTo(x + sx, y + height);
          ctx.lineTo(x + sx + height, y);
        }
        ctx.stroke();
        ctx.restore();

        drawRoundedRect(ctx, x, y, width, height, 4);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Corner rivets
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x + 3, y + 3, 2, 2);
        ctx.fillRect(x + width - 5, y + 3, 2, 2);
        ctx.fillRect(x + 3, y + height - 5, 2, 2);
        ctx.fillRect(x + width - 5, y + height - 5, 2, 2);
      } else {
        // Outer soft neon aura (fast double-stroke without expensive per-block shadowBlur)
        drawRoundedRect(ctx, x - 1, y - 1, width + 2, height + 2, 5);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 4;
        ctx.stroke();

        // Core fill
        ctx.globalAlpha = 1;
        drawRoundedRect(ctx, x, y, width, height, 4);
        ctx.fillStyle = color;
        ctx.globalAlpha = type === BLOCK_TYPE.HARD ? 0.30 : 0.22;
        ctx.fill();

        // Crisp neon border
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = color;
        ctx.lineWidth = type === BLOCK_TYPE.HARD ? 2 : 1.6;
        ctx.stroke();

        // Top inner specular highlight
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 4, y + 2.5, width - 8, 1.8);

        // Moving block side chevrons
        if (type === BLOCK_TYPE.MOVING) {
          const pulse = 0.55 + 0.35 * Math.sin(time * 6);
          ctx.globalAlpha = pulse;
          ctx.fillStyle = '#ffffff';
          const midY = y + height * 0.5;
          ctx.beginPath();
          ctx.moveTo(x + 6, midY);
          ctx.lineTo(x + 11, midY - 3.5);
          ctx.lineTo(x + 11, midY + 3.5);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(x + width - 6, midY);
          ctx.lineTo(x + width - 11, midY - 3.5);
          ctx.lineTo(x + width - 11, midY + 3.5);
          ctx.closePath();
          ctx.fill();
        }

        // Hard block cracks + durability pips
        if (type === BLOCK_TYPE.HARD) {
          const damage = maxHp - hp;
          if (damage >= 1) {
            ctx.globalAlpha = 0.9;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x + width * 0.28, y + 1);
            ctx.lineTo(x + width * 0.38, y + height * 0.45);
            ctx.lineTo(x + width * 0.24, y + height * 0.85);
            if (damage >= 2) {
              ctx.moveTo(x + width * 0.38, y + height * 0.45);
              ctx.lineTo(x + width * 0.62, y + height * 0.6);
              ctx.lineTo(x + width * 0.74, y + height - 1);
              ctx.moveTo(x + width * 0.72, y + 2);
              ctx.lineTo(x + width * 0.56, y + height * 0.48);
            }
            ctx.stroke();
          }

          // Durability indicator dots at bottom right
          ctx.globalAlpha = 0.9;
          for (let i = 0; i < hp; i++) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x + width - 7 - i * 5, y + height - 5, 3, 2.5);
          }
        }
      }

      ctx.restore();
    }
  }

  _drawActivePowerBars(ctx, engine) {
    const active = [];
    if (engine.effects.wide > 0) active.push({ cfg: ITEM_CONFIG[ITEM_TYPE.WIDE], rem: engine.effects.wide });
    if (engine.effects.pierce > 0) active.push({ cfg: ITEM_CONFIG[ITEM_TYPE.PIERCE], rem: engine.effects.pierce });
    if (engine.effects.laser > 0) active.push({ cfg: ITEM_CONFIG[ITEM_TYPE.LASER], rem: engine.effects.laser });
    if (active.length === 0) return;

    ctx.save();
    let y = 10;
    const barW = 86;
    const barH = 5;
    let x = 10;
    for (const item of active) {
      const ratio = Math.max(0, Math.min(1, item.rem / item.cfg.duration));
      ctx.fillStyle = 'rgba(5, 5, 16, 0.75)';
      drawRoundedRect(ctx, x, y, barW + 46, 16, 4);
      ctx.fill();
      ctx.strokeStyle = item.cfg.color;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = item.cfg.color;
      ctx.font = '700 9px "Orbitron", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(item.cfg.name, x + 5, y + 8.5);

      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x + 48, y + 5.5, barW - 8, barH);
      ctx.fillStyle = item.cfg.color;
      ctx.fillRect(x + 48, y + 5.5, (barW - 8) * ratio, barH);

      x += barW + 52;
      if (x + barW + 46 > GAME_WIDTH) {
        x = 10;
        y += 20;
      }
    }
    ctx.restore();
  }

  _drawItems(ctx, items) {
    for (const item of items) {
      const half = item.size * 0.5;
      const scale = 1 + 0.06 * Math.sin(item.pulse);
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.scale(scale, scale);
      ctx.shadowColor = item.color;
      ctx.shadowBlur = 12;

      drawRoundedRect(ctx, -half, -half, item.size, item.size, 6);
      ctx.fillStyle = 'rgba(5, 5, 18, 0.9)';
      ctx.fill();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px "Orbitron", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.type, 0, 1);
      ctx.restore();
    }
  }

  _drawLasers(ctx, lasers) {
    if (lasers.length === 0) return;
    ctx.save();
    ctx.shadowColor = NEON_PALETTE.yellow;
    ctx.shadowBlur = 10;
    for (const l of lasers) {
      ctx.fillStyle = NEON_PALETTE.yellow;
      drawRoundedRect(ctx, l.x, l.y, l.width, l.height, 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(l.x + 1, l.y + 2, Math.max(1, l.width - 2), l.height - 4);
    }
    ctx.restore();
  }

  _drawPaddle(ctx, engine) {
    const p = engine.paddle;
    const isWide = engine.effects.wide > 0;
    const isLaser = engine.effects.laser > 0;
    const baseColor = isWide ? NEON_PALETTE.lime : NEON_PALETTE.cyan;

    ctx.save();
    ctx.shadowColor = baseColor;
    ctx.shadowBlur = 16;

    drawRoundedRect(ctx, p.x, p.y, p.width, p.height, p.height * 0.5);
    const fillGrad = ctx.createLinearGradient(p.x, p.y, p.x + p.width, p.y);
    fillGrad.addColorStop(0, baseColor);
    fillGrad.addColorStop(0.5, '#ffffff');
    fillGrad.addColorStop(1, baseColor);
    ctx.fillStyle = p.hitFlash > 0.2 ? '#ffffff' : fillGrad;
    ctx.fill();

    // Inner dark cyber core bar
    ctx.shadowBlur = 0;
    drawRoundedRect(ctx, p.x + 10, p.y + 3.5, p.width - 20, p.height - 7, 3.5);
    ctx.fillStyle = 'rgba(5, 8, 22, 0.72)';
    ctx.fill();

    // Laser turrets on paddle ends
    if (isLaser) {
      ctx.fillStyle = NEON_PALETTE.yellow;
      ctx.shadowColor = NEON_PALETTE.yellow;
      ctx.shadowBlur = 8;
      ctx.fillRect(p.x + 7, p.y - 6, 6, 7);
      ctx.fillRect(p.x + p.width - 13, p.y - 6, 6, 7);
    }
    ctx.restore();
  }

  _drawBalls(ctx, engine) {
    const isPierce = engine.effects.pierce > 0;
    const glowColor = isPierce ? NEON_PALETTE.magenta : NEON_PALETTE.yellow;
    const trailColor = isPierce ? '255, 0, 234' : '0, 243, 255';

    for (const ball of engine.balls) {
      // Glowing trail
      const len = ball.trail.length;
      for (let i = 0; i < len; i++) {
        const pt = ball.trail[i];
        const t = (i + 1) / (len + 1);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ball.radius * (0.3 + 0.65 * t), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${trailColor}, ${(t * t * 0.45).toFixed(3)})`;
        ctx.fill();
      }

      // Ball aura & bright core
      ctx.save();
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = isPierce ? 18 : 14;
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawParticles(ctx, particles) {
    if (particles.length === 0) return;
    ctx.save();
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.isSquare) {
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawFloatingTexts(ctx, texts) {
    if (texts.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px "Orbitron", "Segoe UI", sans-serif';
    for (const ft of texts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  _drawReadyPrompt(ctx, time) {
    const pulse = 0.55 + 0.45 * Math.sin(time * 5);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.globalAlpha = pulse;
    ctx.shadowColor = NEON_PALETTE.cyan;
    ctx.shadowBlur = 12;
    ctx.fillStyle = NEON_PALETTE.cyan;
    ctx.font = '700 16px "Orbitron", "Segoe UI", sans-serif';
    ctx.fillText('TAP TO LAUNCH', GAME_WIDTH * 0.5, PADDLE_Y - 105);

    ctx.globalAlpha = 0.72;
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 11px "Segoe UI", sans-serif';
    ctx.fillText('ドラッグで位置調整 / タップで発射', GAME_WIDTH * 0.5, PADDLE_Y - 80);
    ctx.restore();
  }
}
