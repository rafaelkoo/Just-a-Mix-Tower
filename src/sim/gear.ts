import { GearItem, GearRarity, GearSlot, StatBonus } from './types';

export const RARITY_COLORS: Record<GearRarity, string> = {
  common: '#94a3b8',
  rare: '#38bdf8',
  epic: '#c084fc',
  legendary: '#ffd166',
};

const WEAPON_NAMES: Record<GearRarity, string[]> = {
  common: ['Iron Blade', 'Ash Bow', 'Apprentice Wand', 'Bone Scythe'],
  rare: ['Tempered Claymore', 'Gale Recurve', 'Runed Staff', 'Soul Harvester'],
  epic: ['Sunfire Greatsword', 'Starfall Longbow', 'Astral Grimoire', 'Dread Reaver'],
  legendary: ['Aegis Excalibur', 'Celestial Galebow', 'Voidheart Scepter', 'Crownbreaker Scythe'],
};

const RELIC_NAMES: Record<GearRarity, string[]> = {
  common: ['Oak Buckler', 'Leather Quiver', 'Quartz Orb', 'Cracked Skull'],
  rare: ['Tower Shield', 'Wind Quiver', 'Prism Orb', 'Wraith Skull'],
  epic: ['Aegis Crest', 'Hawk Quiver', 'Arcane Core', 'Lich Phylactery'],
  legendary: ['Immortal Bulwark', 'Infinity Quiver', 'Chronos Heart', 'Abyssal Skull'],
};

export function rollRarity(waveHint = 1): GearRarity {
  const bonus = Math.min(0.25, waveHint * 0.008);
  const r = Math.random() - bonus;
  if (r < 0.08) return 'legendary';
  if (r < 0.25) return 'epic';
  if (r < 0.58) return 'rare';
  return 'common';
}

export function rollGear(waveHint = 1, forcedSlot?: GearSlot): GearItem {
  const slot: GearSlot = forcedSlot ?? (Math.random() < 0.5 ? 'weapon' : 'relic');
  const rarity = rollRarity(waveHint);
  const mult = rarity === 'legendary' ? 2.4 : rarity === 'epic' ? 1.75 : rarity === 'rare' ? 1.35 : 1.0;

  const pool = slot === 'weapon' ? WEAPON_NAMES[rarity] : RELIC_NAMES[rarity];
  const name = pool[Math.floor(Math.random() * pool.length)];

  const bonus: StatBonus = {};
  if (slot === 'weapon') {
    bonus.atk = { pct: Number((0.12 * mult).toFixed(2)) };
    bonus.atkSpeed = { pct: Number((0.06 * mult).toFixed(2)) };
    if (rarity !== 'common') {
      bonus.crit = { flat: Number((0.03 * mult).toFixed(3)) };
    }
  } else {
    bonus.maxHp = { pct: Number((0.14 * mult).toFixed(2)) };
    bonus.range = { flat: Math.round(12 * mult) };
    if (rarity === 'epic' || rarity === 'legendary') {
      bonus.cashMult = { pct: Number((0.08 * mult).toFixed(2)) };
      bonus.summon = { flat: rarity === 'legendary' ? 2 : 1 };
    }
  }

  return {
    id: `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    slot,
    rarity,
    level: Math.max(1, Math.floor(waveHint / 5) + 1),
    bonus,
  };
}

export function getSalvageCoins(item: GearItem): number {
  const base = item.rarity === 'legendary' ? 65 : item.rarity === 'epic' ? 32 : item.rarity === 'rare' ? 16 : 8;
  return base + (item.level - 1) * 4;
}

export function formatGearBonus(item: GearItem): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(item.bonus)) {
    if (!v) continue;
    if (v.pct) parts.push(`${k.toUpperCase()} +${Math.round(v.pct * 100)}%`);
    if (v.flat) parts.push(`${k.toUpperCase()} +${v.flat < 1 ? Math.round(v.flat * 100) + '%' : v.flat}`);
  }
  return parts.join(' · ');
}
