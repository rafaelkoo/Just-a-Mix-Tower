import { SaveData } from './sim/types';

const SAVE_KEY = 'JustAMixTower_Save_v1';

export function createDefaultSave(): SaveData {
  return {
    coins: 0,
    bestWave: 1,
    totalKills: 0,
    mainClass: 'archer',
    secondClass: null,
    thirdClass: null,
    classXp: {
      warrior: 0,
      archer: 0,
      mage: 0,
      necro: 0,
    },
    workshop: {
      atk: 0,
      atkSpeed: 0,
      maxHp: 0,
      range: 0,
      cashMult: 0,
      coinMult: 0,
    },
    muted: false,
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSave();
    return {
      ...def,
      ...parsed,
      classXp: { ...def.classXp, ...(parsed.classXp || {}) },
      workshop: { ...def.workshop, ...(parsed.workshop || {}) },
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage quota errors
  }
}
