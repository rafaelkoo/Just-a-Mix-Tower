import { sfx } from '../audio/sfx';
import { CLASSES, ESSENCES } from '../sim/classes';
import { InRunUpgrades, computeTowerStats, getMixDef } from '../sim/stats';
import { ComputedTowerStats, SaveData } from '../sim/types';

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
  vulnMult: number;
  cashValue: number;
}

interface Projectile {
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
  hitIds: Set<number>;
  life: number;
}

interface Skeleton {
  angle: number;
  dist: number;
  hp: number;
  atkTimer: number;
  life: number;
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
  private shakeTimer = 0;
  private shakeMag = 0;

  private nextEnemyId = 1;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private skeletons: Skeleton[] = [];
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private rings: RingWave[] = [];

  public inRun: InRunUpgrades = { atk: 0, atkSpeed: 0, maxHp: 0, range: 0, cashMult: 0 };
  public stats: ComputedTowerStats;

  private onRunEndCallback?: (snap: RunSnapshot) => void;

  constructor(canvas: HTMLCanvasElement, save: SaveData, onRunEnd?: (snap: RunSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.save = save;
    this.onRunEndCallback = onRunEnd;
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

    this.enemies = [];
    this.projectiles = [];
    this.skeletons = [];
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
    const mainDef = CLASSES[this.save.mainClass];
    sfx.playShoot(mainDef.attack);

    if (mainDef.attack === 'arc') {
      // Warrior: 360° sword wave hitting all enemies in range (primary 100%, cleave 55%) + light knockback
      this.rings.push({
        radius: 24,
        maxRadius: this.stats.rangePx,
        color: mainDef.color,
        life: 0.22,
        maxLife: 0.22,
      });

      const inRange = this.enemies
        .filter((e) => Math.hypot(e.x, e.y) <= this.stats.rangePx + e.radius)
        .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
      for (let i = 0; i < inRange.length; i++) {
        const e = inRange[i];
        const cleaveMult = i === 0 ? 1.0 : 0.55;
        const { dmg, isCrit } = this.rollDamage(cleaveMult, e.kind === 'boss');
        this.damageEnemy(e, dmg, isCrit);
        const dist = Math.max(1, Math.hypot(e.x, e.y));
        e.x += (e.x / dist) * 5;
        e.y += (e.y / dist) * 5;
      }
    } else {
      const dx = target.x;
      const dy = target.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const speed = mainDef.attack === 'arrow' ? 680 : 480;
      const { dmg, isCrit } = this.rollDamage(1.0, target.kind === 'boss');

      let color = mainDef.color;
      let splash = mainDef.attack === 'fireball' ? 68 * this.stats.areaMult : 0;

      // Mage Elemental Sync every 2nd cast
      if (this.save.mainClass === 'mage' && this.castCount % 2 === 0) {
        color = '#fbbf24';
        splash *= 1.35;
        this.shield = Math.min(this.stats.maxHp * 0.15, this.shield + this.stats.maxHp * 0.03);
      }

      this.projectiles.push({
        x: (dx / dist) * 20,
        y: (dy / dist) * 20,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        damage: dmg,
        crit: isCrit,
        color,
        radius: mainDef.attack === 'fireball' ? 7 : 4.5,
        splashRadius: splash,
        pierce: mainDef.attack === 'arrow' ? 1 : 0,
        hitIds: new Set<number>(),
        life: 1.4,
      });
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
    this.rings.push({
      radius: 18,
      maxRadius: this.stats.rangePx * 1.1,
      color: sigColor,
      life: 0.4,
      maxLife: 0.4,
    });

    this.spawnFloatingText(0, -42, `${mix.signature.name.toUpperCase()}!`, sigColor);

    if (mix.signature.id === 'holy_light') {
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.3);
    }

    if (mix.signature.id === 'bone_army' || mix.signature.id === 'raise_legion') {
      const count = mix.signature.id === 'raise_legion' ? 5 : 4;
      for (let i = 0; i < count; i++) {
        this.spawnSkeleton((Math.PI * 2 * i) / count);
      }
    } else if (mix.signature.id === 'snipe' || mix.signature.id === 'bone_spear') {
      const target = this.findNearestEnemy(this.stats.rangePx * 1.5);
      if (target) {
        const { dmg } = this.rollDamage(mix.signature.power, target.kind === 'boss', true);
        const dist = Math.max(1, Math.hypot(target.x, target.y));
        this.projectiles.push({
          x: 0,
          y: 0,
          vx: (target.x / dist) * 860,
          vy: (target.y / dist) * 860,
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
      // AoE / multi-target signature burst
      const sorted = [...this.enemies].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
      const targets = sorted.slice(0, 6);
      for (const t of targets) {
        const { dmg, isCrit } = this.rollDamage(mix.signature.power, t.kind === 'boss');
        this.damageEnemy(t, dmg, isCrit);
        if (mix.signature.id === 'enchanted_field' || mix.signature.id === 'death_nova' || mix.signature.id === 'soul_storm') {
          t.slowTimer = 3.0;
        }
        if (mix.signature.id === 'mark_prey') {
          t.vulnMult = 1.5;
        }
      }
    }

    // Third-class Echo fires right after Signature!
    if (this.save.thirdClass) {
      const ess = ESSENCES[this.save.thirdClass];
      this.spawnFloatingText(0, -64, `Echo: ${ess.echo.name}`, ess.color);
      if (ess.id === 'necro') {
        this.spawnSkeleton(Math.random() * Math.PI * 2);
        this.spawnSkeleton(Math.random() * Math.PI * 2);
      } else {
        const targets = [...this.enemies].slice(0, 4);
        for (const t of targets) {
          const { dmg, isCrit } = this.rollDamage(ess.echo.power, t.kind === 'boss');
          this.damageEnemy(t, dmg, isCrit);
        }
      }
    }
  }

  private spawnSkeleton(angle: number): void {
    if (this.skeletons.length >= Math.max(2, this.stats.undeadCap + 4)) return;
    this.skeletons.push({
      angle,
      dist: 65 + Math.random() * 45,
      hp: 40,
      atkTimer: 0.2,
      life: 14,
    });
  }

  private updateSkeletons(dt: number): void {
    for (let i = this.skeletons.length - 1; i >= 0; i--) {
      const s = this.skeletons[i];
      s.angle += dt * 1.6;
      s.life -= dt;
      s.atkTimer -= dt;
      if (s.life <= 0) {
        this.skeletons.splice(i, 1);
        continue;
      }

      if (s.atkTimer <= 0 && this.enemies.length > 0) {
        const sx = Math.cos(s.angle) * s.dist;
        const sy = Math.sin(s.angle) * s.dist;
        let closest: Enemy | null = null;
        let minD = 95;
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - sx, e.y - sy);
          if (d < minD) {
            minD = d;
            closest = e;
          }
        }
        if (closest) {
          s.atkTimer = 0.7;
          const dmg = this.stats.atk * 0.85 * this.stats.undeadPower;
          this.damageEnemy(closest, dmg, false);
          this.spawnParticles(closest.x, closest.y, '#c084fc', 3);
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

      let removed = false;
      for (const e of this.enemies) {
        if (p.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius) {
          p.hitIds.add(e.id);
          if (p.splashRadius > 0) {
            this.rings.push({
              radius: 8,
              maxRadius: p.splashRadius,
              color: p.color,
              life: 0.16,
              maxLife: 0.16,
            });
            for (const other of this.enemies) {
              if (Math.hypot(other.x - p.x, other.y - p.y) <= p.splashRadius + other.radius) {
                this.damageEnemy(other, p.damage, p.crit);
              }
            }
          } else {
            this.damageEnemy(e, p.damage, p.crit);
          }

          if (p.pierce <= 0) {
            this.projectiles.splice(i, 1);
            removed = true;
            break;
          }
          p.pierce--;
        }
      }
      if (removed) continue;
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;

      if (e.hp <= 0) {
        this.onEnemyKilled(e);
        this.enemies.splice(i, 1);
        continue;
      }

      const dist = Math.hypot(e.x, e.y);
      const spd = e.speed * (e.slowTimer > 0 ? 0.5 : 1);
      if (dist > 26 + e.radius) {
        e.x -= (e.x / dist) * spd * dt;
        e.y -= (e.y / dist) * spd * dt;
      } else {
        // Enemy hits the Tower!
        this.onTowerHit(e);
        this.enemies.splice(i, 1);
      }
    }

    // Check wave completion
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

    // Hit cap: max % of maxHp per hit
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

    if (this.save.mainClass === 'warrior') {
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.0035);
    }

    if (this.save.mainClass === 'necro' && this.skeletons.length < this.stats.undeadCap && Math.random() < 0.35) {
      this.spawnSkeleton(Math.atan2(e.y, e.x));
    }
  }

  private rollDamage(mult: number, isBoss: boolean, forceCrit = false): { dmg: number; isCrit: boolean } {
    let dmg = this.stats.atk * mult;
    if (isBoss && this.save.mainClass === 'archer') dmg *= 1.4;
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
        x,
        y,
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
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0b0f1a';
    ctx.fillRect(0, 0, this.width, this.height);

    const cx = this.width * 0.5 + (this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeMag : 0);
    const cy = this.height * 0.5 + (this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeMag : 0);

    // Subtle neon grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    const grid = 44;
    for (let x = cx % grid; x < this.width; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = cy % grid; y < this.height; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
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

    // Expanding wave rings
    for (const r of this.rings) {
      const t = 1 - r.life / r.maxLife;
      const rad = r.radius + (r.maxRadius - r.radius) * t;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Orbiting skeletons
    for (const s of this.skeletons) {
      const sx = Math.cos(s.angle) * s.dist;
      const sy = Math.sin(s.angle) * s.dist;
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fill();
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

      if (e.hp < e.maxHp) {
        const w = e.radius * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - w / 2, e.y - e.radius - 7, w, 3);
        ctx.fillStyle = '#4de88a';
        ctx.fillRect(e.x - w / 2, e.y - e.radius - 7, w * Math.max(0, e.hp / e.maxHp), 3);
      }
    }

    // Projectiles
    for (const p of this.projectiles) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Central Tower (Hexagon + Inner Mix Ring + Shield Arc)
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

    // Inner core
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    // Floating combat text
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
