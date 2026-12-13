import {
  BLOCK_COLS,
  BLOCK_GAP_X,
  BLOCK_GAP_Y,
  BLOCK_HEIGHT,
  BLOCK_ROWS,
  BLOCK_SIDE_MARGIN,
  BLOCK_START_Y,
  BLOCK_TYPE,
  BLOCK_WIDTH,
  GAME_WIDTH,
  HARD_COLORS,
  MAX_STAGES,
  NORMAL_COLORS,
} from './constants.js';

// Deterministic Mulberry32 PRNG
function createRng(seed) {
  let state = (seed * 0x9e3779b9 + 0x7f4a7c15) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function colToX(col) {
  return BLOCK_SIDE_MARGIN + col * (BLOCK_WIDTH + BLOCK_GAP_X);
}

function rowToY(row) {
  return BLOCK_START_Y + row * (BLOCK_HEIGHT + BLOCK_GAP_Y);
}

// Pattern definitions: return { name, mask: boolean[rows][cols], channelCols: [leftCol, rightCol] }
const PATTERNS = [
  {
    name: 'GRID MATRIX',
    channelCols: [1, 7],
    buildMask(rows, cols, rng) {
      const alt = rng() < 0.5 ? 0 : 1;
      const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c <= 4; c++) {
          if (c === 1) continue;
          const active = (r + c) % 2 === alt || (r % 2 === 0 && c !== 1);
          mask[r][c] = active;
          mask[r][cols - 1 - c] = active;
        }
      }
      return mask;
    },
  },
  {
    name: 'CYBER PYRAMID',
    channelCols: [0, 8],
    buildMask(rows, cols, rng) {
      const inverted = rng() < 0.4;
      const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
      for (let r = 0; r < rows; r++) {
        const progress = inverted ? (rows - 1 - r) / Math.max(1, rows - 1) : r / Math.max(1, rows - 1);
        const halfWidth = Math.min(3, Math.floor(progress * 3.4) + 1);
        for (let c = 1; c <= 4; c++) {
          const distFromCenter = 4 - c;
          const active = distFromCenter <= halfWidth;
          mask[r][c] = active;
          mask[r][cols - 1 - c] = active;
        }
      }
      return mask;
    },
  },
  {
    name: 'NEON DIAMOND',
    channelCols: [0, 8],
    buildMask(rows, cols) {
      const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
      const midR = (rows - 1) / 2;
      for (let r = 0; r < rows; r++) {
        const normR = Math.abs(r - midR) / Math.max(1, midR);
        const halfWidth = Math.max(0, Math.round((1 - normR * 0.85) * 3));
        for (let c = 1; c <= 4; c++) {
          const dist = 4 - c;
          const active = dist <= halfWidth;
          mask[r][c] = active;
          mask[r][cols - 1 - c] = active;
        }
      }
      return mask;
    },
  },
  {
    name: 'PULSE STRIPES',
    channelCols: [2, 6],
    buildMask(rows, cols, rng) {
      const horizontal = rng() < 0.5;
      const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c <= 4; c++) {
          if (c === 2) continue;
          let active;
          if (horizontal) {
            active = r % 2 === 0 || (c === 4 && r % 3 !== 1);
          } else {
            active = c % 2 === 0 || r === 0 || r === rows - 1;
          }
          mask[r][c] = active;
          mask[r][cols - 1 - c] = active;
        }
      }
      return mask;
    },
  },
  {
    name: 'LASER ARCH',
    channelCols: [0, 8],
    buildMask(rows, cols) {
      const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
      for (let r = 0; r < rows; r++) {
        for (let c = 1; c <= 4; c++) {
          const isTop = r <= 1;
          const isPillar = c === 1 || c === 2;
          const isInnerRoof = r === 2 && c >= 3;
          const isCore = r >= 4 && r <= rows - 2 && c === 4;
          const active = isTop || isPillar || isInnerRoof || isCore;
          mask[r][c] = active;
          mask[r][cols - 1 - c] = active;
        }
      }
      return mask;
    },
  },
  {
    name: 'V-CHEVRON',
    channelCols: [1, 7],
    buildMask(rows, cols) {
      const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c <= 4; c++) {
          if (c === 1) continue;
          const dist = 4 - c;
          const diag = (r + dist) % 3 !== 2;
          const active = diag && !(r === rows - 1 && c === 4);
          mask[r][c] = active;
          mask[r][cols - 1 - c] = active;
        }
      }
      return mask;
    },
  },
  {
    name: 'CORE FORTRESS',
    channelCols: [2, 6],
    buildMask(rows, cols) {
      const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c <= 4; c++) {
          if (c === 2) continue;
          const outerWing = (c === 0) && (r >= 1 && r <= rows - 2);
          const innerWall = (c === 3 || c === 4) && !(r === Math.floor(rows / 2) && c === 4);
          const active = outerWing || innerWall;
          mask[r][c] = active;
          mask[r][cols - 1 - c] = active;
        }
      }
      return mask;
    },
  },
];

function getTierConfig(stageNum) {
  if (stageNum <= 10) {
    // Early game (1-10): Hard 0-10% (HP 2), Moving 0, Indestructible 0, Speed 1.0x, Drop ~30%
    const t = (stageNum - 1) / 9;
    const hardRatio = stageNum === 1 ? 0 : 0.04 + t * 0.06; // 0% -> 10%
    return {
      tier: 'early',
      rows: Math.min(7, 5 + Math.floor((stageNum - 1) / 4)),
      hardRatio,
      hard3Share: 0,
      movingRows: 0,
      movingSpeed: 0,
      indestructibleCount: 0,
      speedMultiplier: 1.0,
      itemDropRate: 0.3,
    };
  }

  if (stageNum <= 35) {
    // Mid game (11-35): Hard 20-40% (HP 2-3), Moving 1-2 rows (slow), Indestructible 2-4, Speed 1.1-1.2x, Drop ~20%
    const t = (stageNum - 11) / 24;
    return {
      tier: 'mid',
      rows: Math.min(8, 6 + Math.floor((stageNum - 11) / 10)),
      hardRatio: 0.21 + t * 0.18, // 21% -> 39%
      hard3Share: 0.15 + t * 0.35,
      movingRows: stageNum < 23 ? 1 : 2,
      movingSpeed: 48 + t * 20, // slow: 48 - 68 px/s
      indestructibleCount: stageNum < 22 ? 2 : (stageNum % 3 === 0 ? 2 : 4),
      speedMultiplier: Number((1.1 + t * 0.1).toFixed(3)),
      itemDropRate: 0.2,
    };
  }

  // Late game (36-50): Hard 45-60% (HP 3 dominant), Moving 2-3 rows (medium), Indestructible 4-6, Speed 1.25-1.35x, Drop ~15%
  const t = (stageNum - 36) / 14;
  return {
    tier: 'late',
    rows: stageNum >= 42 ? 9 : 8,
    hardRatio: 0.46 + t * 0.13, // 46% -> 59%
    hard3Share: 0.65 + t * 0.2, // mostly HP 3
    movingRows: stageNum >= 43 ? 3 : 2,
    movingSpeed: 80 + t * 24, // medium: 80 - 104 px/s
    indestructibleCount: stageNum >= 43 ? 6 : 4,
    speedMultiplier: Number(Math.min(1.35, 1.25 + t * 0.1).toFixed(3)),
    itemDropRate: 0.15,
  };
}

// Check if placing an indestructible block at (r, c) (and its mirror) avoids >=3 consecutive or cluster >=3
function canPlaceIndestructiblePair(typesGrid, r, c, cols) {
  const mirrorC = cols - 1 - c;
  const candidates = c === mirrorC ? [[r, c]] : [[r, c], [r, mirrorC]];

  // Temporarily mark
  const saved = candidates.map(([rr, cc]) => typesGrid[rr][cc]);
  for (const [rr, cc] of candidates) {
    typesGrid[rr][cc] = BLOCK_TYPE.INDESTRUCTIBLE;
  }

  let valid = true;
  const rows = typesGrid.length;

  // Check 8-neighbor connected component size <= 2 and no 3-in-a-row anywhere
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  for (const [sr, sc] of candidates) {
    if (visited[sr][sc]) continue;
    const queue = [[sr, sc]];
    visited[sr][sc] = true;
    let count = 0;
    while (queue.length > 0) {
      const [cr, cc] = queue.shift();
      count++;
      if (count >= 3) {
        valid = false;
        break;
      }
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[nr][nc]) {
            if (typesGrid[nr][nc] === BLOCK_TYPE.INDESTRUCTIBLE) {
              visited[nr][nc] = true;
              queue.push([nr, nc]);
            }
          }
        }
      }
    }
    if (!valid) break;
  }

  // Restore
  candidates.forEach(([rr, cc], idx) => {
    typesGrid[rr][cc] = saved[idx];
  });

  return valid;
}

function buildMovingLanesForRow(row, channelCols, count, speed, rng) {
  const y = rowToY(row);
  const blocks = [];
  const leftCh = channelCols[0];
  const rightCh = channelCols[1];

  // Build non-overlapping symmetric lanes that never cross channelCols
  let lanes = [];
  if (leftCh === 0 && rightCh === 8) {
    // Open columns 0 and 8, usable area: col 1..7 -> [63, 387]
    if (count === 3) {
      lanes = [
        { minX: colToX(1), maxX: 162, dir: 1 },
        { minX: 176, maxX: 274, dir: rng() < 0.5 ? 1 : -1 },
        { minX: 288, maxX: colToX(7) + BLOCK_WIDTH, dir: -1 },
      ];
    } else {
      lanes = [
        { minX: colToX(1), maxX: 218, dir: 1 },
        { minX: 232, maxX: colToX(7) + BLOCK_WIDTH, dir: -1 },
      ];
    }
  } else if (leftCh === 1 && rightCh === 7) {
    // Open columns 1 and 7, usable center area: col 2..6 -> [110, 340]
    lanes = [
      { minX: colToX(2), maxX: 219, dir: 1 },
      { minX: 231, maxX: colToX(6) + BLOCK_WIDTH, dir: -1 },
    ];
  } else {
    // Open columns 2 and 6: outer wings col 0..1 [16, 105], center col 3..5 [157, 293], outer col 7..8 [345, 434]
    if (count === 3) {
      lanes = [
        { minX: colToX(0), maxX: colToX(1) + BLOCK_WIDTH, dir: 1 },
        { minX: 174, maxX: 276, dir: rng() < 0.5 ? 1 : -1 },
        { minX: colToX(7), maxX: colToX(8) + BLOCK_WIDTH, dir: -1 },
      ];
    } else {
      lanes = [
        { minX: colToX(0), maxX: colToX(1) + BLOCK_WIDTH, dir: 1 },
        { minX: colToX(7), maxX: colToX(8) + BLOCK_WIDTH, dir: -1 },
      ];
    }
  }

  lanes.forEach((lane, idx) => {
    const span = lane.maxX - lane.minX - BLOCK_WIDTH;
    const startOffset = lane.dir > 0 ? span * 0.2 : span * 0.8;
    const x = lane.minX + Math.max(0, Math.min(span, startOffset));
    blocks.push({
      id: `m-${row}-${idx}`,
      type: BLOCK_TYPE.MOVING,
      x,
      y,
      width: BLOCK_WIDTH,
      height: BLOCK_HEIGHT,
      hp: 1,
      maxHp: 1,
      color: '#00f3ff',
      minX: lane.minX,
      maxX: lane.maxX,
      vx: lane.dir * speed,
      row,
      col: null,
      alive: true,
    });
  });

  return blocks;
}

export function generateStage(stageNumber) {
  const stageNum = Math.max(1, Math.min(MAX_STAGES, Math.floor(stageNumber)));
  const rng = createRng(stageNum);
  const cfg = getTierConfig(stageNum);
  const pattern = PATTERNS[(stageNum - 1) % PATTERNS.length];

  const rows = cfg.rows;
  const cols = BLOCK_COLS;
  const mask = pattern.buildMask(rows, cols, rng);

  // Select moving block rows (prefer inner/lower rows so top gaps remain dramatic and unobstructed)
  const movingRowSet = new Set();
  if (cfg.movingRows > 0) {
    const candidateRows = [];
    for (let r = 1; r < rows; r++) {
      candidateRows.push(r);
    }
    // Deterministically pick well-spaced moving rows
    const step = Math.max(2, Math.floor(candidateRows.length / cfg.movingRows));
    for (let i = 0; i < cfg.movingRows; i++) {
      const idx = Math.min(candidateRows.length - 1, (candidateRows.length - 1) - i * step);
      movingRowSet.add(candidateRows[idx]);
    }
    // Clear static mask on moving rows
    for (const mr of movingRowSet) {
      for (let c = 0; c < cols; c++) {
        mask[mr][c] = false;
      }
    }
  }

  // Ensure enough static cells exist (at least 16)
  let staticCount = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (mask[r][c]) staticCount++;
    }
  }
  if (staticCount < 16) {
    for (let r = 0; r < rows && staticCount < 18; r++) {
      if (movingRowSet.has(r)) continue;
      for (let c = 0; c <= 4 && staticCount < 18; c++) {
        if (pattern.channelCols.includes(c)) continue;
        if (!mask[r][c]) {
          mask[r][c] = true;
          mask[r][cols - 1 - c] = true;
          staticCount += c === 4 ? 1 : 2;
        }
      }
    }
  }

  // Initialize type grid
  const typesGrid = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (__, c) => (mask[r][c] ? BLOCK_TYPE.NORMAL : null))
  );

  // Build symmetric pair list for indestructible placement (exclude bottommost static row if needed, prefer middle rows)
  const pairCandidates = [];
  for (let r = 1; r < rows; r++) {
    for (let c = 0; c < 4; c++) {
      if (typesGrid[r][c] === BLOCK_TYPE.NORMAL && typesGrid[r][cols - 1 - c] === BLOCK_TYPE.NORMAL) {
        pairCandidates.push([r, c]);
      }
    }
  }
  // Shuffle pair candidates deterministically
  for (let i = pairCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pairCandidates[i], pairCandidates[j]] = [pairCandidates[j], pairCandidates[i]];
  }

  let indestructiblePlaced = 0;
  const targetIndestructible = cfg.indestructibleCount;
  for (const [r, c] of pairCandidates) {
    if (indestructiblePlaced >= targetIndestructible) break;
    if (canPlaceIndestructiblePair(typesGrid, r, c, cols)) {
      typesGrid[r][c] = BLOCK_TYPE.INDESTRUCTIBLE;
      typesGrid[r][cols - 1 - c] = BLOCK_TYPE.INDESTRUCTIBLE;
      indestructiblePlaced += 2;
    }
  }

  // Build moving blocks
  const movingBlocks = [];
  const movingRowsList = [...movingRowSet].sort((a, b) => a - b);
  movingRowsList.forEach((mr, idx) => {
    const countPerRow = (cfg.tier === 'late' && idx === 0 && pattern.channelCols[0] !== 1) ? 3 : 2;
    const rowBlocks = buildMovingLanesForRow(mr, pattern.channelCols, countPerRow, cfg.movingSpeed, rng);
    movingBlocks.push(...rowBlocks);
  });

  // Collect remaining static destructible units (as symmetric pairs/center singles) for HARD assignment
  const destructibleUnits = [];
  let totalDestructibleStatic = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c <= 4; c++) {
      if (typesGrid[r][c] === BLOCK_TYPE.NORMAL) {
        const size = c === 4 ? 1 : 2;
        destructibleUnits.push({ r, c, size });
        totalDestructibleStatic += size;
      }
    }
  }

  const totalDestructible = totalDestructibleStatic + movingBlocks.length;
  const minAllowed = cfg.tier === 'early'
    ? 0
    : cfg.tier === 'mid'
      ? Math.ceil(totalDestructible * 0.20)
      : Math.ceil(totalDestructible * 0.45);
  const maxAllowed = cfg.tier === 'early'
    ? Math.floor(totalDestructible * 0.10)
    : cfg.tier === 'mid'
      ? Math.floor(totalDestructible * 0.40)
      : Math.floor(totalDestructible * 0.60);
  const targetHardCount = Math.max(minAllowed, Math.min(maxAllowed, Math.round(totalDestructible * cfg.hardRatio)));

  // Shuffle units deterministically and greedily hit targetHardCount within [minAllowed, maxAllowed]
  for (let i = destructibleUnits.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [destructibleUnits[i], destructibleUnits[j]] = [destructibleUnits[j], destructibleUnits[i]];
  }

  let hardPlaced = 0;
  const hpGrid = Array.from({ length: rows }, () => Array(cols).fill(1));
  const selectedHardUnits = [];

  const addHardUnit = (unit) => {
    typesGrid[unit.r][unit.c] = BLOCK_TYPE.HARD;
    typesGrid[unit.r][cols - 1 - unit.c] = BLOCK_TYPE.HARD;
    selectedHardUnits.push(unit);
    hardPlaced += unit.size;
  };

  // First pass: prefer exact fit up to targetHardCount (strictly <= maxAllowed)
  for (const unit of destructibleUnits) {
    if (hardPlaced >= targetHardCount) break;
    if (hardPlaced + unit.size > maxAllowed) continue;
    if (hardPlaced + unit.size > targetHardCount && unit.size === 2) continue;
    addHardUnit(unit);
  }

  // Second pass: reach at least minAllowed / targetHardCount while strictly staying <= maxAllowed
  for (const unit of destructibleUnits) {
    if (hardPlaced >= Math.max(minAllowed, targetHardCount)) break;
    if (typesGrid[unit.r][unit.c] === BLOCK_TYPE.HARD) continue;
    if (hardPlaced + unit.size <= maxAllowed) {
      addHardUnit(unit);
    }
  }

  // Assign HP deterministically according to hard3Share (guarantees majority HP 3 in late game)
  const targetHp3Total = Math.round(hardPlaced * cfg.hard3Share);
  let hp3Placed = 0;
  for (const unit of selectedHardUnits) {
    let hp = 2;
    if (cfg.hard3Share > 0 && hp3Placed < targetHp3Total) {
      hp = 3;
      hp3Placed += unit.size;
    }
    hpGrid[unit.r][unit.c] = hp;
    hpGrid[unit.r][cols - 1 - unit.c] = hp;
  }

  // Assemble final block list
  const blocks = [];
  const colorOffset = Math.floor(rng() * NORMAL_COLORS.length);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const type = typesGrid[r][c];
      if (!type) continue;

      const x = colToX(c);
      const y = rowToY(r);
      const hp = type === BLOCK_TYPE.INDESTRUCTIBLE ? Infinity : hpGrid[r][c];
      let color;
      if (type === BLOCK_TYPE.INDESTRUCTIBLE) {
        color = '#94a3b8';
      } else if (type === BLOCK_TYPE.HARD) {
        color = HARD_COLORS[hp] || HARD_COLORS[2];
      } else {
        color = NORMAL_COLORS[(r + colorOffset) % NORMAL_COLORS.length];
      }

      blocks.push({
        id: `s-${r}-${c}`,
        type,
        x,
        y,
        width: BLOCK_WIDTH,
        height: BLOCK_HEIGHT,
        hp,
        maxHp: hp,
        color,
        minX: x,
        maxX: x + BLOCK_WIDTH,
        vx: 0,
        row: r,
        col: c,
        alive: true,
      });
    }
  }

  blocks.push(...movingBlocks);

  return {
    stageNumber: stageNum,
    patternName: pattern.name,
    channelCols: [...pattern.channelCols],
    rows,
    cols,
    tier: cfg.tier,
    speedMultiplier: cfg.speedMultiplier,
    itemDropRate: cfg.itemDropRate,
    blocks,
    meta: {
      totalDestructible,
      hardCount: hardPlaced,
      hardRatio: totalDestructible > 0 ? hardPlaced / totalDestructible : 0,
      movingCount: movingBlocks.length,
      movingRows: movingRowsList.length,
      indestructibleCount: indestructiblePlaced,
    },
  };
}

// Validates all anti-softlock constraints on a generated stage
export function validateStage(stage) {
  const errors = [];
  const { blocks, rows, cols, channelCols } = stage;

  // 1. Check indestructible blocks: no >= 3 consecutive in horizontal, vertical, or diagonal lines
  const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (const b of blocks) {
    if (b.row !== null && b.col !== null) {
      grid[b.row][b.col] = b;
    }
  }

  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c]?.type !== BLOCK_TYPE.INDESTRUCTIBLE) continue;
      for (const [dr, dc] of dirs) {
        let streak = 1;
        let nr = r + dr;
        let nc = c + dc;
        while (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc]?.type === BLOCK_TYPE.INDESTRUCTIBLE) {
          streak++;
          nr += dr;
          nc += dc;
        }
        if (streak >= 3) {
          errors.push(`Stage ${stage.stageNumber}: Indestructible streak ${streak} at (${r},${c})`);
        }
      }
    }
  }

  // 2. Check at least 2 open vertical channels to top space (unobstructed by static & moving blocks)
  let openChannels = 0;
  for (const chCol of channelCols) {
    const chLeft = colToX(chCol);
    const chRight = chLeft + BLOCK_WIDTH;
    const blocked = blocks.some((b) => {
      if (b.type === BLOCK_TYPE.MOVING) {
        return b.minX < chRight && b.maxX > chLeft;
      }
      return b.col === chCol;
    });
    if (!blocked) {
      openChannels++;
    }
  }
  if (openChannels < 2) {
    errors.push(`Stage ${stage.stageNumber}: Only ${openChannels} open top channels (need >= 2)`);
  }

  // 3. Check top clearance and paddle clearance
  const minY = Math.min(...blocks.map((b) => b.y));
  const maxY = Math.max(...blocks.map((b) => b.y + b.height));
  if (minY < 38) {
    errors.push(`Stage ${stage.stageNumber}: Top clearance too small (minY=${minY})`);
  }
  if (maxY > 360) {
    errors.push(`Stage ${stage.stageNumber}: Bottom block too close to paddle (maxY=${maxY})`);
  }

  // 4. Check horizontal symmetry of static blocks
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 4; c++) {
      const left = grid[r][c];
      const right = grid[r][cols - 1 - c];
      if ((left?.type ?? null) !== (right?.type ?? null) || (left?.hp ?? 0) !== (right?.hp ?? 0)) {
        errors.push(`Stage ${stage.stageNumber}: Symmetry mismatch at row ${r}, col ${c}`);
      }
    }
  }

  // 5. Check no moving blocks overlap each other in their movement lanes
  const movingByRow = new Map();
  for (const b of blocks) {
    if (b.type === BLOCK_TYPE.MOVING) {
      if (!movingByRow.has(b.row)) movingByRow.set(b.row, []);
      movingByRow.get(b.row).push(b);
    }
  }
  for (const [r, list] of movingByRow.entries()) {
    list.sort((a, b) => a.minX - b.minX);
    for (let i = 1; i < list.length; i++) {
      if (list[i - 1].maxX > list[i].minX) {
        errors.push(`Stage ${stage.stageNumber}: Overlapping moving lanes in row ${r}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
