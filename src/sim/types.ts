export type ClassId = 'warrior' | 'archer' | 'mage' | 'necro';

export type BasicAttackId =
  | 'slash' | 'thrust' | 'bash' | 'flurry'
  | 'shot' | 'power_shot' | 'rapid_fire' | 'split_arrow'
  | 'fireball' | 'chain_lightning' | 'charged' | 'split_spell'
  | 'shadow_bolt' | 'soul_drain' | 'cursed_bolt' | 'raise_skeleton';

export interface BasicAttackDef {
  id: BasicAttackId;
  classId: ClassId;
  name: string;
  desc: string;
  dmgMult: number;
  speedMult: number;
  rangeMult?: number;
}

export type GearSlot = 'weapon' | 'relic';
export type GearRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: GearRarity;
  level: number;
  bonus: StatBonus;
}

export type StatKey =
  | 'atk'
  | 'maxHp'
  | 'def'
  | 'atkSpeed'
  | 'crit'
  | 'critDmg'
  | 'range'
  | 'area'
  | 'summon'
  | 'cashMult';

export interface StatMod {
  flat?: number;
  pct?: number;
  mult?: number;
}

export type StatBonus = Partial<Record<StatKey, StatMod>>;

export interface TreeNodeDef {
  id: string;
  classId: ClassId;
  tier: 1 | 2 | 3 | 4 | 5;
  name: string;
  desc: string;
  maxRank: number;
  perRank?: StatBonus;
  mechKey?: string;
}

export interface MixTreeNodeDef {
  id: string;
  mixKey: string;
  tier: 1 | 3;
  name: string;
  desc: string;
  maxRank: number;
  perRank?: StatBonus;
  secretArtId?: string;
  dmgPctPerRank?: number;
}

export interface TreeState {
  ranks: Record<string, number>;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  icon: string;
  color: string;
  attack: 'arc' | 'arrow' | 'fireball' | 'shadow';
  passiveSummary: string;
  base: {
    hp: number;
    atk: number;
    def: number;
    attackInterval: number;
    range: number;
    crit: number;
    critDmg: number;
  };
  hitCap: number;
  bossGuard: number;
  dmgMult: number;
}

export interface MixDef {
  key: string;
  main: ClassId;
  sub: ClassId;
  name: string;
  bonus: StatBonus;
  signature: {
    id: string;
    name: string;
    cooldown: number;
    power: number;
    desc: string;
  };
}

export interface EssenceDef {
  id: ClassId;
  prefix: string;
  color: string;
  bonus: StatBonus;
  echo: {
    id: string;
    name: string;
    power: number;
    desc: string;
  };
}

export interface ComputedTowerStats {
  maxHp: number;
  atk: number;
  def: number;
  atkSpeed: number;
  rangePx: number;
  crit: number;
  critDmg: number;
  areaMult: number;
  undeadCap: number;
  undeadPower: number;
  cashMult: number;
  hitCap: number;
  bossGuard: number;
  evasion: number;
  titleName: string;
  basicAttack: BasicAttackId;
  mainLevel: number;
  mixLevel: number;
  thirdLevel: number;
  // Skill tree mechanical flags
  warriorArcDeg: number;
  warriorWaves: number;
  warriorKillHealPct: number;
  warriorWhirlwind: boolean;
  archerExtraArrows: number;
  archerPierceBonus: number;
  archerExplosiveRadius: number;
  archerSkyfall: boolean;
  mageChainJumps: number;
  mageShieldCapPct: number;
  mageSplitBolts: number;
  mageSlowSec: number;
  mageCataclysm: boolean;
  necroUndeadSpeedMult: number;
  necroExplodeMult: number;
  necroRangedChance: number;
  necroLordOfDeath: boolean;
  thornsPct: number;
  bossDmgMult: number;
  secretArt: { id: string; name: string; rank: number } | null;
}

export interface WorkshopLevels {
  atk: number;
  atkSpeed: number;
  maxHp: number;
  range: number;
  cashMult: number;
  coinMult: number;
}

export interface SaveData {
  coins: number;
  bestWave: number;
  totalKills: number;
  mainClass: ClassId;
  secondClass: ClassId | null;
  thirdClass: ClassId | null;
  basicAttacks: Record<ClassId, BasicAttackId>;
  classXp: Record<ClassId, number>;
  mixXp: Record<string, number>;
  trees: Record<ClassId, TreeState>;
  mixTrees: Record<string, Record<string, number>>;
  thirdTrees: Record<string, Record<string, number>>;
  workshop: WorkshopLevels;
  equipped: {
    weapon: string | null;
    relic: string | null;
  };
  inventory: GearItem[];
  muted: boolean;
}
