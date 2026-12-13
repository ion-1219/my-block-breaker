export const GAME_WIDTH = 450;
export const GAME_HEIGHT = 760;

export const PLAYFIELD_TOP = 38;
export const DEAD_LINE_Y = 640;

export const PADDLE_Y = 606;
export const PADDLE_HEIGHT = 14;
export const PADDLE_BASE_WIDTH = 88;
export const PADDLE_WIDE_MULTIPLIER = 1.5;

export const BALL_RADIUS = 7.5;
export const BASE_BALL_SPEED = 415;
export const MAX_BALLS = 12;

export const INITIAL_LIVES = 3;
export const MAX_STAGES = 50;

export const BLOCK_COLS = 9;
export const BLOCK_ROWS = 9;
export const BLOCK_SIDE_MARGIN = 16;
export const BLOCK_GAP_X = 5;
export const BLOCK_GAP_Y = 7;
export const BLOCK_WIDTH = 42; // (450 - 16*2 - 5*8) / 9 = 378 / 9 = 42
export const BLOCK_HEIGHT = 21;
export const BLOCK_START_Y = 56;

export const ITEM_DROP_SIZE = 24;
export const ITEM_FALL_SPEED = 165;

export const LASER_SPEED = 660;
export const LASER_INTERVAL = 0.28;
export const LASER_WIDTH = 4;
export const LASER_HEIGHT = 16;

export const BLOCK_TYPE = {
  NORMAL: 'normal',
  HARD: 'hard',
  MOVING: 'moving',
  INDESTRUCTIBLE: 'indestructible',
};

export const ITEM_TYPE = {
  MULTI: 'M',
  WIDE: 'W',
  PIERCE: 'P',
  LASER: 'L',
};

export const ITEM_CONFIG = {
  M: {
    code: 'M',
    name: 'MULTI',
    color: '#00f3ff',
    duration: 0,
  },
  W: {
    code: 'W',
    name: 'WIDE',
    color: '#39ff14',
    duration: 10,
  },
  P: {
    code: 'P',
    name: 'PIERCE',
    color: '#ff00ea',
    duration: 8,
  },
  L: {
    code: 'L',
    name: 'LASER',
    color: '#ffe600',
    duration: 8,
  },
};

export const NEON_PALETTE = {
  bg: '#050510',
  cyan: '#00f3ff',
  magenta: '#ff00ea',
  yellow: '#ffe600',
  lime: '#39ff14',
  orange: '#ff7b00',
  purple: '#b829ff',
  steel: '#94a3b8',
};

export const NORMAL_COLORS = [
  '#00f3ff', // cyan
  '#ff00ea', // magenta
  '#39ff14', // lime
  '#ffe600', // yellow
  '#b829ff', // purple
];

export const HARD_COLORS = {
  3: '#ff7b00', // neon orange (3 hits)
  2: '#ffe600', // neon yellow (2 hits)
  1: '#ff00ea', // magenta when weakened to 1 hit
};
