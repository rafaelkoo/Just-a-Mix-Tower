import { BasicAttackDef, ClassDef, ClassId, EssenceDef, MixDef } from './types';

export const CLASS_ORDER: ClassId[] = ['warrior', 'archer', 'mage', 'necro'];

export const CLASSES: Record<ClassId, ClassDef> = {
  warrior: {
    id: 'warrior',
    name: 'Warrior',
    icon: '⚔️',
    color: '#ff5c5c',
    attack: 'arc',
    passiveSummary: 'Directional Cleave Arc · Heals 0.35% HP/kill',
    base: { hp: 175, atk: 15, def: 20, attackInterval: 0.65, range: 145, crit: 0.08, critDmg: 1.6 },
    hitCap: 0.2,
    bossGuard: 0.4,
    dmgMult: 1.0,
  },
  archer: {
    id: 'archer',
    name: 'Archer',
    icon: '🏹',
    color: '#4de88a',
    attack: 'arrow',
    passiveSummary: '25% Evasion · +40% vs Bosses · Piercing Arrows',
    base: { hp: 175, atk: 19.5, def: 10, attackInterval: 0.5, range: 290, crit: 0.12, critDmg: 1.6 },
    hitCap: 0.3,
    bossGuard: 0.3,
    dmgMult: 1.3,
  },
  mage: {
    id: 'mage',
    name: 'Mage',
    icon: '🔮',
    color: '#38bdf8',
    attack: 'fireball',
    passiveSummary: 'Explosive Spells · Elemental Sync every 2nd cast · Shield',
    base: { hp: 140, atk: 21, def: 9, attackInterval: 0.72, range: 260, crit: 0.08, critDmg: 1.7 },
    hitCap: 0.3,
    bossGuard: 0.35,
    dmgMult: 1.5,
  },
  necro: {
    id: 'necro',
    name: 'Necromancer',
    icon: '💀',
    color: '#c084fc',
    attack: 'shadow',
    passiveSummary: 'Summons Undead Hunters that chase & shoot enemies',
    base: { hp: 155, atk: 20, def: 14, attackInterval: 0.62, range: 255, crit: 0.06, critDmg: 1.6 },
    hitCap: 0.2,
    bossGuard: 0.25,
    dmgMult: 1.15,
  },
};

export const BASIC_ATTACKS: Record<ClassId, BasicAttackDef[]> = {
  warrior: [
    { id: 'slash', classId: 'warrior', name: 'Slash', desc: '150° directional sword arc', dmgMult: 1.0, speedMult: 1.0 },
    { id: 'thrust', classId: 'warrior', name: 'Thrust', desc: 'Long piercing lance (Range ×1.55, ×1.35 dmg)', dmgMult: 1.35, speedMult: 0.95, rangeMult: 1.55 },
    { id: 'bash', classId: 'warrior', name: 'Bash', desc: 'Heavy 180° strike ×1.9 dmg + 0.25s stun', dmgMult: 1.9, speedMult: 0.67 },
    { id: 'flurry', classId: 'warrior', name: 'Flurry', desc: 'Rapid twin strikes (Speed ×1.6, ×0.62 dmg)', dmgMult: 0.62, speedMult: 1.6 },
  ],
  archer: [
    { id: 'shot', classId: 'archer', name: 'Shot', desc: 'Fast arrow (pierces 1)', dmgMult: 1.0, speedMult: 1.0 },
    { id: 'power_shot', classId: 'archer', name: 'Power Shot', desc: 'Heavy rail arrow ×1.65 dmg (pierces 2)', dmgMult: 1.65, speedMult: 0.7 },
    { id: 'rapid_fire', classId: 'archer', name: 'Rapid Fire', desc: 'Speed ×1.5, ×0.65 dmg', dmgMult: 0.65, speedMult: 1.5 },
    { id: 'split_arrow', classId: 'archer', name: 'Split Arrow', desc: 'Fires 3-arrow fan (side arrows 50%)', dmgMult: 0.9, speedMult: 0.95 },
  ],
  mage: [
    { id: 'fireball', classId: 'mage', name: 'Fireball', desc: 'Explosive blast + Elemental Sync', dmgMult: 1.0, speedMult: 1.0 },
    { id: 'chain_lightning', classId: 'mage', name: 'Chain Lightning', desc: 'Jumps across up to 4 enemies', dmgMult: 0.9, speedMult: 1.1 },
    { id: 'charged', classId: 'mage', name: 'Charged Orb', desc: 'Giant blast ×1.95 dmg, Area ×1.4', dmgMult: 1.95, speedMult: 0.6 },
    { id: 'split_spell', classId: 'mage', name: 'Split Spell', desc: '3 arcane bolts at nearby foes', dmgMult: 0.68, speedMult: 1.05 },
  ],
  necro: [
    { id: 'shadow_bolt', classId: 'necro', name: 'Shadow Bolt', desc: 'Soul splash bolt + 35% raise Undead', dmgMult: 1.0, speedMult: 1.0 },
    { id: 'soul_drain', classId: 'necro', name: 'Soul Drain', desc: 'Drain beam that heals 0.5% HP/hit', dmgMult: 0.9, speedMult: 1.1 },
    { id: 'cursed_bolt', classId: 'necro', name: 'Cursed Bolt', desc: 'Curses target (+45% dmg taken)', dmgMult: 0.95, speedMult: 1.0 },
    { id: 'raise_skeleton', classId: 'necro', name: 'Summoner', desc: 'Every attack raises an Undead hunter (cap +2)', dmgMult: 0.65, speedMult: 0.9 },
  ],
};

export const MIXES: Record<string, MixDef> = {
  warrior_warrior: {
    key: 'warrior_warrior', main: 'warrior', sub: 'warrior', name: 'Dual Blade',
    bonus: { atkSpeed: { mult: 1.3 }, atk: { mult: 1.15 }, maxHp: { mult: 1.1 } },
    signature: { id: 'blade_storm', name: 'Blade Storm', cooldown: 12, power: 1.8, desc: 'Spinning blade cyclone' },
  },
  warrior_archer: {
    key: 'warrior_archer', main: 'warrior', sub: 'archer', name: 'Lancer',
    bonus: { atk: { mult: 1.15 }, range: { flat: 45 } },
    signature: { id: 'piercing_charge', name: 'Piercing Lance', cooldown: 8, power: 2.5, desc: 'Piercing shock lance 250%' },
  },
  warrior_mage: {
    key: 'warrior_mage', main: 'warrior', sub: 'mage', name: 'Paladin',
    bonus: { maxHp: { mult: 1.2 }, def: { pct: 0.15 } },
    signature: { id: 'holy_light', name: 'Holy Light', cooldown: 15, power: 2.0, desc: 'Heal 30% HP & burn 200%' },
  },
  warrior_necro: {
    key: 'warrior_necro', main: 'warrior', sub: 'necro', name: 'Death Knight',
    bonus: { maxHp: { mult: 1.15 }, atk: { mult: 1.1 }, summon: { flat: 2 } },
    signature: { id: 'soul_reap', name: 'Soul Reap', cooldown: 10, power: 3.0, desc: '300% cleave + heal 2%/hit' },
  },

  archer_warrior: {
    key: 'archer_warrior', main: 'archer', sub: 'warrior', name: 'Hunter',
    bonus: { crit: { flat: 0.15 }, atk: { mult: 1.1 } },
    signature: { id: 'mark_prey', name: 'Mark Prey', cooldown: 10, power: 1.6, desc: '5-arrow volley +50% vuln' },
  },
  archer_archer: {
    key: 'archer_archer', main: 'archer', sub: 'archer', name: 'Sharpshooter',
    bonus: { crit: { flat: 0.2 }, critDmg: { flat: 0.25 } },
    signature: { id: 'snipe', name: 'Snipe', cooldown: 9, power: 8.0, desc: '800% piercing crit shot' },
  },
  archer_mage: {
    key: 'archer_mage', main: 'archer', sub: 'mage', name: 'Magick Archer',
    bonus: { range: { mult: 1.2 }, atk: { mult: 1.2 } },
    signature: { id: 'arrow_storm', name: 'Arrow Storm', cooldown: 10, power: 1.5, desc: '16 elemental arrows' },
  },
  archer_necro: {
    key: 'archer_necro', main: 'archer', sub: 'necro', name: 'Ghost Hunter',
    bonus: { crit: { flat: 0.1 }, atk: { mult: 1.1 }, summon: { flat: 2 } },
    signature: { id: 'ghost_volley', name: 'Ghost Volley', cooldown: 10, power: 1.8, desc: 'Volley at 4 targets 180%' },
  },

  mage_warrior: {
    key: 'mage_warrior', main: 'mage', sub: 'warrior', name: 'Spellblade',
    bonus: { atk: { mult: 1.15 }, maxHp: { mult: 1.1 } },
    signature: { id: 'spell_slash', name: 'Spell Slash', cooldown: 8, power: 3.5, desc: '350% arcane wave' },
  },
  mage_archer: {
    key: 'mage_archer', main: 'mage', sub: 'archer', name: 'Enchanter',
    bonus: { range: { mult: 1.15 }, atkSpeed: { mult: 1.15 } },
    signature: { id: 'enchanted_field', name: 'Enchanted Field', cooldown: 14, power: 1.4, desc: 'Slows & pulses in range' },
  },
  mage_mage: {
    key: 'mage_mage', main: 'mage', sub: 'mage', name: 'Archmage',
    bonus: { atk: { mult: 1.3 }, atkSpeed: { mult: 1.2 }, area: { mult: 1.15 } },
    signature: { id: 'arcane_burst', name: 'Arcane Burst', cooldown: 12, power: 3.0, desc: '5-target arcane detonation' },
  },
  mage_necro: {
    key: 'mage_necro', main: 'mage', sub: 'necro', name: 'Death Mage',
    bonus: { atk: { mult: 1.15 }, area: { mult: 1.1 }, summon: { flat: 2 } },
    signature: { id: 'death_nova', name: 'Death Nova', cooldown: 11, power: 3.0, desc: '300% nova + slow' },
  },

  necro_warrior: {
    key: 'necro_warrior', main: 'necro', sub: 'warrior', name: 'Bone Warlord',
    bonus: { maxHp: { mult: 1.15 }, summon: { mult: 1.25, flat: 2 } },
    signature: { id: 'bone_army', name: 'Bone Army', cooldown: 14, power: 1.5, desc: 'Summons 4 skeletal guards' },
  },
  necro_archer: {
    key: 'necro_archer', main: 'necro', sub: 'archer', name: 'Bone Sniper',
    bonus: { range: { mult: 1.2 }, crit: { flat: 0.12 }, summon: { mult: 1.15 } },
    signature: { id: 'bone_spear', name: 'Bone Spear', cooldown: 9, power: 7.0, desc: '700% piercing bone lance' },
  },
  necro_mage: {
    key: 'necro_mage', main: 'necro', sub: 'mage', name: 'Lich',
    bonus: { atk: { mult: 1.2 }, area: { mult: 1.15 } },
    signature: { id: 'soul_storm', name: 'Soul Storm', cooldown: 10, power: 1.5, desc: '12 homing soul bolts' },
  },
  necro_necro: {
    key: 'necro_necro', main: 'necro', sub: 'necro', name: 'Bone King',
    bonus: { summon: { mult: 1.4, flat: 3 }, atkSpeed: { mult: 1.1 } },
    signature: { id: 'raise_legion', name: 'Raise Legion', cooldown: 16, power: 2.0, desc: 'Raises 5 elite skeletons' },
  },
};

export const ESSENCES: Record<ClassId, EssenceDef> = {
  warrior: {
    id: 'warrior',
    prefix: 'Ironblood',
    color: '#ff8a65',
    bonus: { maxHp: { mult: 1.25 }, def: { pct: 0.2 }, atk: { mult: 1.15 } },
    echo: { id: 'sword_wave', name: 'Sword Wave', power: 2.8, desc: 'Echo: 360° sword wave 280%' },
  },
  archer: {
    id: 'archer',
    prefix: 'Gale',
    color: '#69f0ae',
    bonus: { atkSpeed: { mult: 1.2 }, crit: { flat: 0.1 }, atk: { mult: 1.15 } },
    echo: { id: 'arrow_rain', name: 'Arrow Rain', power: 2.2, desc: 'Echo: 10 piercing arrows 220%' },
  },
  mage: {
    id: 'mage',
    prefix: 'Arcane',
    color: '#40c4ff',
    bonus: { atk: { mult: 1.25 }, area: { mult: 1.18 }, atkSpeed: { mult: 1.1 } },
    echo: { id: 'arcane_blast', name: 'Arcane Blast', power: 2.8, desc: 'Echo: 4-target blast 280%' },
  },
  necro: {
    id: 'necro',
    prefix: 'Abyssal',
    color: '#e040fb',
    bonus: { summon: { mult: 1.3, flat: 2 }, maxHp: { mult: 1.15 }, atk: { mult: 1.15 } },
    echo: { id: 'restless_souls', name: 'Restless Souls', power: 2.0, desc: 'Echo: raises 2 elite skeletons' },
  },
};

export const TRIPLE_SAME_NAMES: Record<ClassId, string> = {
  warrior: 'Three-Sword Saint',
  archer: 'Divine Bow',
  mage: 'Grand Sage',
  necro: 'Death Lord',
};

export function getClassLevelFromXp(xp: number): number {
  let lvl = 1;
  while (lvl < 60) {
    const req = 50 * lvl * lvl + 1300 * lvl;
    if (xp < req) break;
    lvl++;
  }
  return lvl;
}
