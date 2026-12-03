import { BASIC_ATTACKS, CLASSES, ESSENCES, MIXES, TRIPLE_SAME_NAMES, getClassLevelFromXp } from './classes';
import { MIX_TREES, SKILL_TREES } from './tree';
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

  // Apply Main Class Skill Tree stat bonuses & mechanical flags
  const treeRanks = save.trees?.[save.mainClass]?.ranks || {};
  const treeScale = !save.secondClass && mainLvl >= 20 ? 1.35 : 1.0; // Pure Mastery strengthens tree passives!
  for (const node of SKILL_TREES[save.mainClass]) {
    const rank = treeRanks[node.id] || 0;
    if (rank <= 0 || !node.perRank) continue;
    for (let r = 0; r < rank; r++) {
      for (const k of Object.keys(node.perRank) as StatKey[]) {
        const mod = node.perRank[k];
        if (!mod) continue;
        applyMod(accs[k], {
          flat: mod.flat ? mod.flat * treeScale : undefined,
          pct: mod.pct ? mod.pct * treeScale : undefined,
          mult: mod.mult,
        });
      }
    }
  }

  const rGet = (id: string) => treeRanks[id] || 0;
  let secretArt: ComputedTowerStats['secretArt'] = null;

  // Apply active Mix Layer nodes (if Second Class is equipped)
  if (save.secondClass) {
    const mixKey = `${save.mainClass}_${save.secondClass}`;
    const mixNodes = MIX_TREES[mixKey] || [];
    const mixRanks = save.mixTrees?.[mixKey] || {};
    for (const mn of mixNodes) {
      const rank = mixRanks[mn.id] || 0;
      if (rank <= 0) continue;
      if (mn.perRank) {
        for (let r = 0; r < rank; r++) applyBonus(accs, mn.perRank);
      }
      if (mn.secretArtId) {
        secretArt = { id: mn.secretArtId, name: mn.name, rank };
        if (mn.dmgPctPerRank) {
          applyMod(accs.atk, { pct: mn.dmgPctPerRank * rank });
        }
      }
    }
  }

  // Apply Third-Class Layer (Tiers 1-2 of third class's tree)
  if (save.thirdClass) {
    const tNodes = SKILL_TREES[save.thirdClass].filter((n) => n.tier <= 2);
    const tRanks = save.thirdTrees?.[save.thirdClass] || {};
    for (const tn of tNodes) {
      const rank = tRanks[tn.id] || 0;
      if (rank <= 0 || !tn.perRank) continue;
      for (let r = 0; r < rank; r++) applyBonus(accs, tn.perRank);
    }
  }
  const warriorArcDeg = Math.min(360, 150 + rGet('w_wide_cleave') * 30);
  const warriorWaves = rGet('w_sword_wave');
  const warriorKillHealPct = 0.0035 + rGet('w_bloodlust') * 0.0025;
  const warriorWhirlwind = rGet('w_whirlwind') > 0;
  const thornsPct = rGet('w_thorns') * 0.4;

  const archerExtraArrows = rGet('a_multishot');
  const archerPierceBonus = rGet('a_pierce');
  const archerExplosiveRadius = rGet('a_explosive') > 0 ? 42 + (rGet('a_explosive') - 1) * 14 : 0;
  const archerSkyfall = rGet('a_skyfall') > 0;
  const bossDmgMult = (save.mainClass === 'archer' ? 1.4 : 1.0) + rGet('a_weak_spot') * 0.25;

  const mageChainJumps = 4 + rGet('m_chain_arc');
  const mageShieldCapPct = 0.15 + rGet('m_mana_shield') * 0.06;
  const mageSplitBolts = rGet('m_split_nova');
  const mageSlowSec = rGet('m_frostburn') > 0 ? 2.0 : 0;
  const mageCataclysm = rGet('m_cataclysm') > 0;

  undeadPower *= 1 + rGet('n_dark_power') * 0.15;
  const necroUndeadSpeedMult = 1 + rGet('n_frenzy') * 0.2;
  const necroExplodeMult = rGet('n_volatile') > 0 ? 1.2 * rGet('n_volatile') : 0;
  const necroRangedChance = 0.35 + rGet('n_ranged_mages') * 0.2;
  const necroLordOfDeath = rGet('n_lord_of_death') > 0;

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
    warriorArcDeg,
    warriorWaves,
    warriorKillHealPct,
    warriorWhirlwind,
    archerExtraArrows,
    archerPierceBonus,
    archerExplosiveRadius,
    archerSkyfall,
    mageChainJumps,
    mageShieldCapPct,
    mageSplitBolts,
    mageSlowSec,
    mageCataclysm,
    necroUndeadSpeedMult,
    necroExplodeMult,
    necroRangedChance,
    necroLordOfDeath,
    thornsPct,
    bossDmgMult,
    secretArt,
  };
}

export function getUpgradeCost(baseCost: number, level: number, growth = 1.28): number {
  return Math.round(baseCost * Math.pow(growth, level));
}

export function getMixDef(main: ClassId, sub: ClassId | null) {
  if (!sub) return null;
  return MIXES[`${main}_${sub}`] ?? null;
}
