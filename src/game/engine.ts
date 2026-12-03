import { sfx } from '../audio/sfx';
import { CLASSES, ESSENCES } from '../sim/classes';
import { rollGear } from '../sim/gear';
import { InRunUpgrades, computeTowerStats, getMixDef } from '../sim/stats';
import { ComputedTowerStats, GearItem, SaveData } from '../sim/types';

export type EnemyKind = 'basic' | 'fast' | 'boss';

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  color: string;
  hitFlash: number;
  slowTimer: number;
  stunTimer: number;
  cursed: boolean;
  vulnMult: number;
  cashValue: number;
}

interface Projectile {
  kind: 'arrow' | 'fireball' | 'shadow' | 'skel_bolt';
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  crit: boolean;
  color: string;
  radius: number;
  splashRadius: number;
  pierce: number;
  curse?: boolean;
  hitIds: Set<number>;
  life: number;
}

interface Skeleton {
  x: number;
  y: number;
  ranged: boolean;
  patrolAngle: number;
  atkTimer: number;
  life: number;
}

interface SlashArc {
  angle: number;
  spread: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface BeamEffect {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface RingWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface RunSnapshot {
  running: boolean;
  ended: boolean;
  wave: number;
  waveKills: number;
  waveTarget: number;
  hp: number;
  maxHp: number;
  shield: number;
  cash: number;
  kills: number;
  coinsEarned: number;
  xpEarned: number;
  sigCooldown: number;
  sigMaxCooldown: number;
  sigName: string;
  stats: ComputedTowerStats;
  inRun: InRunUpgrades;
}

export class TowerEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private save: SaveData;

  private width = 800;
  private height = 600;

  public speedMult = 1;
  private running = false;
  private ended = false;

  private wave = 1;
  private waveKills = 0;
  private waveTarget = 10;
  private spawnTimer = 0;
  private spawnedThisWave = 0;

  private hp = 175;
  private shield = 0;
  private cash = 25;
  private kills = 0;
  private attackTimer = 0;
  private castCount = 0;
  private sigTimer = 0;
  private t5Timer = 0;
  private secretTimer = 0;
  private shakeTimer = 0;
  private shakeMag = 0;

  private nextEnemyId = 1;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private skeletons: Skeleton[] = [];
  private slashes: SlashArc[] = [];
  private beams: BeamEffect[] = [];
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private rings: RingWave[] = [];

  public inRun: InRunUpgrades = { atk: 0, atkSpeed: 0, maxHp: 0, range: 0, cashMult: 0 };
  public stats: ComputedTowerStats;

  private onRunEndCallback?: (snap: RunSnapshot) => void;
  private onGearDropCallback?: (item: GearItem) => void;

  constructor(
    canvas: HTMLCanvasElement,
    save: SaveData,
    onRunEnd?: (snap: RunSnapshot) => void,
    onGearDrop?: (item: GearItem) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.save = save;
    this.onRunEndCallback = onRunEnd;
    this.onGearDropCallback = onGearDrop;
    this.stats = computeTowerStats(save, this.inRun);
    this.hp = this.stats.maxHp;
    this.resize();
  }

  public setSave(save: SaveData): void {
    this.save = save;
    this.recomputeStats(false);
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, rect?.width || 800);
    this.height = Math.max(300, rect?.height || 600);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public startRun(): void {
    this.inRun = { atk: 0, atkSpeed: 0, maxHp: 0, range: 0, cashMult: 0 };
    this.stats = computeTowerStats(this.save, this.inRun);
    this.hp = this.stats.maxHp;
    this.shield = 0;
    this.cash = 30;
    this.kills = 0;
    this.wave = 1;
    this.waveKills = 0;
    this.waveTarget = 10;
    this.spawnedThisWave = 0;
    this.spawnTimer = 0.4;
    this.attackTimer = 0;
    this.castCount = 0;
    this.sigTimer = 2.0;
    this.t5Timer = 4.0;
    this.secretTimer = 3.0;

    this.enemies = [];
    this.projectiles = [];
    this.skeletons = [];
    this.slashes = [];
    this.beams = [];
    this.particles = [];
    this.texts = [];
    this.rings = [];

    this.running = true;
    this.ended = false;
  }

  public recomputeStats(healDelta = true): void {
    const oldMax = this.stats.maxHp;
    this.stats = computeTowerStats(this.save, this.inRun);
    if (healDelta && this.stats.maxHp > oldMax) {
      this.hp = Math.min(this.stats.maxHp, this.hp + (this.stats.maxHp - oldMax));
    } else {
      this.hp = Math.min(this.stats.maxHp, this.hp);
    }
  }

  public tryBuyInRun(key: keyof InRunUpgrades, cost: number): boolean {
    if (!this.running || this.ended || this.cash < cost) return false;
    this.cash -= cost;
    this.inRun[key]++;
    this.recomputeStats(true);
    sfx.playClick();
    return true;
  }

  public getSnapshot(): RunSnapshot {
    const mix = getMixDef(this.save.mainClass, this.save.secondClass);
    const coinMult = 1 + this.save.workshop.coinMult * 0.15;
    const coinsEarned = Math.max(1, Math.round((this.wave * 6 + this.kills * 0.45) * coinMult));
    const xpEarned = Math.round(this.wave * 95 + this.kills * 6);

    return {
      running: this.running,
      ended: this.ended,
      wave: this.wave,
      waveKills: this.waveKills,
      waveTarget: this.waveTarget,
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.stats.maxHp,
      shield: Math.round(this.shield),
      cash: Math.floor(this.cash),
      kills: this.kills,
      coinsEarned,
      xpEarned,
      sigCooldown: Math.max(0, this.sigTimer),
      sigMaxCooldown: mix?.signature.cooldown ?? 0,
      sigName: mix?.signature.name ?? 'Mastery Passive',
      stats: this.stats,
      inRun: { ...this.inRun },
    };
  }

  public tick(rawDt: number): void {
    const clampedRaw = Math.min(0.05, rawDt);
    let remaining = clampedRaw * (this.running ? this.speedMult : 1);

    if (this.shakeTimer > 0) this.shakeTimer -= clampedRaw;

    if (this.running && !this.ended) {
      const maxStep = 0.04;
      while (remaining > 0 && this.running && !this.ended) {
        const dt = Math.min(maxStep, remaining);
        remaining -= dt;
        this.updateSpawner(dt);
        this.updateTowerAttack(dt);
        this.updateSignature(dt);
        this.updateTreeT5Procs(dt);
        this.updateSecretArtTimer(dt);
        this.updateSkeletons(dt);
        this.updateProjectiles(dt);
        this.updateEnemies(dt);
      }
    }

    this.updateVisualEffects(clampedRaw);
    this.render();
  }

  private updateSpawner(dt: number): void {
    if (this.spawnedThisWave >= this.waveTarget) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const interval = Math.max(0.22, 1.05 - this.wave * 0.035);
    this.spawnTimer = interval;
    this.spawnedThisWave++;

    const isBossWave = this.wave % 5 === 0 && this.spawnedThisWave === this.waveTarget;
    const kind: EnemyKind = isBossWave ? 'boss' : Math.random() < 0.25 ? 'fast' : 'basic';
    this.spawnEnemy(kind);
  }

  private spawnEnemy(kind: EnemyKind): void {
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = Math.max(this.width, this.height) * 0.56 + 30;
    const x = Math.cos(angle) * spawnDist;
    const y = Math.sin(angle) * spawnDist;

    const scale = Math.pow(1.16, this.wave - 1);
    let hp = 26 * scale;
    let speed = 44 + Math.min(30, this.wave * 1.4);
    let damage = 14 * Math.pow(1.12, this.wave - 1);
    let radius = 12;
    let color = '#ff6b6b';
    let cashValue = 4 + Math.floor(this.wave * 0.8);

    if (kind === 'fast') {
      hp *= 0.6;
      speed *= 1.55;
      damage *= 0.75;
      radius = 9;
      color = '#ffd166';
      cashValue = Math.round(cashValue * 0.9);
    } else if (kind === 'boss') {
      hp *= 5.2;
      speed *= 0.62;
      damage *= 2.4;
      radius = 22;
      color = '#ff3b8d';
      cashValue *= 6;
    }

    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x,
      y,
      hp,
      maxHp: hp,
      speed,
      damage,
      radius,
      color,
      hitFlash: 0,
      slowTimer: 0,
      stunTimer: 0,
      cursed: false,
      vulnMult: 1,
      cashValue,
    });
  }

  private updateTowerAttack(dt: number): void {
    this.attackTimer -= dt;
    if (this.attackTimer > 0) return;

    const target = this.findNearestEnemy(this.stats.rangePx);
    if (!target) return;

    this.attackTimer = 1 / this.stats.atkSpeed;
    this.castCount++;
    this.triggerSecretArtOnAttack(target);
    const mainDef = CLASSES[this.save.mainClass];
    const basic = this.stats.basicAttack;
    sfx.playShoot(mainDef.attack);

    const aimAngle = Math.atan2(target.y, target.x);

    // 1. WARRIOR ATTACKS (Directional arcs, piercing thrust, stunning bash)
    if (mainDef.attack === 'arc') {
      if (basic === 'thrust') {
        const endX = Math.cos(aimAngle) * this.stats.rangePx;
        const endY = Math.sin(aimAngle) * this.stats.rangePx;
        this.beams.push({ points: [{ x: 0, y: 0 }, { x: endX, y: endY }], color: mainDef.color, width: 7, life: 0.16, maxLife: 0.16 });
        for (const e of this.enemies) {
          const dist = Math.hypot(e.x, e.y);
          if (dist > this.stats.rangePx + e.radius) continue;
          const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(e.y, e.x) - aimAngle), Math.cos(Math.atan2(e.y, e.x) - aimAngle)));
          if (diff <= 0.35) {
            const { dmg, isCrit } = this.rollDamage(1.0, e.kind === 'boss');
            this.damageEnemy(e, dmg, isCrit);
          }
        }
      } else if (basic === 'bash') {
        const spread = Math.PI; // 180 deg front arc
        this.slashes.push({ angle: aimAngle, spread, radius: this.stats.rangePx, color: '#fbbf24', life: 0.22, maxLife: 0.22 });
        const inRange = this.enemies.filter((e) => {
          if (Math.hypot(e.x, e.y) > this.stats.rangePx + e.radius) return false;
          const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(e.y, e.x) - aimAngle), Math.cos(Math.atan2(e.y, e.x) - aimAngle)));
          return diff <= spread * 0.52;
        });
        for (const e of inRange) {
          const { dmg, isCrit } = this.rollDamage(0.85, e.kind === 'boss');
          this.damageEnemy(e, dmg, isCrit);
          e.stunTimer = Math.max(e.stunTimer, e.kind === 'boss' ? 0.12 : 0.25);
          const dist = Math.max(1, Math.hypot(e.x, e.y));
          e.x += (e.x / dist) * 8;
          e.y += (e.y / dist) * 8;
        }
      } else {
        // Slash / Flurry: directional crescent arc scaled by Wide Cleave + optional Sword Wave projectiles!
        const spread = (this.stats.warriorArcDeg * Math.PI) / 180;
        this.slashes.push({ angle: aimAngle, spread, radius: this.stats.rangePx, color: mainDef.color, life: 0.18, maxLife: 0.18 });
        const inArc = this.enemies
          .filter((e) => {
            if (Math.hypot(e.x, e.y) > this.stats.rangePx + e.radius) return false;
            if (this.stats.warriorArcDeg >= 355) return true;
            const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(e.y, e.x) - aimAngle), Math.cos(Math.atan2(e.y, e.x) - aimAngle)));
            return diff <= spread * 0.55;
          })
          .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
        for (let i = 0; i < inArc.length; i++) {
          const e = inArc[i];
          const { dmg, isCrit } = this.rollDamage(i === 0 ? 1.0 : 0.65, e.kind === 'boss');
          this.damageEnemy(e, dmg, isCrit);
          const dist = Math.max(1, Math.hypot(e.x, e.y));
          e.x += (e.x / dist) * 6;
          e.y += (e.y / dist) * 6;
        }
        for (let w = 0; w < this.stats.warriorWaves; w++) {
          const wa = aimAngle + (w - (this.stats.warriorWaves - 1) * 0.5) * 0.22;
          const { dmg, isCrit } = this.rollDamage(0.85, target.kind === 'boss');
          this.projectiles.push({
            kind: 'arrow',
            x: Math.cos(wa) * 20, y: Math.sin(wa) * 20,
            vx: Math.cos(wa) * 560, vy: Math.sin(wa) * 560,
            damage: dmg, crit: isCrit, color: '#ff8a65', radius: 7, splashRadius: 0, pierce: 5, hitIds: new Set<number>(), life: 1.1,
          });
        }
      }
      return;
    }

    // 2. ARCHER ATTACKS (Streaking arrows, power rail, Multishot + Split Arrow fan)
    if (mainDef.attack === 'arrow') {
      const pierce = (basic === 'power_shot' ? 2 : 1) + this.stats.archerPierceBonus;
      const baseCount = (basic === 'split_arrow' ? 3 : 1) + this.stats.archerExtraArrows;
      const angles: number[] = [];
      for (let i = 0; i < baseCount; i++) {
        angles.push(aimAngle + (i - (baseCount - 1) * 0.5) * 0.18);
      }
      for (let i = 0; i < angles.length; i++) {
        const a = angles[i];
        const isCenter = i === Math.floor(angles.length / 2);
        const mult = basic === 'split_arrow' && !isCenter ? 0.5 : 1.0;
        const { dmg, isCrit } = this.rollDamage(mult, target.kind === 'boss');
        const speed = basic === 'power_shot' ? 880 : 700;
        this.projectiles.push({
          kind: 'arrow',
          x: Math.cos(a) * 20,
          y: Math.sin(a) * 20,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          damage: dmg,
          crit: isCrit,
          color: basic === 'power_shot' ? '#ffd166' : mainDef.color,
          radius: basic === 'power_shot' ? 6 : 4,
          splashRadius: this.stats.archerExplosiveRadius,
          pierce,
          hitIds: new Set<number>(),
          life: 1.4,
        });
      }
      return;
    }

    // 3. MAGE ATTACKS (Fireball splash, Chain Lightning arc, Split Spell)
    if (mainDef.attack === 'fireball') {
      if (basic === 'chain_lightning') {
        const pts: { x: number; y: number }[] = [{ x: 0, y: 0 }];
        const hit = new Set<number>();
        let cur: Enemy | null = target;
        for (let jump = 0; jump < this.stats.mageChainJumps && cur; jump++) {
          hit.add(cur.id);
          pts.push({ x: cur.x, y: cur.y });
          const { dmg, isCrit } = this.rollDamage(jump === 0 ? 1.0 : 0.78, cur.kind === 'boss');
          this.damageEnemy(cur, dmg, isCrit);
          if (this.stats.mageSlowSec > 0) cur.slowTimer = Math.max(cur.slowTimer, this.stats.mageSlowSec);
          let next: Enemy | null = null;
          let bestD = 160 * this.stats.areaMult;
          for (const cand of this.enemies) {
            if (hit.has(cand.id)) continue;
            const d = Math.hypot(cand.x - cur.x, cand.y - cur.y);
            if (d < bestD) { bestD = d; next = cand; }
          }
          cur = next;
        }
        this.beams.push({ points: pts, color: '#38bdf8', width: 3.5, life: 0.16, maxLife: 0.16 });
        if (this.castCount % 2 === 0) {
          this.shield = Math.min(this.stats.maxHp * this.stats.mageShieldCapPct, this.shield + this.stats.maxHp * 0.03);
        }
        return;
      }

      if (basic === 'split_spell') {
        const sorted = [...this.enemies]
          .filter((e) => Math.hypot(e.x, e.y) <= this.stats.rangePx + e.radius)
          .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
          .slice(0, 3 + this.stats.mageSplitBolts);
        for (const t of sorted) {
          const a = Math.atan2(t.y, t.x);
          const { dmg, isCrit } = this.rollDamage(1.0, t.kind === 'boss');
          this.projectiles.push({
            kind: 'fireball',
            x: Math.cos(a) * 18,
            y: Math.sin(a) * 18,
            vx: Math.cos(a) * 520,
            vy: Math.sin(a) * 520,
            damage: dmg,
            crit: isCrit,
            color: '#60a5fa',
            radius: 6,
            splashRadius: 36 * this.stats.areaMult,
            pierce: 0,
            hitIds: new Set<number>(),
            life: 1.4,
          });
        }
        return;
      }

      let color = mainDef.color;
      let splash = 80 * this.stats.areaMult;
      if (this.castCount % 2 === 0) {
        color = '#fbbf24';
        splash *= 1.35;
        this.shield = Math.min(this.stats.maxHp * this.stats.mageShieldCapPct, this.shield + this.stats.maxHp * 0.03);
      }
      const { dmg, isCrit } = this.rollDamage(1.0, target.kind === 'boss');
      this.projectiles.push({
        kind: 'fireball',
        x: Math.cos(aimAngle) * 20,
        y: Math.sin(aimAngle) * 20,
        vx: Math.cos(aimAngle) * 480,
        vy: Math.sin(aimAngle) * 480,
        damage: dmg,
        crit: isCrit,
        color,
        radius: basic === 'charged' ? 10 : 7,
        splashRadius: splash,
        pierce: 0,
        hitIds: new Set<number>(),
        life: 1.4,
      });
      return;
    }

    // 4. NECROMANCER ATTACKS (Soul Drain beam, Cursed Bolt, Summoner Mode, Shadow Bolt)
    if (basic === 'soul_drain') {
      this.beams.push({ points: [{ x: 0, y: 0 }, { x: target.x, y: target.y }], color: '#c084fc', width: 4, life: 0.15, maxLife: 0.15 });
      const { dmg, isCrit } = this.rollDamage(1.0, target.kind === 'boss');
      this.damageEnemy(target, dmg, isCrit);
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.005);
    } else {
      const { dmg, isCrit } = this.rollDamage(1.0, target.kind === 'boss');
      this.projectiles.push({
        kind: 'shadow',
        x: Math.cos(aimAngle) * 20,
        y: Math.sin(aimAngle) * 20,
        vx: Math.cos(aimAngle) * 510,
        vy: Math.sin(aimAngle) * 510,
        damage: dmg,
        crit: isCrit,
        color: basic === 'cursed_bolt' ? '#e879f9' : mainDef.color,
        radius: 6,
        splashRadius: basic === 'shadow_bolt' ? 36 * this.stats.areaMult : 0,
        pierce: 0,
        curse: basic === 'cursed_bolt',
        hitIds: new Set<number>(),
        life: 1.4,
      });

      if (basic === 'raise_skeleton' && this.skeletons.length < this.stats.undeadCap + 2) {
        this.spawnSkeleton(aimAngle + (Math.random() - 0.5) * 0.8);
      }
    }
  }

  private updateSignature(dt: number): void {
    const mix = getMixDef(this.save.mainClass, this.save.secondClass);
    if (!mix) return;

    this.sigTimer -= dt;
    if (this.sigTimer > 0 || this.enemies.length === 0) return;

    this.sigTimer = mix.signature.cooldown;
    sfx.playSignature();

    const sigColor = CLASSES[mix.sub].color;
    this.rings.push({ x: 0, y: 0, radius: 18, maxRadius: this.stats.rangePx * 1.1, color: sigColor, life: 0.4, maxLife: 0.4 });
    this.spawnFloatingText(0, -42, `${mix.signature.name.toUpperCase()}!`, sigColor);

    if (mix.signature.id === 'holy_light') {
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.3);
    }

    if (mix.signature.id === 'bone_army' || mix.signature.id === 'raise_legion') {
      const count = mix.signature.id === 'raise_legion' ? 5 : 4;
      for (let i = 0; i < count; i++) this.spawnSkeleton((Math.PI * 2 * i) / count);
    } else if (mix.signature.id === 'snipe' || mix.signature.id === 'bone_spear') {
      const target = this.findNearestEnemy(this.stats.rangePx * 1.5);
      if (target) {
        const { dmg } = this.rollDamage(mix.signature.power, target.kind === 'boss', true);
        const dist = Math.max(1, Math.hypot(target.x, target.y));
        this.projectiles.push({
          kind: 'arrow',
          x: 0,
          y: 0,
          vx: (target.x / dist) * 900,
          vy: (target.y / dist) * 900,
          damage: dmg,
          crit: true,
          color: sigColor,
          radius: 8,
          splashRadius: 0,
          pierce: 10,
          hitIds: new Set<number>(),
          life: 1.2,
        });
      }
    } else {
      const sorted = [...this.enemies].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
      for (const t of sorted.slice(0, 6)) {
        const { dmg, isCrit } = this.rollDamage(mix.signature.power, t.kind === 'boss');
        this.damageEnemy(t, dmg, isCrit);
        if (mix.signature.id === 'enchanted_field' || mix.signature.id === 'death_nova' || mix.signature.id === 'soul_storm') {
          t.slowTimer = 3.0;
        }
        if (mix.signature.id === 'mark_prey') t.vulnMult = 1.5;
      }
    }

    if (this.save.thirdClass) {
      const ess = ESSENCES[this.save.thirdClass];
      this.spawnFloatingText(0, -64, `Echo: ${ess.echo.name}`, ess.color);
      if (ess.id === 'necro') {
        this.spawnSkeleton(Math.random() * Math.PI * 2);
        this.spawnSkeleton(Math.random() * Math.PI * 2);
      } else {
        for (const t of [...this.enemies].slice(0, 4)) {
          const { dmg, isCrit } = this.rollDamage(ess.echo.power, t.kind === 'boss');
          this.damageEnemy(t, dmg, isCrit);
        }
      }
    }
  }

  private triggerSecretArtOnAttack(target: Enemy): void {
    const art = this.stats.secretArt;
    if (!art || art.rank <= 0) return;
    const scale = 0.6 + art.rank * 0.4; // rank 1/2/3 -> 1.0 / 1.4 / 1.8

    if (art.id === 'elemental_slash' && this.castCount % 3 === 0) {
      this.slashes.push({ angle: Math.atan2(target.y, target.x), spread: Math.PI, radius: this.stats.rangePx, color: '#38bdf8', life: 0.2, maxLife: 0.2 });
      for (const e of this.enemies.slice(0, 4)) this.damageEnemy(e, this.stats.atk * 1.5 * scale, false);
    } else if (art.id === 'twin_whirl' && this.castCount % 4 === 0) {
      this.rings.push({ x: 0, y: 0, radius: 18, maxRadius: this.stats.rangePx, color: '#ff5c5c', life: 0.22, maxLife: 0.22 });
      for (const e of this.enemies) if (Math.hypot(e.x, e.y) <= this.stats.rangePx + e.radius) this.damageEnemy(e, this.stats.atk * 1.2 * scale, false);
    } else if (art.id === 'deadly_pursuit' && this.castCount % 4 === 0) {
      this.damageEnemy(target, this.stats.atk * 1.6 * scale * this.stats.critDmg, true);
    } else if (art.id === 'arcane_resonance' && this.castCount % 4 === 0) {
      this.rings.push({ x: target.x, y: target.y, radius: 8, maxRadius: 75, color: '#38bdf8', life: 0.2, maxLife: 0.2 });
      for (const e of this.enemies.slice(0, 3)) this.damageEnemy(e, this.stats.atk * 1.6 * scale, false);
    } else if (art.id === 'bone_volley' && this.castCount % 4 === 0) {
      const a0 = Math.atan2(target.y, target.x);
      for (let i = -2; i <= 2; i++) {
        const a = a0 + i * 0.16;
        this.projectiles.push({
          kind: 'arrow', x: 0, y: 0, vx: Math.cos(a) * 650, vy: Math.sin(a) * 650,
          damage: this.stats.atk * 0.9 * scale, crit: false, color: '#c084fc', radius: 4, splashRadius: 0, pierce: 1, hitIds: new Set<number>(), life: 1.0,
        });
      }
    } else if ((art.id === 'sky_lance' || art.id === 'death_mark' || art.id === 'hawk_strike') && this.castCount % 5 === 0) {
      if (art.id === 'sky_lance') {
        const a = Math.atan2(target.y, target.x);
        this.beams.push({ points: [{ x: 0, y: 0 }, { x: Math.cos(a) * 340, y: Math.sin(a) * 340 }], color: '#4de88a', width: 6, life: 0.18, maxLife: 0.18 });
        this.damageEnemy(target, this.stats.atk * 2.5 * scale, true);
      } else if (art.id === 'death_mark') {
        this.rings.push({ x: target.x, y: target.y, radius: 8, maxRadius: 80, color: '#c084fc', life: 0.22, maxLife: 0.22 });
        for (const e of this.enemies.slice(0, 4)) {
          this.damageEnemy(e, this.stats.atk * 1.8 * scale, false);
          this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.005);
        }
      } else {
        for (const e of this.enemies.slice(0, 3)) this.damageEnemy(e, this.stats.atk * 1.3 * scale, false);
      }
    }
  }

  private updateSecretArtTimer(dt: number): void {
    const art = this.stats.secretArt;
    if (!art || art.rank <= 0 || this.enemies.length === 0) return;
    const intervals: Record<string, number> = {
      judgement: 5, elemental_circle: 6, starfall: 5, grave_frost: 6,
      bone_rush: 8, soul_pyre: 6, tide_of_dead: 9,
    };
    const interval = intervals[art.id];
    if (!interval) return;

    this.secretTimer -= dt;
    if (this.secretTimer > 0) return;
    this.secretTimer = interval;

    const scale = 0.6 + art.rank * 0.4;
    this.spawnFloatingText(0, -68, art.name, '#ffd166');

    if (art.id === 'judgement') {
      const strong = [...this.enemies].sort((a, b) => b.hp - a.hp)[0];
      if (strong) {
        this.rings.push({ x: strong.x, y: strong.y, radius: 8, maxRadius: 65, color: '#ffd166', life: 0.25, maxLife: 0.25 });
        this.damageEnemy(strong, this.stats.atk * 3.0 * scale, true);
        this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.03);
      }
    } else if (art.id === 'elemental_circle') {
      this.rings.push({ x: 0, y: 0, radius: 20, maxRadius: this.stats.rangePx, color: '#38bdf8', life: 0.3, maxLife: 0.3 });
      for (const e of this.enemies.slice(0, 6)) this.damageEnemy(e, this.stats.atk * 1.4 * scale, false);
    } else if (art.id === 'starfall') {
      for (const e of this.enemies.slice(0, 3)) {
        this.rings.push({ x: e.x, y: e.y, radius: 6, maxRadius: 50, color: '#ffd166', life: 0.2, maxLife: 0.2 });
        this.damageEnemy(e, this.stats.atk * 1.8 * scale, false);
      }
    } else if (art.id === 'grave_frost') {
      this.rings.push({ x: 0, y: 0, radius: 20, maxRadius: this.stats.rangePx, color: '#38bdf8', life: 0.28, maxLife: 0.28 });
      for (const e of this.enemies.slice(0, 6)) {
        this.damageEnemy(e, this.stats.atk * 2.2 * scale, false);
        e.slowTimer = Math.max(e.slowTimer, 2.5);
      }
    } else if (art.id === 'bone_rush') {
      this.rings.push({ x: 0, y: 0, radius: 18, maxRadius: 120, color: '#c084fc', life: 0.24, maxLife: 0.24 });
      for (const e of this.enemies.slice(0, 4)) this.damageEnemy(e, this.stats.atk * 1.5 * scale, false);
      this.spawnSkeleton(Math.random() * Math.PI * 2);
      this.spawnSkeleton(Math.random() * Math.PI * 2);
    } else if (art.id === 'soul_pyre') {
      for (const e of [...this.enemies].sort((a, b) => b.hp - a.hp).slice(0, 4)) {
        this.rings.push({ x: e.x, y: e.y, radius: 6, maxRadius: 55, color: '#c084fc', life: 0.24, maxLife: 0.24 });
        this.damageEnemy(e, this.stats.atk * 2.0 * scale, false);
      }
    } else if (art.id === 'tide_of_dead') {
      for (const e of this.enemies.slice(0, 3)) this.spawnSkeleton(0, e.x, e.y);
    }
  }

  private updateTreeT5Procs(dt: number): void {
    if (this.enemies.length === 0) return;
    this.t5Timer -= dt;
    if (this.t5Timer > 0) return;

    if (this.stats.warriorWhirlwind) {
      this.t5Timer = 4.5;
      this.rings.push({ x: 0, y: 0, radius: 22, maxRadius: this.stats.rangePx * 1.15, color: '#ff5c5c', life: 0.3, maxLife: 0.3 });
      this.spawnFloatingText(0, -56, 'WHIRLWIND!', '#ff5c5c');
      for (const e of this.enemies) {
        if (Math.hypot(e.x, e.y) <= this.stats.rangePx * 1.15 + e.radius) {
          const { dmg, isCrit } = this.rollDamage(1.8, e.kind === 'boss');
          this.damageEnemy(e, dmg, isCrit);
        }
      }
    } else if (this.stats.archerSkyfall) {
      this.t5Timer = 7.0;
      this.spawnFloatingText(0, -56, 'SKYFALL!', '#4de88a');
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        const { dmg, isCrit } = this.rollDamage(1.5, false);
        this.projectiles.push({
          kind: 'arrow', x: 0, y: 0, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760,
          damage: dmg, crit: isCrit, color: '#4de88a', radius: 5, splashRadius: 0, pierce: 3, hitIds: new Set<number>(), life: 1.2,
        });
      }
    } else if (this.stats.mageCataclysm) {
      this.t5Timer = 9.0;
      this.spawnFloatingText(0, -56, 'CATACLYSM!', '#38bdf8');
      for (const e of [...this.enemies].slice(0, 6)) {
        this.rings.push({ x: e.x, y: e.y, radius: 8, maxRadius: 72, color: '#38bdf8', life: 0.25, maxLife: 0.25 });
        const { dmg, isCrit } = this.rollDamage(3.5, e.kind === 'boss');
        this.damageEnemy(e, dmg, isCrit);
      }
    } else if (this.stats.necroLordOfDeath) {
      this.t5Timer = 5.0;
      this.spawnSkeleton(Math.random() * Math.PI * 2);
      this.spawnSkeleton(Math.random() * Math.PI * 2);
    } else {
      this.t5Timer = 3.0;
    }
  }

  private spawnSkeleton(angle: number, spawnX?: number, spawnY?: number): void {
    if (this.skeletons.length >= Math.max(2, this.stats.undeadCap + 4)) return;
    this.skeletons.push({
      x: spawnX ?? Math.cos(angle) * 42,
      y: spawnY ?? Math.sin(angle) * 42,
      ranged: Math.random() < this.stats.necroRangedChance,
      patrolAngle: angle,
      atkTimer: 0.15,
      life: 16,
    });
  }

  private updateSkeletons(dt: number): void {
    for (let i = this.skeletons.length - 1; i >= 0; i--) {
      const s = this.skeletons[i];
      s.life -= dt;
      s.atkTimer -= dt;
      if (s.life <= 0) {
        if (this.stats.necroExplodeMult > 0) {
          this.rings.push({ x: s.x, y: s.y, radius: 6, maxRadius: 56, color: '#c084fc', life: 0.2, maxLife: 0.2 });
          for (const e of this.enemies) {
            if (Math.hypot(e.x - s.x, e.y - s.y) <= 56 + e.radius) {
              this.damageEnemy(e, this.stats.atk * this.stats.necroExplodeMult, false);
            }
          }
        }
        this.skeletons.splice(i, 1);
        continue;
      }

      let target: Enemy | null = null;
      let bestDist = Infinity;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - s.x, e.y - s.y);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }

      if (!target) {
        s.patrolAngle += dt * 1.4;
        const px = Math.cos(s.patrolAngle) * 58;
        const py = Math.sin(s.patrolAngle) * 58;
        s.x += (px - s.x) * Math.min(1, dt * 5);
        s.y += (py - s.y) * Math.min(1, dt * 5);
        continue;
      }

      const dx = target.x - s.x;
      const dy = target.y - s.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const engageRange = s.ranged ? 145 : target.radius + 14;

      if (dist > engageRange) {
        const moveSpeed = (s.ranged ? 120 : 175) * this.stats.necroUndeadSpeedMult;
        s.x += (dx / dist) * moveSpeed * dt;
        s.y += (dy / dist) * moveSpeed * dt;
      } else if (s.atkTimer <= 0) {
        if (s.ranged) {
          s.atkTimer = 0.72 / this.stats.necroUndeadSpeedMult;
          this.projectiles.push({
            kind: 'skel_bolt',
            x: s.x,
            y: s.y,
            vx: (dx / dist) * 440,
            vy: (dy / dist) * 440,
            damage: this.stats.atk * 0.85 * this.stats.undeadPower,
            crit: false,
            color: '#e879f9',
            radius: 3.5,
            splashRadius: 0,
            pierce: 0,
            hitIds: new Set<number>(),
            life: 0.9,
          });
        } else {
          s.atkTimer = 0.55 / this.stats.necroUndeadSpeedMult;
          const dmg = this.stats.atk * 1.05 * this.stats.undeadPower;
          this.damageEnemy(target, dmg, false);
          this.spawnParticles(target.x, target.y, '#c084fc', 4);
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      for (const e of this.enemies) {
        if (p.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius) {
          p.hitIds.add(e.id);
          if (p.curse) {
            e.cursed = true;
            e.vulnMult = Math.max(e.vulnMult, 1.45);
          }

          if (p.splashRadius > 0) {
            this.rings.push({ x: p.x, y: p.y, radius: 6, maxRadius: p.splashRadius, color: p.color, life: 0.16, maxLife: 0.16 });
            for (const other of this.enemies) {
              if (Math.hypot(other.x - p.x, other.y - p.y) <= p.splashRadius + other.radius) {
                this.damageEnemy(other, p.damage, p.crit);
                if (this.stats.mageSlowSec > 0 && p.kind === 'fireball') {
                  other.slowTimer = Math.max(other.slowTimer, this.stats.mageSlowSec);
                }
              }
            }
            if (p.kind === 'fireball' && this.stats.mageSplitBolts > 0 && p.radius >= 6) {
              for (let s = 0; s < this.stats.mageSplitBolts; s++) {
                const sa = Math.random() * Math.PI * 2;
                this.projectiles.push({
                  kind: 'fireball', x: p.x, y: p.y, vx: Math.cos(sa) * 380, vy: Math.sin(sa) * 380,
                  damage: p.damage * 0.45, crit: false, color: '#fbbf24', radius: 4, splashRadius: 24, pierce: 0, hitIds: new Set<number>([e.id]), life: 0.45,
                });
              }
            }
          } else {
            this.damageEnemy(e, p.damage, p.crit);
            if (this.stats.mageSlowSec > 0 && p.kind === 'fireball') {
              e.slowTimer = Math.max(e.slowTimer, this.stats.mageSlowSec);
            }
          }

          if (p.pierce <= 0) {
            this.projectiles.splice(i, 1);
            break;
          }
          p.pierce--;
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.stunTimer > 0) e.stunTimer -= dt;

      if (e.hp <= 0) {
        this.onEnemyKilled(e);
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.stunTimer > 0) continue;

      const dist = Math.hypot(e.x, e.y);
      const spd = e.speed * (e.slowTimer > 0 ? 0.5 : 1);
      if (dist > 26 + e.radius) {
        e.x -= (e.x / dist) * spd * dt;
        e.y -= (e.y / dist) * spd * dt;
      } else {
        this.onTowerHit(e);
        this.enemies.splice(i, 1);
      }
    }

    if (this.spawnedThisWave >= this.waveTarget && this.enemies.length === 0) {
      this.wave++;
      this.waveKills = 0;
      this.spawnedThisWave = 0;
      this.waveTarget = 10 + this.wave * 2;
      const bonus = Math.round((12 + this.wave * 3) * this.stats.cashMult);
      this.cash += bonus;
      this.spawnFloatingText(0, -52, `WAVE ${this.wave}! +$${bonus}`, '#ffd166');
      sfx.playWaveClear();
    }
  }

  private onTowerHit(e: Enemy): void {
    if (Math.random() < this.stats.evasion) {
      this.spawnFloatingText(0, -28, 'EVADE', '#4de88a');
      return;
    }

    let dmg = e.damage;
    if (e.kind === 'boss') dmg *= 1 - this.stats.bossGuard;
    dmg *= 100 / (100 + this.stats.def);

    const capped = Math.min(dmg, this.stats.maxHp * this.stats.hitCap);
    let remaining = capped;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }

    this.hp -= remaining;
    this.shakeTimer = 0.16;
    this.shakeMag = e.kind === 'boss' ? 9 : 4.5;
    this.spawnParticles(0, 0, '#ff5c5c', 8);

    if (this.stats.thornsPct > 0) {
      const thornDmg = this.stats.atk * this.stats.thornsPct;
      this.rings.push({ x: 0, y: 0, radius: 18, maxRadius: 95, color: '#ff8a65', life: 0.18, maxLife: 0.18 });
      for (const other of this.enemies) {
        if (other.id !== e.id && Math.hypot(other.x, other.y) <= 95 + other.radius) {
          this.damageEnemy(other, thornDmg, false);
        }
      }
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.running = false;
      this.ended = true;
      sfx.playCrash();
      this.onRunEndCallback?.(this.getSnapshot());
    }
  }

  private onEnemyKilled(e: Enemy): void {
    this.kills++;
    this.waveKills++;
    const cashGain = Math.max(1, Math.round(e.cashValue * this.stats.cashMult));
    this.cash += cashGain;
    sfx.playKill();

    this.spawnParticles(e.x, e.y, e.color, e.kind === 'boss' ? 20 : 8);
    this.spawnFloatingText(e.x, e.y - 10, `+$${cashGain}`, '#ffd166');

    if (e.kind === 'boss') {
      const drop = rollGear(this.wave);
      this.onGearDropCallback?.(drop);
      this.spawnFloatingText(e.x, e.y - 28, `DROP: ${drop.name}!`, '#38bdf8');
    }

    if (this.save.mainClass === 'warrior') {
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * this.stats.warriorKillHealPct);
    }

    if (this.save.mainClass === 'necro' && this.skeletons.length < this.stats.undeadCap && Math.random() < 0.4) {
      // Rise right where the enemy died!
      this.spawnSkeleton(Math.atan2(e.y, e.x), e.x, e.y);
    }

    if (this.stats.secretArt?.id === 'ghost_arrow' && this.enemies.length > 0) {
      const next = this.enemies.find((cand) => cand.id !== e.id && cand.hp > 0);
      if (next) {
        const a = Math.atan2(next.y - e.y, next.x - e.x);
        const scale = 0.6 + this.stats.secretArt.rank * 0.4;
        this.projectiles.push({
          kind: 'arrow', x: e.x, y: e.y, vx: Math.cos(a) * 650, vy: Math.sin(a) * 650,
          damage: this.stats.atk * 1.5 * scale, crit: false, color: '#c084fc', radius: 5, splashRadius: 0, pierce: 0, hitIds: new Set<number>([e.id]), life: 0.8,
        });
      }
    }
  }

  private rollDamage(mult: number, isBoss: boolean, forceCrit = false): { dmg: number; isCrit: boolean } {
    let dmg = this.stats.atk * mult;
    if (isBoss) dmg *= this.stats.bossDmgMult;
    const isCrit = forceCrit || Math.random() < this.stats.crit;
    if (isCrit) dmg *= this.stats.critDmg;
    return { dmg, isCrit };
  }

  private damageEnemy(e: Enemy, amount: number, isCrit: boolean): void {
    const finalDmg = amount * e.vulnMult;
    e.hp -= finalDmg;
    e.hitFlash = 0.08;
    sfx.playHit(isCrit);
    this.spawnFloatingText(
      e.x + (Math.random() - 0.5) * 14,
      e.y - e.radius,
      `${Math.round(finalDmg)}${isCrit ? '!' : ''}`,
      isCrit ? '#ffd166' : '#f8fafc'
    );
  }

  private findNearestEnemy(maxDist: number): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x, e.y) - e.radius;
      if (d <= bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
        size: 2.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    if (this.texts.length > 48) this.texts.shift();
    this.texts.push({ x, y, text, color, life: 0.65, maxLife: 0.65 });
  }

  private updateVisualEffects(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.y -= 28 * dt;
      t.life -= dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt;
      if (this.rings[i].life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0b0f1a';
    ctx.fillRect(0, 0, this.width, this.height);

    const cx = this.width * 0.5 + (this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeMag : 0);
    const cy = this.height * 0.5 + (this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeMag : 0);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    const grid = 44;
    for (let x = cx % grid; x < this.width; x += grid) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.height); ctx.stroke();
    }
    for (let y = cy % grid; y < this.height; y += grid) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.width, y); ctx.stroke();
    }

    ctx.save();
    ctx.translate(cx, cy);

    const mainColor = CLASSES[this.save.mainClass].color;
    const subColor = this.save.secondClass ? CLASSES[this.save.secondClass].color : mainColor;

    // Range circle
    ctx.strokeStyle = mainColor;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, this.stats.rangePx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Warrior directional crescent slash arcs
    for (const s of this.slashes) {
      const t = 1 - s.life / s.maxLife;
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 8 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.65 + 0.35 * t), s.angle - s.spread * 0.5, s.angle + s.spread * 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Expanding wave / splash rings
    for (const r of this.rings) {
      const t = 1 - r.life / r.maxLife;
      const rad = r.radius + (r.maxRadius - r.radius) * t;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Beams (Thrust lance, Chain Lightning, Soul Drain)
    for (const b of this.beams) {
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.lineWidth = b.width;
      ctx.beginPath();
      for (let i = 0; i < b.points.length; i++) {
        const pt = b.points[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x + (b.points.length > 2 ? (Math.random() - 0.5) * 10 : 0), pt.y + (b.points.length > 2 ? (Math.random() - 0.5) * 10 : 0));
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Autonomous Undead Hunters (Diamonds = Melee, Cyan-Purple Triangles = Ranged)
    for (const s of this.skeletons) {
      ctx.fillStyle = s.ranged ? '#a855f7' : '#e2e8f0';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (s.ranged) {
        ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
      } else {
        ctx.moveTo(s.x, s.y - 7);
        ctx.lineTo(s.x + 6, s.y);
        ctx.lineTo(s.x, s.y + 7);
        ctx.lineTo(s.x - 6, s.y);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    }

    // Enemies
    for (const e of this.enemies) {
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
      ctx.beginPath();
      if (e.kind === 'fast') {
        const a = Math.atan2(-e.y, -e.x);
        ctx.moveTo(e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius);
        ctx.lineTo(e.x + Math.cos(a + 2.4) * e.radius, e.y + Math.sin(a + 2.4) * e.radius);
        ctx.lineTo(e.x + Math.cos(a - 2.4) * e.radius, e.y + Math.sin(a - 2.4) * e.radius);
        ctx.closePath();
      } else if (e.kind === 'boss') {
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI * 2 * k) / 6;
          const px = e.x + Math.cos(a) * e.radius;
          const py = e.y + Math.sin(a) * e.radius;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        ctx.rect(e.x - e.radius, e.y - e.radius, e.radius * 2, e.radius * 2);
      }
      ctx.fill();

      if (e.cursed) {
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (e.hp < e.maxHp) {
        const w = e.radius * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - w / 2, e.y - e.radius - 7, w, 3);
        ctx.fillStyle = '#4de88a';
        ctx.fillRect(e.x - w / 2, e.y - e.radius - 7, w * Math.max(0, e.hp / e.maxHp), 3);
      }
    }

    // Projectiles (Streaking Arrows vs Fireball/Shadow orbs)
    for (const p of this.projectiles) {
      if (p.kind === 'arrow') {
        const spd = Math.max(1, Math.hypot(p.vx, p.vy));
        const tx = p.x - (p.vx / spd) * 18;
        const ty = p.y - (p.vy / spd) * 18;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.radius * 0.75;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Particles
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Central Tower
    if (this.shield > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = subColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI * 2 * k) / 6 - Math.PI / 6;
      const px = Math.cos(a) * 23;
      const py = Math.sin(a) * 23;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#131b2e';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.fillStyle = t.color;
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }
}
