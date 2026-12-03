import { SaveData } from './sim/types';

const SAVE_KEY = 'JustAMixTower_Save_v2';

export function createDefaultSave(): SaveData {
  return {
    coins: 0,
    bestWave: 1,
    totalKills: 0,
    mainClass: 'archer',
    secondClass: null,
    thirdClass: null,
    basicAttacks: {
      warrior: 'slash',
      archer: 'shot',
      mage: 'fireball',
      necro: 'shadow_bolt',
    },
    classXp: {
      warrior: 0,
      archer: 0,
      mage: 0,
      necro: 0,
    },
    mixXp: {},
    trees: {
      warrior: { ranks: {} },
      archer: { ranks: {} },
      mage: { ranks: {} },
      necro: { ranks: {} },
    },
    mixTrees: {},
    thirdTrees: {},
    workshop: {
      atk: 0,
      atkSpeed: 0,
      maxHp: 0,
      range: 0,
      cashMult: 0,
      coinMult: 0,
    },
    equipped: {
      weapon: null,
      relic: null,
    },
    inventory: [],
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
      basicAttacks: { ...def.basicAttacks, ...(parsed.basicAttacks || {}) },
      classXp: { ...def.classXp, ...(parsed.classXp || {}) },
      mixXp: { ...(parsed.mixXp || {}) },
      trees: {
        warrior: { ranks: { ...(parsed.trees?.warrior?.ranks || {}) } },
        archer: { ranks: { ...(parsed.trees?.archer?.ranks || {}) } },
        mage: { ranks: { ...(parsed.trees?.mage?.ranks || {}) } },
        necro: { ranks: { ...(parsed.trees?.necro?.ranks || {}) } },
      },
      mixTrees: { ...(parsed.mixTrees || {}) },
      thirdTrees: { ...(parsed.thirdTrees || {}) },
      workshop: { ...def.workshop, ...(parsed.workshop || {}) },
      equipped: { ...def.equipped, ...(parsed.equipped || {}) },
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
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
