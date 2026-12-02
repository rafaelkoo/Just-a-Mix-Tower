export type ClassId = 'warrior' | 'archer' | 'mage' | 'necro';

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
    range: number; // world units (scaled to px in renderer)
    crit: number; // 0..1
    critDmg: number; // e.g. 1.6
  };
  hitCap: number; // max % of maxHp per hit
  bossGuard: number; // damage reduction vs boss (0..1)
  dmgMult: number;
}

export interface MixDef {
  key: string; // `${main}_${sub}`
  main: ClassId;
  sub: ClassId;
  name: string;
  bonus: StatBonus;
  signature: {
    id: string;
    name: string;
    cooldown: number;
    power: number; // multiplier e.g. 3.0 = 300%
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
  atkSpeed: number; // attacks per second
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
  classXp: Record<ClassId, number>;
  workshop: WorkshopLevels;
  muted: boolean;
}
