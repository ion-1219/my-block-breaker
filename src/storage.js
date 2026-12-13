import { MAX_STAGES } from './constants.js';

const STORAGE_KEY = 'neon_breaker_50_save_v1';

const DEFAULT_SAVE = {
  highScore: 0,
  unlockedStage: 1,
  clearedStages: {},
  seEnabled: true,
};

function sanitizeSave(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SAVE, clearedStages: {} };
  }
  const highScore = Number.isFinite(raw.highScore) && raw.highScore >= 0
    ? Math.floor(raw.highScore)
    : 0;
  const unlockedStage = Number.isInteger(raw.unlockedStage)
    ? Math.max(1, Math.min(MAX_STAGES, raw.unlockedStage))
    : 1;
  const seEnabled = typeof raw.seEnabled === 'boolean' ? raw.seEnabled : true;

  const clearedStages = {};
  if (raw.clearedStages && typeof raw.clearedStages === 'object') {
    for (const [key, val] of Object.entries(raw.clearedStages)) {
      const stageNum = Number(key);
      if (Number.isInteger(stageNum) && stageNum >= 1 && stageNum <= MAX_STAGES && val) {
        clearedStages[stageNum] = {
          bestScore: Number.isFinite(val.bestScore) && val.bestScore >= 0 ? Math.floor(val.bestScore) : 0,
        };
      }
    }
  }

  return {
    highScore,
    unlockedStage,
    clearedStages,
    seEnabled,
  };
}

export function loadProgress() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return sanitizeSave(null);
    return sanitizeSave(JSON.parse(raw));
  } catch {
    return sanitizeSave(null);
  }
}

export function saveProgress(data) {
  const clean = sanitizeSave(data);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or private browsing errors
  }
  return clean;
}
