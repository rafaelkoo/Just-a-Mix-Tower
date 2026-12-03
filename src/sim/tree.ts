import { ClassId, TreeNodeDef, TreeState } from './types';

export const TIER_REQUIREMENTS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 0,
  2: 3,
  3: 6,
  4: 10,
  5: 15,
};

export const SKILL_TREES: Record<ClassId, TreeNodeDef[]> = {
  warrior: [
    { id: 'w_wide_cleave', classId: 'warrior', tier: 1, name: 'Wide Cleave', desc: '+30° slash arc per rank (up to 360°)', maxRank: 3, mechKey: 'wide_cleave' },
    { id: 'w_iron_skin', classId: 'warrior', tier: 1, name: 'Iron Skin', desc: 'DEF +12%, Max HP +8% per rank', maxRank: 3, perRank: { def: { pct: 0.12 }, maxHp: { pct: 0.08 } } },
    { id: 'w_sword_wave', classId: 'warrior', tier: 2, name: 'Sword Wave', desc: 'Launches +1 piercing sword wave per rank', maxRank: 2, mechKey: 'sword_wave' },
    { id: 'w_bloodlust', classId: 'warrior', tier: 2, name: 'Bloodlust', desc: 'Heal +0.25% HP on kill per rank', maxRank: 3, mechKey: 'bloodlust' },
    { id: 'w_war_cry', classId: 'warrior', tier: 3, name: 'War Cry', desc: 'ATK +10%, Atk Spd +6% per rank', maxRank: 3, perRank: { atk: { pct: 0.1 }, atkSpeed: { pct: 0.06 } } },
    { id: 'w_thorns', classId: 'warrior', tier: 3, name: 'Spiked Bulwark', desc: 'Reflects 40% ATK back to attackers per rank', maxRank: 2, mechKey: 'thorns' },
    { id: 'w_whirlwind', classId: 'warrior', tier: 4, name: 'Whirlwind', desc: 'Auto 360° cyclone slash every 4.5s', maxRank: 1, mechKey: 'whirlwind' },
    { id: 'w_overlord', classId: 'warrior', tier: 5, name: 'Avatar of War', desc: 'ATK +25%, Max HP +25%', maxRank: 2, perRank: { atk: { pct: 0.25 }, maxHp: { pct: 0.25 } } },
  ],
  archer: [
    { id: 'a_multishot', classId: 'archer', tier: 1, name: 'Multishot', desc: '+1 extra arrow per rank', maxRank: 2, mechKey: 'multishot' },
    { id: 'a_keen_eye', classId: 'archer', tier: 1, name: 'Keen Eye', desc: 'Crit +4%, Crit Dmg +12% per rank', maxRank: 3, perRank: { crit: { flat: 0.04 }, critDmg: { flat: 0.12 } } },
    { id: 'a_pierce', classId: 'archer', tier: 2, name: 'Piercing Tips', desc: '+1 arrow pierce per rank', maxRank: 3, mechKey: 'pierce' },
    { id: 'a_hawk_sight', classId: 'archer', tier: 2, name: 'Hawk Sight', desc: 'Range +10%, Atk Spd +6% per rank', maxRank: 3, perRank: { range: { pct: 0.1 }, atkSpeed: { pct: 0.06 } } },
    { id: 'a_explosive', classId: 'archer', tier: 3, name: 'Explosive Arrows', desc: 'Arrows explode for 42px splash (+14px/rank)', maxRank: 2, mechKey: 'explosive' },
    { id: 'a_weak_spot', classId: 'archer', tier: 3, name: 'Giant Slayer', desc: '+25% Boss damage per rank', maxRank: 2, mechKey: 'weak_spot' },
    { id: 'a_rapid_volley', classId: 'archer', tier: 4, name: 'Gale Tempo', desc: 'Atk Spd +15%, ATK +10% per rank', maxRank: 2, perRank: { atkSpeed: { pct: 0.15 }, atk: { pct: 0.1 } } },
    { id: 'a_skyfall', classId: 'archer', tier: 5, name: 'Skyfall', desc: 'Every 7s rains 12 piercing arrows around tower', maxRank: 1, mechKey: 'skyfall' },
  ],
  mage: [
    { id: 'm_expanse', classId: 'mage', tier: 1, name: 'Arcane Expanse', desc: 'Blast & Chain Area +18% per rank', maxRank: 3, perRank: { area: { pct: 0.18 } } },
    { id: 'm_intellect', classId: 'mage', tier: 1, name: 'Intellect', desc: 'ATK +12% per rank', maxRank: 3, perRank: { atk: { pct: 0.12 } } },
    { id: 'm_chain_arc', classId: 'mage', tier: 2, name: 'Chain Arc', desc: '+1 Chain Lightning jump per rank', maxRank: 3, mechKey: 'chain_arc' },
    { id: 'm_mana_shield', classId: 'mage', tier: 2, name: 'Mana Shield', desc: 'Elemental Shield max cap +6% HP per rank', maxRank: 3, mechKey: 'mana_shield' },
    { id: 'm_split_nova', classId: 'mage', tier: 3, name: 'Split Nova', desc: 'Fireballs split +1 mini-bolt on impact', maxRank: 2, mechKey: 'split_nova' },
    { id: 'm_frostburn', classId: 'mage', tier: 3, name: 'Frostburn', desc: 'Mage hits slow enemies 50% for 2s', maxRank: 1, mechKey: 'frostburn' },
    { id: 'm_archmage', classId: 'mage', tier: 4, name: 'Arcane Mastery', desc: 'Crit Dmg +25%, Atk Spd +10% per rank', maxRank: 2, perRank: { critDmg: { flat: 0.25 }, atkSpeed: { pct: 0.1 } } },
    { id: 'm_cataclysm', classId: 'mage', tier: 5, name: 'Cataclysm', desc: 'Every 9s drops meteors on 6 enemies (350% ATK)', maxRank: 1, mechKey: 'cataclysm' },
  ],
  necro: [
    { id: 'n_corpse_tide', classId: 'necro', tier: 1, name: 'Corpse Tide', desc: '+2 Undead Cap per rank', maxRank: 3, perRank: { summon: { flat: 2 } } },
    { id: 'n_dark_power', classId: 'necro', tier: 1, name: 'Dark Pact', desc: 'ATK +10%, Undead Power +15% per rank', maxRank: 3, perRank: { atk: { pct: 0.1 } }, mechKey: 'dark_power' },
    { id: 'n_frenzy', classId: 'necro', tier: 2, name: 'Undead Frenzy', desc: 'Undead move & attack +20% faster per rank', maxRank: 3, mechKey: 'frenzy' },
    { id: 'n_volatile', classId: 'necro', tier: 2, name: 'Volatile Bones', desc: 'Undead explode for 120% AoE on expire/kill', maxRank: 2, mechKey: 'volatile' },
    { id: 'n_ranged_mages', classId: 'necro', tier: 3, name: 'Skeletal Mages', desc: 'Raises more Ranged Undead (up to 75%)', maxRank: 2, mechKey: 'ranged_mages' },
    { id: 'n_bone_armor', classId: 'necro', tier: 3, name: 'Bone Armor', desc: 'Max HP +15%, DEF +15% per rank', maxRank: 2, perRank: { maxHp: { pct: 0.15 }, def: { pct: 0.15 } } },
    { id: 'n_death_mastery', classId: 'necro', tier: 4, name: 'Death Mastery', desc: 'Atk Spd +12%, Crit +4% per rank', maxRank: 2, perRank: { atkSpeed: { pct: 0.12 }, crit: { flat: 0.04 } } },
    { id: 'n_lord_of_death', classId: 'necro', tier: 5, name: 'Lord of Death', desc: 'Auto-raises 2 Undead every 5s & Cap +3', maxRank: 1, perRank: { summon: { flat: 3 } }, mechKey: 'lord_of_death' },
  ],
};

export function getSpentPoints(tree: TreeState | undefined): number {
  if (!tree) return 0;
  return Object.values(tree.ranks).reduce((sum, v) => sum + (v || 0), 0);
}

export function isTierUnlocked(tree: TreeState | undefined, tier: 1 | 2 | 3 | 4 | 5): boolean {
  return getSpentPoints(tree) >= TIER_REQUIREMENTS[tier];
}
