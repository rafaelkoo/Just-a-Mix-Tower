import { BASIC_ATTACKS, CLASSES, ESSENCES, MIXES, TRIPLE_SAME_NAMES, getClassLevelFromXp } from './classes';
import { ClassId, ComputedTowerStats, SaveData, StatBonus, StatKey, StatMod, WorkshopLevels } from './types';

export interface InRunUpgrades {
  atk: number;
  atkSpeed: number;
  maxHp: number;
  range: number;
  cashMult: number;
}

interface Accumulator {
  flat: number;
  pct: number;
  mult: number;
}

function makeAcc(base: number): Accumulator {
  return { flat: base, pct: 0, mult: 1 };
}

function applyMod(acc: Accumulator, mod?: StatMod): void {
  if (!mod) return;
  if (mod.flat) acc.flat += mod.flat;
  if (mod.pct) acc.pct += mod.pct;
  if (mod.mult) acc.mult *= mod.mult;
}

function applyBonus(accs: Record<StatKey, Accumulator>, bonus?: StatBonus): void {
  if (!bonus) return;
  for (const k of Object.keys(bonus) as StatKey[]) {
    applyMod(accs[k], bonus[k]);
  }
}

function resolve(acc: Accumulator): number {
  return acc.flat * (1 + acc.pct) * acc.mult;
}

export function computeTowerStats(save: SaveData, inRun: InRunUpgrades): ComputedTowerStats {
  const mainDef = CLASSES[save.mainClass];
  const mainLvl = getClassLevelFromXp(save.classXp[save.mainClass] || 0);
  const basicId = save.basicAttacks?.[save.mainClass] ?? BASIC_ATTACKS[save.mainClass][0].id;
  const basicDef = BASIC_ATTACKS[save.mainClass].find((b) => b.id === basicId) ?? BASIC_ATTACKS[save.mainClass][0];

  const accs: Record<StatKey, Accumulator> = {
    maxHp: makeAcc(mainDef.base.hp),
    atk: makeAcc(mainDef.base.atk * mainDef.dmgMult),
    def: makeAcc(mainDef.base.def),
    atkSpeed: makeAcc(1 / mainDef.base.attackInterval),
    range: makeAcc(mainDef.base.range),
    crit: makeAcc(mainDef.base.crit),
    critDmg: makeAcc(mainDef.base.critDmg),
    area: makeAcc(1),
    summon: makeAcc(save.mainClass === 'necro' ? 3 : 0),
    cashMult: makeAcc(1),
  };

  // Basic attack multipliers
  applyMod(accs.atk, { mult: basicDef.dmgMult });
  applyMod(accs.atkSpeed, { mult: basicDef.speedMult });
  if (basicDef.rangeMult) applyMod(accs.range, { mult: basicDef.rangeMult });
  if (basicId === 'charged') applyMod(accs.area, { mult: 1.4 });
  if (basicId === 'raise_skeleton') applyMod(accs.summon, { flat: 2 });

  // Equipped Gear (Weapon + Relic)
  if (save.equipped?.weapon) {
    const w = save.inventory.find((g) => g.id === save.equipped.weapon);
    if (w) applyBonus(accs, w.bonus);
  }
  if (save.equipped?.relic) {
    const r = save.inventory.find((g) => g.id === save.equipped.relic);
    if (r) applyBonus(accs, r.bonus);
  }

  // Workshop permanent upgrades
  const ws: WorkshopLevels = save.workshop;
  applyMod(accs.atk, { pct: ws.atk * 0.08 });
  applyMod(accs.atkSpeed, { pct: ws.atkSpeed * 0.06 });
  applyMod(accs.maxHp, { pct: ws.maxHp * 0.1 });
  applyMod(accs.range, { flat: ws.range * 10 });
  applyMod(accs.cashMult, { pct: ws.cashMult * 0.12 });

  // In-run Cash upgrades
  applyMod(accs.atk, { pct: inRun.atk * 0.14 });
  applyMod(accs.atkSpeed, { pct: inRun.atkSpeed * 0.08 });
  applyMod(accs.maxHp, { pct: inRun.maxHp * 0.15 });
  applyMod(accs.range, { flat: inRun.range * 12 });
  applyMod(accs.cashMult, { pct: inRun.cashMult * 0.15 });

  let titleName = mainDef.name;
  let undeadPower = 1.0;
  let mixLevel = 0;
  let thirdLevel = 0;

  if (!save.secondClass) {
    // Early game (Lv 1-9): modest +1.5%/lv; Late game (Lv 10+): scales up to match 3rd-class Essence!
    const earlyPct = Math.min(9, mainLvl) * 0.015;
    const latePct = Math.max(0, Math.min(50, mainLvl) - 9) * 0.04;
    applyMod(accs.maxHp, { pct: earlyPct + latePct });
    applyMod(accs.atk, { pct: earlyPct + latePct });

    if (mainLvl >= 10) {
      if (save.mainClass === 'warrior') applyMod(accs.def, { pct: 0.35 });
      if (save.mainClass === 'archer') {
        applyMod(accs.range, { pct: 0.25 });
        applyMod(accs.critDmg, { flat: 0.3 });
      }
      if (save.mainClass === 'mage') applyMod(accs.area, { pct: 0.3 });
      if (save.mainClass === 'necro') applyMod(accs.summon, { flat: 3 });
    }
    if (mainLvl >= 25) {
      applyMod(accs.atkSpeed, { mult: 1.18 });
      if (save.mainClass === 'necro') undeadPower *= 1.35;
    }
    if (mainLvl >= 40) {
      applyMod(accs.atk, { mult: 1.25 });
    }
    titleName = `Pure ${mainDef.name}`;
  } else {
    const mixKey = `${save.mainClass}_${save.secondClass}`;
    const mix = MIXES[mixKey];
    const subLvl = getClassLevelFromXp(save.classXp[save.secondClass] || 0);
    mixLevel = getClassLevelFromXp(save.mixXp?.[mixKey] || 0);

    // Each mixed class has its own level + benefits from both main & second class levels
    const mixScale = Math.min(50, mixLevel - 1) * 0.015 + Math.min(50, subLvl - 1) * 0.008;
    if (mixScale > 0) {
      applyMod(accs.atk, { pct: mixScale });
      applyMod(accs.maxHp, { pct: mixScale });
    }

    if (mix) {
      applyBonus(accs, mix.bonus);
      titleName = mix.name;
    }

    if (save.thirdClass) {
      thirdLevel = getClassLevelFromXp(save.classXp[save.thirdClass] || 0);
      const ess = ESSENCES[save.thirdClass];
      applyBonus(accs, ess.bonus);
      const thirdScale = Math.min(50, thirdLevel - 1) * 0.01;
      if (thirdScale > 0) {
        applyMod(accs.atk, { pct: thirdScale });
        applyMod(accs.maxHp, { pct: thirdScale });
      }
      if (save.mainClass === save.secondClass && save.secondClass === save.thirdClass) {
        titleName = TRIPLE_SAME_NAMES[save.mainClass];
        applyMod(accs.atk, { mult: 1.12 });
      } else {
        titleName = `${ess.prefix} ${titleName}`;
      }
    }
  }

  return {
    maxHp: Math.round(resolve(accs.maxHp)),
    atk: resolve(accs.atk),
    def: resolve(accs.def),
    atkSpeed: Math.min(14, resolve(accs.atkSpeed)),
    rangePx: Math.min(480, resolve(accs.range)),
    crit: Math.min(0.85, resolve(accs.crit)),
    critDmg: resolve(accs.critDmg),
    areaMult: resolve(accs.area),
    undeadCap: Math.round(resolve(accs.summon)),
    undeadPower,
    cashMult: resolve(accs.cashMult),
    hitCap: mainDef.hitCap,
    bossGuard: mainDef.bossGuard,
    evasion: save.mainClass === 'archer' ? 0.25 : 0,
    titleName,
    basicAttack: basicId,
    mainLevel: mainLvl,
    mixLevel,
    thirdLevel,
  };
}

export function getUpgradeCost(baseCost: number, level: number, growth = 1.28): number {
  return Math.round(baseCost * Math.pow(growth, level));
}

export function getMixDef(main: ClassId, sub: ClassId | null) {
  if (!sub) return null;
  return MIXES[`${main}_${sub}`] ?? null;
}
