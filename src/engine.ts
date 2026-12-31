import { sfx } from './audio';
import { HEROES, PASSIVES, PASSIVE_LIST, STAGES, WEAPONS, WEAPON_LIST } from './config';
import { platformSDK } from './sdk';
import { sprites } from './sprites';
import {
  ComputedHeroStats,
  HeroId,
  HudSnapshot,
  PassiveId,
  RunSummary,
  StageDef,
  UpgradeChoice,
  WeaponId,
} from './types';

type EnemyKind = 'swarmer' | 'sprinter' | 'charger' | 'splitter' | 'shooter' | 'elite' | 'boss';

interface Enemy {
  id: number;
  kind: EnemyKind;
  name?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  color: string;
  xpValue: number;
  hitFlash: number;
  slowTimer: number;
  attackTimer: number;
  chargeDirX?: number;
  chargeDirY?: number;
  chargeState?: 'idle' | 'telegraph' | 'dashing';
  chargeTimer?: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  pierce: number;
  life: number;
  fromEnemy?: boolean;
  homing?: boolean;
  splashRadius?: number;
  weaponId?: WeaponId;
  hitIds: Set<number>;
}

interface Pickup {
  x: number;
  y: number;
  kind: 'xp_s' | 'xp_m' | 'xp_l' | 'gold' | 'heal' | 'magnet' | 'chest';
  value: number;
  magnetized: boolean;
  bobPhase: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  glow?: boolean;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface LightningArc {
  points: Array<{ x: number; y: number }>;
  color: string;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface OrbitalBeam {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface TrailPoint {
  x: number;
  y: number;
  life: number;
  color: string;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelUp: (choices: UpgradeChoice[]) => void;
  onChestOpen: (rewards: UpgradeChoice[], bonusGold: number) => void;
  onRevivePrompt: (revivesLeft: number) => void;
  onRunEnd: (summary: RunSummary) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private running = false;
  private paused = false;
  private rafId = 0;
  private lastTs = 0;

  private stage: StageDef = STAGES[0];
  private baseStats!: ComputedHeroStats;
  private heroId: HeroId = 'nova';

  // Player state
  private px = 0;
  private py = 0;
  private facingX = 1;
  private facingY = 0;
  private hp = 120;
  private maxHp = 120;
  private invulnTimer = 0;
  private regenAccum = 0;
  private xp = 0;
  private xpToNext = 110;
  private level = 1;
  private levelUpCooldown = 0;
  private kills = 0;
  private bossesKilled = 0;
  private runGold = 0;
  private runGems = 0;
  private timeSec = 0;
  private revivesLeft = 1;

  // Active Ultimate state
  private ultCharge = 55;
  private ultActiveSec = 0;
  private ultPulseTimer = 0;
  private ultPulsesRemaining = 0;
  private timeSlowFactor = 1;
  private gameSpeed = 1;

  // Weapons & passives
  private weapons: Map<WeaponId, { level: number; evolved: boolean; cd: number; damage: number }> = new Map();
  private passives: Map<PassiveId, number> = new Map();
  private bladeAngle = 0;
  private frostTickTimer = 0;

  // Entities
  private nextEnemyId = 1;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private arcs: LightningArc[] = [];
  private rings: ShockwaveRing[] = [];
  private beams: OrbitalBeam[] = [];
  private trails: TrailPoint[] = [];
  private trailTimer = 0;

  // Spawning & bosses
  private spawnTimer = 0;
  private eliteTimer = 24;
  private nextBossIndex = 0;
  private bossSpawnTimes: number[] = [];
  private bossWarningText: string | null = null;
  private bossWarningTimer = 0;

  // Camera & shader-like juice
  private shakeMag = 0;
  private hitStopTimer = 0;
  private hurtFlashAlpha = 0;
  private ultFlashAlpha = 0;
  private hudTimer = 0;
  private keys: Set<string> = new Set();

  // Virtual joystick (mouse/touch drag)
  private joyActive = false;
  private joyPointerId = -1;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyCurX = 0;
  private joyCurY = 0;
  private joyDx = 0;
  private joyDy = 0;

  // Multi-layer deep-space cosmic backdrop
  private bgStars: Array<{ x: number; y: number; r: number; a: number; color: string; depth: number; twinkle: number }> = [];
  private bgNebulae: Array<{ x: number; y: number; size: number; key: 'nebula_cyan' | 'nebula_purple' | 'nebula_amber' }> = [];
  private bgPlanets: Array<{ x: number; y: number; size: number; key: 'planet_ringed' | 'planet_crimson' | 'planet_ice' | 'planet_void'; depth: number }> = [];
  private bgAsteroids: Array<{ x: number; y: number; size: number; key: 'asteroid_1' | 'asteroid_2'; rotSpd: number; phase: number }> = [];

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    this.callbacks = callbacks;

    const starColors = ['#f8fafc', '#bae6fd', '#fde68a', '#e9d5ff', '#cbd5e1'];
    for (let i = 0; i < 160; i++) {
      const far = i < 110;
      this.bgStars.push({
        x: Math.random() * 2200,
        y: Math.random() * 2200,
        r: far ? 1 + Math.random() * 1.4 : 1.6 + Math.random() * 1.8,
        a: far ? 0.25 + Math.random() * 0.55 : 0.45 + Math.random() * 0.55,
        color: starColors[i % starColors.length],
        depth: far ? 0.12 : 0.3,
        twinkle: Math.random() * Math.PI * 2,
      });
    }

    this.bgNebulae = [
      { x: 260, y: 240, size: 520, key: 'nebula_cyan' },
      { x: 1180, y: 420, size: 580, key: 'nebula_purple' },
      { x: 740, y: 1120, size: 540, key: 'nebula_amber' },
      { x: 1620, y: 1380, size: 560, key: 'nebula_cyan' },
    ];

    this.bgPlanets = [
      { x: 320, y: 290, size: 175, key: 'planet_ringed', depth: 0.16 },
      { x: 1240, y: 360, size: 125, key: 'planet_crimson', depth: 0.14 },
      { x: 760, y: 1080, size: 110, key: 'planet_ice', depth: 0.18 },
      { x: 1660, y: 1220, size: 145, key: 'planet_void', depth: 0.15 },
    ];

    for (let i = 0; i < 12; i++) {
      this.bgAsteroids.push({
        x: Math.random() * 1800,
        y: Math.random() * 1800,
        size: 16 + Math.random() * 20,
        key: i % 2 === 0 ? 'asteroid_1' : 'asteroid_2',
        rotSpd: (Math.random() - 0.5) * 0.6,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.resize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    this.startLoop();
  }

  private handleResize = () => this.resize();

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    this.keys.add(key);
    if ((key === ' ' || key === 'e') && this.running && !this.paused) {
      e.preventDefault();
      this.triggerUltimate();
    } else if (key === 'f' && this.running && !this.paused) {
      e.preventDefault();
      this.cycleGameSpeed();
    }
  };

  cycleGameSpeed(): number {
    this.gameSpeed = this.gameSpeed === 1 ? 1.5 : this.gameSpeed === 1.5 ? 2 : 1;
    this.emitHud();
    return this.gameSpeed;
  }

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (!this.running || this.paused) return;
    this.joyActive = true;
    this.joyPointerId = e.pointerId;
    this.joyOriginX = e.clientX;
    this.joyOriginY = e.clientY;
    this.joyCurX = e.clientX;
    this.joyCurY = e.clientY;
    this.joyDx = 0;
    this.joyDy = 0;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
    const dx = e.clientX - this.joyOriginX;
    const dy = e.clientY - this.joyOriginY;
    const dist = Math.hypot(dx, dy);
    const maxR = 42;
    if (dist > 3) {
      const nx = dx / dist;
      const ny = dy / dist;
      // Floating follow-joystick: pull origin along with thumb so reversing direction is instant on mobile
      if (dist > maxR) {
        this.joyOriginX = e.clientX - nx * maxR;
        this.joyOriginY = e.clientY - ny * maxR;
      }
      this.joyCurX = e.clientX;
      this.joyCurY = e.clientY;
      this.joyDx = nx;
      this.joyDy = ny;
    } else {
      this.joyCurX = e.clientX;
      this.joyCurY = e.clientY;
      this.joyDx = 0;
      this.joyDy = 0;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.joyActive && e.pointerId === this.joyPointerId) {
      this.joyActive = false;
      this.joyDx = 0;
      this.joyDy = 0;
    }
  };

  startRun(stage: StageDef, stats: ComputedHeroStats) {
    this.stage = stage;
    this.baseStats = stats;
    this.heroId = stats.heroId;
    const heroDef = HEROES[this.heroId] || HEROES.nova;

    this.running = true;
    this.paused = false;

    this.px = 0;
    this.py = 0;
    this.facingX = 1;
    this.facingY = 0;
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.invulnTimer = 0.5;
    this.regenAccum = 0;
    this.xp = 0;
    this.xpToNext = 110;
    this.level = 1;
    this.levelUpCooldown = 0;
    this.kills = 0;
    this.bossesKilled = 0;
    this.runGold = 0;
    this.runGems = 0;
    this.timeSec = 0;
    this.revivesLeft = stats.startRevives;

    this.ultCharge = 50;
    this.ultActiveSec = 0;
    this.ultPulseTimer = 0;
    this.ultPulsesRemaining = 0;
    this.timeSlowFactor = 1;

    this.weapons.clear();
    this.passives.clear();
    this.weapons.set(heroDef.startingWeapon, { level: 1, evolved: false, cd: 0.1, damage: 0 });
    this.bladeAngle = 0;
    this.frostTickTimer = 0;

    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.texts = [];
    this.arcs = [];
    this.rings = [];
    this.beams = [];
    this.trails = [];

    this.spawnTimer = 0.2;
    this.eliteTimer = 20;
    this.nextBossIndex = 0;
    this.bossSpawnTimes = [Math.floor(stage.durationSec * 0.5), stage.durationSec - 1];
    this.bossWarningText = null;
    this.bossWarningTimer = 0;
    this.shakeMag = 0;
    this.hitStopTimer = 0;
    this.hurtFlashAlpha = 0;
    this.ultFlashAlpha = 0;
    this.joyActive = false;
    this.joyDx = 0;
    this.joyDy = 0;

    for (let i = 0; i < 14; i++) {
      this.spawnEnemy('swarmer');
    }
    platformSDK.gameplayStart();
    this.emitHud();
  }

  stopRun() {
    this.running = false;
    this.paused = false;
    this.joyActive = false;
    platformSDK.gameplayStop();
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.keys.clear();
      this.joyActive = false;
      this.joyDx = 0;
      this.joyDy = 0;
      platformSDK.gameplayStop();
    } else if (this.running) {
      platformSDK.gameplayStart();
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  triggerUltimate(): boolean {
    if (!this.running || this.paused || this.ultCharge < 100) return false;
    this.ultCharge = 0;
    this.ultFlashAlpha = 0.55;
    this.shakeMag = 16;
    sfx.ultimate();

    const hero = HEROES[this.heroId];
    const atkMult = this.getEffectiveAtkMult();

    this.texts.push({
      x: this.px,
      y: this.py - 44,
      text: `${hero.ultimateIcon} ${hero.ultimateName.toUpperCase()}!`,
      color: hero.accentColor,
      size: 18,
      life: 1.1,
      maxLife: 1.1,
    });

    if (this.heroId === 'nova') {
      // Orbital Ion Cannon: 5 orbital laser beams hitting highest-HP / random nearby targets
      this.ultActiveSec = 1.2;
      const targets = [...this.enemies]
        .filter((e) => Math.hypot(e.x - this.px, e.y - this.py) < 520)
        .sort((a, b) => b.hp - a.hp);
      for (let i = 0; i < 5; i++) {
        const t = targets[i];
        const bx = t ? t.x : this.px + (Math.random() - 0.5) * 420;
        const by = t ? t.y : this.py + (Math.random() - 0.5) * 320;
        const beamR = 95;
        this.beams.push({ x: bx, y: by, radius: beamR, color: '#38bdf8', life: 0.75, maxLife: 0.75 });
        this.rings.push({ x: bx, y: by, radius: 12, maxRadius: beamR * 1.2, color: '#bae6fd', life: 0.4, maxLife: 0.4 });
        for (const e of this.enemies) {
          if (Math.hypot(e.x - bx, e.y - by) <= beamR + e.radius) {
            this.damageEnemy(e, 165 * atkMult, true, 'plasma');
          }
        }
      }
    } else if (this.heroId === 'valkyrie') {
      // Chrono Blade Storm: 4s 80% slow + rapid phantom slashes
      this.ultActiveSec = 4.0;
      this.timeSlowFactor = 0.2;
      this.ultPulsesRemaining = 6;
      this.ultPulseTimer = 0.05;
    } else if (this.heroId === 'titan') {
      // Aegis Overdrive: 4.5s invuln + 30% heal + 3 golden mega shockwaves
      this.ultActiveSec = 4.5;
      this.invulnTimer = Math.max(this.invulnTimer, 4.5);
      const heal = Math.round(this.maxHp * 0.3);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.ultPulsesRemaining = 3;
      this.ultPulseTimer = 0.05;
    }

    this.emitHud();
    return true;
  }

  revivePlayer() {
    if (!this.running) return;
    this.revivesLeft = Math.max(0, this.revivesLeft - 1);
    this.hp = this.maxHp;
    this.invulnTimer = 2.5;
    this.paused = false;
    this.shakeMag = 14;
    sfx.explosion();

    this.rings.push({
      x: this.px,
      y: this.py,
      radius: 15,
      maxRadius: 340,
      color: '#38bdf8',
      life: 0.45,
      maxLife: 0.45,
    });
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dist = Math.hypot(e.x - this.px, e.y - this.py);
      if (dist < 340) {
        if (e.kind === 'boss') {
          this.damageEnemy(e, e.maxHp * 0.12, true);
        } else {
          this.damageEnemy(e, e.maxHp + 10, true);
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.fromEnemy);
    platformSDK.gameplayStart();
    this.emitHud();
  }

  forfeitAfterDeath() {
    this.finishRun(false);
  }

  generateUpgradeChoices(): UpgradeChoice[] {
    const pool: UpgradeChoice[] = [];

    for (const [wid, wstate] of this.weapons.entries()) {
      const def = WEAPONS[wid];
      if (!wstate.evolved && wstate.level >= 5 && (this.passives.get(def.evoPassive) || 0) >= 1) {
        pool.push({
          kind: 'evo',
          id: wid,
          name: def.evoName,
          icon: def.icon,
          color: '#fbbf24',
          level: 6,
          maxLevel: 6,
          description: def.evoDescription,
          rarity: 'legendary',
          synergyHint: `EVOLVED FROM ${def.name.toUpperCase()}`,
        });
      }
    }

    for (const def of WEAPON_LIST) {
      const existing = this.weapons.get(def.id);
      if (existing) {
        if (existing.level < 5) {
          pool.push({
            kind: 'weapon',
            id: def.id,
            name: def.name,
            icon: def.icon,
            color: def.color,
            level: existing.level + 1,
            maxLevel: 5,
            description: def.levelDescriptions[existing.level] || def.description,
            rarity: existing.level >= 3 ? 'epic' : 'rare',
            synergyHint: `Evo with ${PASSIVES[def.evoPassive].icon} ${PASSIVES[def.evoPassive].name}`,
          });
        }
      } else if (this.weapons.size < 6) {
        pool.push({
          kind: 'weapon',
          id: def.id,
          name: def.name,
          icon: def.icon,
          color: def.color,
          level: 1,
          maxLevel: 5,
          description: def.description,
          rarity: 'rare',
          isNew: true,
          synergyHint: `Evo with ${PASSIVES[def.evoPassive].icon} ${PASSIVES[def.evoPassive].name}`,
        });
      }
    }

    for (const pdef of PASSIVE_LIST) {
      const lvl = this.passives.get(pdef.id) || 0;
      if (lvl < pdef.maxLevel && (lvl > 0 || this.passives.size < 6)) {
        const linkedWeapon = WEAPON_LIST.find((w) => w.evoPassive === pdef.id && this.weapons.has(w.id));
        pool.push({
          kind: 'passive',
          id: pdef.id,
          name: pdef.name,
          icon: pdef.icon,
          color: pdef.color,
          level: lvl + 1,
          maxLevel: pdef.maxLevel,
          description: pdef.perLevelText,
          rarity: linkedWeapon ? 'epic' : 'common',
          isNew: lvl === 0,
          synergyHint: linkedWeapon ? `Evolves ${linkedWeapon.icon} ${linkedWeapon.name}` : undefined,
        });
      }
    }

    const evos = pool.filter((c) => c.kind === 'evo');
    const rest = pool.filter((c) => c.kind !== 'evo').sort(() => Math.random() - 0.5);
    const picked = [...evos, ...rest].slice(0, 3);

    while (picked.length < 3) {
      picked.push({
        kind: 'heal',
        id: 'medkit_bonus',
        name: 'Nano Medkit + Gold',
        icon: '💚',
        color: '#22c55e',
        level: 1,
        maxLevel: 1,
        description: 'Restore 40% Max HP and gain +100 Gold.',
        rarity: 'common',
      });
    }
    return picked;
  }

  applyUpgrade(choice: UpgradeChoice) {
    if (choice.kind === 'evo') {
      const wid = choice.id as WeaponId;
      const w = this.weapons.get(wid);
      if (w) {
        w.evolved = true;
        w.level = 6;
      }
    } else if (choice.kind === 'weapon') {
      const wid = choice.id as WeaponId;
      const w = this.weapons.get(wid);
      if (w) {
        w.level = Math.min(5, w.level + 1);
      } else {
        this.weapons.set(wid, { level: 1, evolved: false, cd: 0.1, damage: 0 });
      }
    } else if (choice.kind === 'passive') {
      const pid = choice.id as PassiveId;
      const prev = this.passives.get(pid) || 0;
      this.passives.set(pid, Math.min(PASSIVES[pid].maxLevel, prev + 1));
      if (pid === 'vitality') {
        const gain = Math.round(this.baseStats.maxHp * 0.2);
        this.maxHp += gain;
        this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.22));
      }
    } else if (choice.kind === 'heal') {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.4);
      this.runGold += 100;
    }

    this.paused = false;
    platformSDK.gameplayStart();
    this.emitHud();
  }

  private getEffectiveAtkMult(): number {
    const mightLvl = this.passives.get('might') || 0;
    return this.baseStats.atkMult * (1 + mightLvl * 0.15);
  }

  private getEffectiveCooldownMult(): number {
    const hasteLvl = this.passives.get('haste') || 0;
    return Math.max(0.4, 1 - hasteLvl * 0.1 - this.baseStats.hasteBonus);
  }

  private getEffectiveCritChance(): number {
    const critLvl = this.passives.get('crit') || 0;
    return Math.min(0.95, this.baseStats.critChance + critLvl * 0.08);
  }

  private getEffectiveCritMult(): number {
    const critLvl = this.passives.get('crit') || 0;
    return this.baseStats.critMult + critLvl * 0.2;
  }

  private getEffectiveMoveSpeed(): number {
    const greedLvl = this.passives.get('greed') || 0;
    return this.baseStats.moveSpeed * (1 + greedLvl * 0.08);
  }

  private getEffectiveMagnetRadius(): number {
    const magLvl = this.passives.get('magnet') || 0;
    return this.baseStats.magnetRadius * (1 + magLvl * 0.35);
  }

  private getEffectiveGoldMult(): number {
    const greedLvl = this.passives.get('greed') || 0;
    return this.baseStats.goldMult * this.stage.goldMult * (1 + greedLvl * 0.2);
  }

  private startLoop() {
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      if (this.running && !this.paused) {
        if (this.hitStopTimer > 0) {
          this.hitStopTimer -= dt;
        } else {
          this.update(dt * this.gameSpeed);
        }
      }
      this.render(ts / 1000);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number) {
    this.timeSec += dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.levelUpCooldown > 0) this.levelUpCooldown -= dt;
    if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 28);
    if (this.hurtFlashAlpha > 0) this.hurtFlashAlpha = Math.max(0, this.hurtFlashAlpha - dt * 1.9);
    if (this.ultFlashAlpha > 0) this.ultFlashAlpha = Math.max(0, this.ultFlashAlpha - dt * 1.2);
    if (this.bossWarningTimer > 0) {
      this.bossWarningTimer -= dt;
      if (this.bossWarningTimer <= 0) this.bossWarningText = null;
    }

    // Passive Ultimate recharge (+3.8% per sec)
    if (this.ultActiveSec <= 0 && this.ultCharge < 100) {
      this.ultCharge = Math.min(100, this.ultCharge + dt * 3.8);
    }

    // Active Ultimate updates
    if (this.ultActiveSec > 0) {
      this.ultActiveSec -= dt;
      if (this.ultPulsesRemaining > 0) {
        this.ultPulseTimer -= dt;
        if (this.ultPulseTimer <= 0) {
          this.ultPulsesRemaining -= 1;
          const atkMult = this.getEffectiveAtkMult();
          if (this.heroId === 'valkyrie') {
            this.ultPulseTimer = 0.55;
            this.rings.push({
              x: this.px,
              y: this.py,
              radius: 20,
              maxRadius: 280,
              color: '#c084fc',
              life: 0.28,
              maxLife: 0.28,
            });
            sfx.lightning();
            for (const e of this.enemies) {
              if (Math.hypot(e.x - this.px, e.y - this.py) < 285) {
                this.damageEnemy(e, 75 * atkMult, true, 'blades');
              }
            }
          } else if (this.heroId === 'titan') {
            this.ultPulseTimer = 1.1;
            this.rings.push({
              x: this.px,
              y: this.py,
              radius: 20,
              maxRadius: 340,
              color: '#fbbf24',
              life: 0.42,
              maxLife: 0.42,
            });
            this.shakeMag = Math.max(this.shakeMag, 10);
            sfx.explosion();
            for (const e of this.enemies) {
              const d = Math.hypot(e.x - this.px, e.y - this.py);
              if (d < 345) {
                this.damageEnemy(e, 130 * atkMult, true, 'nova');
                const a = Math.atan2(e.y - this.py, e.x - this.px);
                const kb = e.kind === 'boss' ? 20 : 90;
                e.x += Math.cos(a) * kb;
                e.y += Math.sin(a) * kb;
              }
            }
          }
        }
      }
      if (this.ultActiveSec <= 0) {
        this.ultActiveSec = 0;
        this.timeSlowFactor = 1;
      }
    }

    // Passive HP regen
    const vitLvl = this.passives.get('vitality') || 0;
    if (vitLvl > 0 && this.hp < this.maxHp) {
      this.regenAccum += dt * (vitLvl * 1.4);
      if (this.regenAccum >= 1) {
        const heal = Math.floor(this.regenAccum);
        this.regenAccum -= heal;
        this.hp = Math.min(this.maxHp, this.hp + heal);
      }
    }

    // 1. Player Movement
    let mx = 0;
    let my = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) my -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) my += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;

    if (mx === 0 && my === 0 && this.joyActive) {
      mx = this.joyDx;
      my = this.joyDy;
    }

    const mlen = Math.hypot(mx, my);
    if (mlen > 0.01) {
      mx /= mlen;
      my /= mlen;
      this.facingX = mx;
      this.facingY = my;
      const spd = this.getEffectiveMoveSpeed();
      this.px += mx * spd * dt;
      this.py += my * spd * dt;

      // Thruster motion trail
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.035;
        this.trails.push({
          x: this.px - mx * 12,
          y: this.py - my * 12,
          life: 0.25,
          color: HEROES[this.heroId].accentColor,
        });
      }
    }

    // 2. Spawning & Boss Milestones
    this.updateSpawning(dt);

    // 3. Weapons
    this.updateWeapons(dt);

    // 4. Projectiles
    this.updateProjectiles(dt);

    // 5. Enemies (respecting Valkyrie time slow)
    this.updateEnemies(dt * this.timeSlowFactor);

    // 6. Pickups & buffered level-ups (prevents back-to-back popup spam)
    this.updatePickups(dt);
    if (this.xp >= this.xpToNext && this.levelUpCooldown <= 0 && !this.paused) {
      this.triggerLevelUp();
      return;
    }

    // 7. FX
    this.updateFx(dt);

    // 8. Victory Check
    const activeBoss = this.enemies.some((e) => e.kind === 'boss');
    if (this.timeSec >= this.stage.durationSec && this.nextBossIndex >= this.bossSpawnTimes.length && !activeBoss) {
      this.finishRun(true);
      return;
    }

    // 9. Throttled HUD updates
    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateSpawning(dt: number) {
    if (
      this.nextBossIndex < this.bossSpawnTimes.length &&
      this.timeSec >= this.bossSpawnTimes[this.nextBossIndex]
    ) {
      this.nextBossIndex++;
      this.spawnBoss(this.nextBossIndex === this.bossSpawnTimes.length);
    }

    this.eliteTimer -= dt;
    if (this.eliteTimer <= 0) {
      this.eliteTimer = 30;
      this.spawnEnemy('elite');
    }

    const progress = Math.min(1, this.timeSec / this.stage.durationSec);
    const maxEnemies = Math.floor(48 + progress * 85);
    const spawnInterval = Math.max(0.13, 0.46 - progress * 0.33);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < maxEnemies) {
      this.spawnTimer = spawnInterval;
      const burst = progress > 0.5 ? 4 : progress > 0.2 ? 3 : 2;
      for (let i = 0; i < burst; i++) {
        const r = Math.random();
        let kind: EnemyKind = 'swarmer';
        if (progress > 0.15 && r < 0.22) kind = 'sprinter';
        else if (progress > 0.3 && r < 0.36) kind = 'splitter';
        else if (progress > 0.42 && r < 0.48) kind = 'charger';
        else if (progress > 0.55 && r < 0.6) kind = 'shooter';
        this.spawnEnemy(kind);
      }
    }
  }

  private spawnEnemy(kind: EnemyKind, customX?: number, customY?: number) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.max(window.innerWidth, window.innerHeight) * 0.62 + 80;
    const x = customX !== undefined ? customX : this.px + Math.cos(angle) * dist;
    const y = customY !== undefined ? customY : this.py + Math.sin(angle) * dist;

    const timeScale = 1 + (this.timeSec / 60) * 0.68;
    const hpMult = this.stage.hpMult * timeScale;
    const dmgMult = this.stage.dmgMult * (1 + (this.timeSec / 120) * 0.35);

    let radius = 14;
    let hp = 24 * hpMult;
    let speed = 112;
    let damage = 10 * dmgMult;
    let color = '#f43f5e';
    let xpValue = 5;

    if (kind === 'sprinter') {
      radius = 12;
      hp = 16 * hpMult;
      speed = 175;
      damage = 9 * dmgMult;
      color = '#fb923c';
      xpValue = 6;
    } else if (kind === 'charger') {
      radius = 18;
      hp = 48 * hpMult;
      speed = 104;
      damage = 16 * dmgMult;
      color = '#e879f9';
      xpValue = 10;
    } else if (kind === 'splitter') {
      radius = 18;
      hp = 40 * hpMult;
      speed = 94;
      damage = 12 * dmgMult;
      color = '#4ade80';
      xpValue = 8;
    } else if (kind === 'shooter') {
      radius = 16;
      hp = 35 * hpMult;
      speed = 88;
      damage = 12 * dmgMult;
      color = '#38bdf8';
      xpValue = 10;
    } else if (kind === 'elite') {
      radius = 26;
      hp = 240 * hpMult;
      speed = 116;
      damage = 20 * dmgMult;
      color = '#facc15';
      xpValue = 30;
    }

    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius,
      hp,
      maxHp: hp,
      speed,
      damage,
      color,
      xpValue,
      hitFlash: 0,
      slowTimer: 0,
      attackTimer: 1.8 + Math.random(),
      chargeState: 'idle',
      chargeTimer: 2.2,
    });
  }

  private spawnBoss(isFinal: boolean) {
    const angle = Math.random() * Math.PI * 2;
    const x = this.px + Math.cos(angle) * 420;
    const y = this.py + Math.sin(angle) * 420;
    const hpMult = this.stage.hpMult * (isFinal ? 2.1 : 1.2);
    const dmgMult = this.stage.dmgMult;

    const bossNames = ['DREADNOUGHT MK-IV', 'OBSIDIAN OVERLORD', 'VOID LEVIATHAN'];
    const name = isFinal ? `APEX ${bossNames[(this.stage.id - 1) % bossNames.length]}` : 'VANGUARD WARDEN';

    this.enemies.push({
      id: this.nextEnemyId++,
      kind: 'boss',
      name,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: 40,
      hp: 950 * hpMult,
      maxHp: 950 * hpMult,
      speed: 88,
      damage: 24 * dmgMult,
      color: '#ef4444',
      xpValue: 120,
      hitFlash: 0,
      slowTimer: 0,
      attackTimer: 2.4,
      chargeState: 'idle',
      chargeTimer: 3.5,
    });

    this.bossWarningText = `WARNING: ${name} DETECTED`;
    this.bossWarningTimer = 3.2;
    this.shakeMag = 12;
    sfx.bossWarning();
    this.emitHud();
  }

  private findNearestEnemy(maxDist = 680): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxDist * maxDist;
    for (const e of this.enemies) {
      const dx = e.x - this.px;
      const dy = e.y - this.py;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = e;
      }
    }
    return best;
  }

  private updateWeapons(dt: number) {
    const atkMult = this.getEffectiveAtkMult();
    const cdMult = this.getEffectiveCooldownMult();

    const plasma = this.weapons.get('plasma');
    if (plasma) {
      plasma.cd -= dt;
      if (plasma.cd <= 0) {
        const target = this.findNearestEnemy(680);
        if (target) {
          const evo = plasma.evolved;
          const lvl = plasma.level;
          plasma.cd = (evo ? 0.17 : Math.max(0.22, 0.52 - lvl * 0.06)) * cdMult;
          const count = evo ? 5 : lvl >= 5 ? 4 : lvl >= 4 ? 3 : lvl >= 2 ? 2 : 1;
          const pierce = evo ? 6 : lvl >= 5 ? 3 : lvl >= 3 ? 2 : 1;
          const dmg = (evo ? 48 : 20 + lvl * 7) * atkMult;
          const baseAngle = Math.atan2(target.y - this.py, target.x - this.px);
          const spread = 0.13;
          for (let i = 0; i < count; i++) {
            const offset = (i - (count - 1) / 2) * spread;
            const a = baseAngle + offset;
            const speed = evo ? 920 : 720;
            this.projectiles.push({
              x: this.px,
              y: this.py,
              vx: Math.cos(a) * speed,
              vy: Math.sin(a) * speed,
              radius: evo ? 7 : 5,
              damage: dmg,
              color: evo ? '#fbbf24' : '#38bdf8',
              pierce,
              life: 1.5,
              weaponId: 'plasma',
              hitIds: new Set(),
            });
          }
          sfx.shoot();
        }
      }
    }

    const blades = this.weapons.get('blades');
    if (blades) {
      const evo = blades.evolved;
      const lvl = blades.level;
      const rotSpeed = (evo ? 7.4 : 3.8 + lvl * 0.55) / cdMult;
      this.bladeAngle += rotSpeed * dt;
      const count = evo ? 8 : Math.min(6, 1 + lvl);
      const orbitR = evo ? 116 : 80 + lvl * 6;
      const bladeR = evo ? 17 : 13;
      const dmg = (evo ? 42 : 16 + lvl * 6) * atkMult;

      blades.cd -= dt;
      if (blades.cd <= 0) {
        blades.cd = 0.11;
        for (let i = 0; i < count; i++) {
          const a = this.bladeAngle + (i * Math.PI * 2) / count;
          const bx = this.px + Math.cos(a) * orbitR;
          const by = this.py + Math.sin(a) * orbitR;
          for (const e of this.enemies) {
            const dist = Math.hypot(e.x - bx, e.y - by);
            if (dist < e.radius + bladeR) {
              this.damageEnemy(e, dmg, false, 'blades');
              const kb = e.kind === 'boss' ? 4 : 18;
              const ka = Math.atan2(e.y - this.py, e.x - this.px);
              e.x += Math.cos(ka) * kb;
              e.y += Math.sin(ka) * kb;
            }
          }
        }
      }
    }

    const lightning = this.weapons.get('lightning');
    if (lightning) {
      lightning.cd -= dt;
      if (lightning.cd <= 0 && this.enemies.length > 0) {
        const evo = lightning.evolved;
        const lvl = lightning.level;
        lightning.cd = (evo ? 0.45 : Math.max(0.68, 1.25 - lvl * 0.12)) * cdMult;
        const strikes = evo ? 5 : lvl >= 5 ? 4 : lvl >= 4 ? 3 : lvl >= 2 ? 2 : 1;
        const jumps = evo ? 6 : 2 + Math.floor(lvl * 0.9);
        const dmg = (evo ? 62 : 24 + lvl * 9) * atkMult;

        const nearby = this.enemies.filter((e) => Math.hypot(e.x - this.px, e.y - this.py) < 460);
        if (nearby.length > 0) {
          sfx.lightning();
          for (let s = 0; s < strikes; s++) {
            const first = nearby[Math.floor(Math.random() * nearby.length)];
            if (!first) break;
            const visited = new Set<number>([first.id]);
            const pts: Array<{ x: number; y: number }> = [
              { x: this.px, y: this.py },
              { x: first.x, y: first.y },
            ];
            this.damageEnemy(first, dmg, evo, 'lightning');

            let curr = first;
            for (let j = 0; j < jumps; j++) {
              let next: Enemy | null = null;
              let bestD = 180 * 180;
              for (const cand of this.enemies) {
                if (visited.has(cand.id) || cand.hp <= 0) continue;
                const d2 = (cand.x - curr.x) ** 2 + (cand.y - curr.y) ** 2;
                if (d2 < bestD) {
                  bestD = d2;
                  next = cand;
                }
              }
              if (!next) break;
              visited.add(next.id);
              pts.push({ x: next.x, y: next.y });
              this.damageEnemy(next, dmg * 0.82, evo, 'lightning');
              curr = next;
            }
            this.arcs.push({
              points: pts,
              color: evo ? '#fde047' : '#facc15',
              life: 0.22,
              maxLife: 0.22,
            });
          }
        }
      }
    }

    const nova = this.weapons.get('nova');
    if (nova) {
      nova.cd -= dt;
      if (nova.cd <= 0) {
        const evo = nova.evolved;
        const lvl = nova.level;
        nova.cd = (evo ? 1.1 : Math.max(1.45, 2.4 - lvl * 0.2)) * cdMult;
        const radius = evo ? 260 : 120 + lvl * 22;
        const dmg = (evo ? 85 : 28 + lvl * 12) * atkMult;
        this.rings.push({
          x: this.px,
          y: this.py,
          radius: 16,
          maxRadius: radius,
          color: evo ? '#fbbf24' : '#f97316',
          life: 0.35,
          maxLife: 0.35,
        });
        this.shakeMag = Math.max(this.shakeMag, evo ? 7 : 4);
        sfx.explosion();
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - this.px, e.y - this.py);
          if (d <= radius + e.radius) {
            this.damageEnemy(e, dmg, false, 'nova');
            const push = e.kind === 'boss' ? 12 : 55;
            const a = Math.atan2(e.y - this.py, e.x - this.px);
            e.x += Math.cos(a) * push;
            e.y += Math.sin(a) * push;
          }
        }
      }
    }

    const missiles = this.weapons.get('missiles');
    if (missiles) {
      missiles.cd -= dt;
      if (missiles.cd <= 0 && this.enemies.length > 0) {
        const evo = missiles.evolved;
        const lvl = missiles.level;
        missiles.cd = (evo ? 0.72 : Math.max(0.95, 1.75 - lvl * 0.15)) * cdMult;
        const count = evo ? 8 : lvl >= 5 ? 6 : lvl >= 4 ? 5 : lvl >= 2 ? 3 : 2;
        const dmg = (evo ? 68 : 32 + lvl * 10) * atkMult;
        const splash = evo ? 92 : 54 + lvl * 8;
        for (let i = 0; i < count; i++) {
          const a = (Math.PI * 2 * i) / count + Math.random() * 0.3;
          this.projectiles.push({
            x: this.px,
            y: this.py,
            vx: Math.cos(a) * 280,
            vy: Math.sin(a) * 280,
            radius: 6,
            damage: dmg,
            color: evo ? '#f43f5e' : '#fb7185',
            pierce: 1,
            life: 2.6,
            homing: true,
            splashRadius: splash,
            weaponId: 'missiles',
            hitIds: new Set(),
          });
        }
        sfx.shoot();
      }
    }

    const frost = this.weapons.get('frost');
    if (frost) {
      this.frostTickTimer -= dt;
      if (this.frostTickTimer <= 0) {
        const evo = frost.evolved;
        const lvl = frost.level;
        this.frostTickTimer = evo ? 0.16 : 0.28;
        const radius = evo ? 210 : 105 + lvl * 18;
        const dmg = (evo ? 26 : 8 + lvl * 4) * atkMult;
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - this.px, e.y - this.py);
          if (d <= radius + e.radius) {
            e.slowTimer = 0.7;
            this.damageEnemy(e, dmg, false, 'frost');
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const stepDt = p.fromEnemy ? dt * this.timeSlowFactor : dt;
      p.life -= stepDt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.homing && !p.fromEnemy) {
        const target = this.findNearestEnemy(600);
        if (target) {
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          const cur = Math.atan2(p.vy, p.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextA = cur + Math.max(-7.5 * dt, Math.min(7.5 * dt, diff));
          const spd = 470;
          p.vx = Math.cos(nextA) * spd;
          p.vy = Math.sin(nextA) * spd;
        }
        if (Math.random() < 0.45 && this.particles.length < 180) {
          this.particles.push({
            x: p.x,
            y: p.y,
            vx: -p.vx * 0.1,
            vy: -p.vy * 0.1,
            size: 3,
            color: '#fb923c',
            life: 0.18,
            maxLife: 0.18,
            glow: true,
          });
        }
      }

      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;

      if (p.fromEnemy) {
        const d = Math.hypot(p.x - this.px, p.y - this.py);
        if (d < p.radius + 14) {
          this.damagePlayer(p.damage);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      let removed = false;
      for (const e of this.enemies) {
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < p.radius + e.radius) {
          p.hitIds.add(e.id);
          if (p.splashRadius) {
            this.rings.push({
              x: p.x,
              y: p.y,
              radius: 8,
              maxRadius: p.splashRadius,
              color: p.color,
              life: 0.22,
              maxLife: 0.22,
            });
            sfx.explosion();
            for (const other of this.enemies) {
              if (Math.hypot(other.x - p.x, other.y - p.y) <= p.splashRadius + other.radius) {
                this.damageEnemy(other, p.damage, false, p.weaponId);
              }
            }
            p.pierce = 0;
          } else {
            this.damageEnemy(e, p.damage, false, p.weaponId);
            p.pierce -= 1;
          }
          if (p.pierce <= 0) {
            this.projectiles.splice(i, 1);
            removed = true;
            break;
          }
        }
      }
      if (removed) continue;
    }
  }

  private updateEnemies(dt: number) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        this.onEnemyDeath(e);
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;

      const dx = this.px - e.x;
      const dy = this.py - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      e.angle = Math.atan2(dy, dx);
      const slowMult = e.slowTimer > 0 ? 0.55 : 1;

      if (e.kind === 'charger' || e.kind === 'boss') {
        e.chargeTimer = (e.chargeTimer ?? 2.5) - dt;
        if (e.chargeState === 'idle') {
          e.x += (dx / dist) * e.speed * slowMult * dt;
          e.y += (dy / dist) * e.speed * slowMult * dt;
          if (e.chargeTimer <= 0 && dist < 380) {
            e.chargeState = 'telegraph';
            e.chargeTimer = 0.55;
            e.chargeDirX = dx / dist;
            e.chargeDirY = dy / dist;
          }
        } else if (e.chargeState === 'telegraph') {
          if (e.chargeTimer <= 0) {
            e.chargeState = 'dashing';
            e.chargeTimer = 0.45;
          }
        } else if (e.chargeState === 'dashing') {
          const dashSpd = e.kind === 'boss' ? 370 : 320;
          e.x += (e.chargeDirX || 0) * dashSpd * dt;
          e.y += (e.chargeDirY || 0) * dashSpd * dt;
          if (e.chargeTimer <= 0) {
            e.chargeState = 'idle';
            e.chargeTimer = e.kind === 'boss' ? 4.2 : 3.2;
          }
        }
      } else if (e.kind === 'shooter') {
        const desiredDist = 230;
        const moveSign = dist > desiredDist ? 1 : dist < 150 ? -0.6 : 0;
        e.x += (dx / dist) * e.speed * slowMult * moveSign * dt;
        e.y += (dy / dist) * e.speed * slowMult * moveSign * dt;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0 && dist < 440) {
          e.attackTimer = 2.4;
          this.projectiles.push({
            x: e.x,
            y: e.y,
            vx: (dx / dist) * 210,
            vy: (dy / dist) * 210,
            radius: 6,
            damage: e.damage,
            color: '#f43f5e',
            pierce: 1,
            life: 2.8,
            fromEnemy: true,
            hitIds: new Set(),
          });
        }
      } else {
        e.x += (dx / dist) * e.speed * slowMult * dt;
        e.y += (dy / dist) * e.speed * slowMult * dt;
      }

      if (e.kind === 'boss') {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = 2.9;
          const bolts = 10;
          const offset = Math.random() * Math.PI;
          for (let b = 0; b < bolts; b++) {
            const a = offset + (b * Math.PI * 2) / bolts;
            this.projectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 195,
              vy: Math.sin(a) * 195,
              radius: 7,
              damage: e.damage * 0.85,
              color: '#fb7185',
              pierce: 1,
              life: 3.2,
              fromEnemy: true,
              hitIds: new Set(),
            });
          }
        }
      }

      if (e.kind !== 'boss' && e.kind !== 'elite' && dist > 1150) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (dist < e.radius + 15) {
        this.damagePlayer(e.damage);
      }
    }
  }

  private damageEnemy(e: Enemy, rawDamage: number, forceCrit = false, weaponId?: WeaponId) {
    if (e.hp <= 0) return;
    const isCrit = forceCrit || Math.random() < this.getEffectiveCritChance();
    const dmg = Math.max(1, Math.round(rawDamage * (isCrit ? this.getEffectiveCritMult() : 1)));
    e.hp -= dmg;
    e.hitFlash = 0.09;

    if (weaponId) {
      const ws = this.weapons.get(weaponId);
      if (ws) ws.damage += dmg;
    }

    if (this.texts.length < 70) {
      this.texts.push({
        x: e.x + (Math.random() - 0.5) * 14,
        y: e.y - e.radius,
        text: isCrit ? `${dmg}!` : `${dmg}`,
        color: isCrit ? '#fde047' : '#f8fafc',
        size: isCrit ? 16 : 12,
        life: 0.55,
        maxLife: 0.55,
      });
    }
    sfx.hit(isCrit);
  }

  private onEnemyDeath(e: Enemy) {
    this.kills += 1;
    // Charge ultimate on kills
    if (this.ultActiveSec <= 0) {
      const gain = e.kind === 'boss' ? 40 : e.kind === 'elite' ? 18 : 4.0;
      this.ultCharge = Math.min(100, this.ultCharge + gain);
    }

    const count = e.kind === 'boss' ? 38 : e.kind === 'elite' ? 18 : 7;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * (e.kind === 'boss' ? 280 : 130);
      this.particles.push({
        x: e.x,
        y: e.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: e.kind === 'boss' ? 5.5 : 3.2,
        color: e.color,
        life: 0.4 + Math.random() * 0.25,
        maxLife: 0.65,
        glow: e.kind === 'boss' || e.kind === 'elite',
      });
    }

    if (e.kind === 'splitter') {
      for (let k = 0; k < 2; k++) {
        this.spawnEnemy('sprinter', e.x + (k === 0 ? -16 : 16), e.y + (Math.random() - 0.5) * 16);
      }
    }

    if (e.kind === 'boss') {
      this.bossesKilled += 1;
      this.runGems += 25;
      this.shakeMag = 18;
      this.hitStopTimer = 0.065; // Crisp boss-kill hitstop!
      sfx.explosion();
      platformSDK.happytime();
      this.pickups.push({ x: e.x, y: e.y, kind: 'chest', value: 1, magnetized: false, bobPhase: 0 });
      for (let g = 0; g < 8; g++) {
        this.pickups.push({
          x: e.x + (Math.random() - 0.5) * 60,
          y: e.y + (Math.random() - 0.5) * 60,
          kind: 'gold',
          value: 25,
          magnetized: false,
          bobPhase: Math.random() * 6,
        });
      }
    } else if (e.kind === 'elite') {
      this.pickups.push({ x: e.x, y: e.y, kind: 'chest', value: 1, magnetized: false, bobPhase: 0 });
      this.pickups.push({ x: e.x + 18, y: e.y, kind: 'gold', value: 20, magnetized: false, bobPhase: 0 });
    } else {
      const r = Math.random();
      if (r < 0.014) {
        this.pickups.push({ x: e.x, y: e.y, kind: 'magnet', value: 1, magnetized: false, bobPhase: 0 });
      } else if (r < 0.032) {
        this.pickups.push({ x: e.x, y: e.y, kind: 'heal', value: 30, magnetized: false, bobPhase: 0 });
      } else if (r < 0.14) {
        this.pickups.push({ x: e.x, y: e.y, kind: 'gold', value: 8, magnetized: false, bobPhase: Math.random() * 6 });
      } else {
        const xpKind = e.xpValue >= 12 ? 'xp_m' : 'xp_s';
        this.pickups.push({ x: e.x, y: e.y, kind: xpKind, value: e.xpValue, magnetized: false, bobPhase: Math.random() * 6 });
      }
    }
  }

  private damagePlayer(rawDmg: number) {
    if (this.invulnTimer > 0) return;
    const mitigated = Math.max(2, Math.round(rawDmg - this.baseStats.armor));
    this.hp = Math.max(0, this.hp - mitigated);
    this.invulnTimer = 0.45;
    this.shakeMag = Math.max(this.shakeMag, 8);
    this.hurtFlashAlpha = 0.45;
    sfx.playerHurt();

    this.texts.push({
      x: this.px,
      y: this.py - 26,
      text: `-${mitigated}`,
      color: '#ef4444',
      size: 16,
      life: 0.65,
      maxLife: 0.65,
    });

    if (this.hp <= 0) {
      this.paused = true;
      platformSDK.gameplayStop();
      this.emitHud();
      if (this.revivesLeft > 0) {
        this.callbacks.onRevivePrompt(this.revivesLeft);
      } else {
        this.finishRun(false);
      }
    }
  }

  private updatePickups(dt: number) {
    const magR = this.getEffectiveMagnetRadius();
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.bobPhase += dt * 4;
      const dx = this.px - p.x;
      const dy = this.py - p.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (p.kind !== 'chest' && dist < magR) {
        p.magnetized = true;
      }
      if (p.magnetized) {
        const pullSpd = 780;
        p.x += (dx / dist) * pullSpd * dt;
        p.y += (dy / dist) * pullSpd * dt;
      }

      if (dist < (p.kind === 'chest' ? 32 : 22)) {
        this.pickups.splice(i, 1);
        this.collectPickup(p);
      }
    }
  }

  private triggerLevelUp() {
    this.xp -= this.xpToNext;
    this.level += 1;
    this.xpToNext = Math.round(110 + this.level * 65 + Math.pow(this.level, 1.7) * 14);
    this.levelUpCooldown = 4.5;
    this.paused = true;
    platformSDK.gameplayStop();
    sfx.levelUp();
    this.emitHud();
    this.callbacks.onLevelUp(this.generateUpgradeChoices());
  }

  private collectPickup(p: Pickup) {
    if (p.kind === 'xp_s' || p.kind === 'xp_m' || p.kind === 'xp_l') {
      sfx.gem();
      this.xp += p.value;
      if (this.xp >= this.xpToNext && this.levelUpCooldown <= 0 && !this.paused) {
        this.triggerLevelUp();
      }
    } else if (p.kind === 'gold') {
      const amt = Math.round(p.value * this.getEffectiveGoldMult());
      this.runGold += amt;
      sfx.coin();
    } else if (p.kind === 'heal') {
      const heal = Math.round(this.maxHp * 0.25);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.texts.push({
        x: this.px,
        y: this.py - 28,
        text: `+${heal} HP`,
        color: '#4ade80',
        size: 14,
        life: 0.7,
        maxLife: 0.7,
      });
      sfx.coin();
    } else if (p.kind === 'magnet') {
      sfx.levelUp();
      for (const item of this.pickups) {
        if (item.kind !== 'chest') item.magnetized = true;
      }
      this.texts.push({
        x: this.px,
        y: this.py - 32,
        text: 'MAGNET SURGE!',
        color: '#2dd4bf',
        size: 16,
        life: 0.9,
        maxLife: 0.9,
      });
    } else if (p.kind === 'chest') {
      this.paused = true;
      platformSDK.gameplayStop();
      sfx.chestOpen();
      const jackpot = Math.random() < 0.25 ? 3 : 1;
      const rewards: UpgradeChoice[] = [];
      for (let i = 0; i < jackpot; i++) {
        const picks = this.generateUpgradeChoices();
        if (picks[0]) {
          this.applyUpgrade(picks[0]);
          rewards.push(picks[0]);
        }
      }
      this.paused = true;
      const bonusGold = Math.round((80 + this.level * 12) * this.getEffectiveGoldMult());
      this.runGold += bonusGold;
      this.callbacks.onChestOpen(rewards, bonusGold);
    }
  }

  private updateFx(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.trails.length - 1; i >= 0; i--) {
      this.trails[i].life -= dt;
      if (this.trails[i].life <= 0) this.trails.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y -= 34 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].life -= dt;
      if (this.arcs[i].life <= 0) this.arcs.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const pct = 1 - r.life / r.maxLife;
      r.radius = r.maxRadius * pct;
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
  }

  private finishRun(victory: boolean) {
    this.running = false;
    this.paused = false;
    platformSDK.gameplayStop();
    if (victory) platformSDK.happytime();

    const baseClearGold = victory ? Math.round(320 * this.stage.goldMult) : 0;
    const survivalGold = Math.round(this.timeSec * 1.8 * this.getEffectiveGoldMult());
    const totalGold = this.runGold + baseClearGold + survivalGold;
    const totalGems = this.runGems + (victory ? 45 * this.stage.id : Math.floor(this.timeSec / 45) * 10);
    const passXp = Math.round(40 + this.kills * 0.4 + this.bossesKilled * 60 + (victory ? 80 : 0));
    const score = Math.round(
      (this.kills * 25 + this.bossesKilled * 1500 + this.timeSec * 18 + (victory ? 3000 : 0)) *
        this.stage.goldMult
    );

    const summary: RunSummary = {
      victory,
      heroId: this.heroId,
      stageId: this.stage.id,
      stageName: this.stage.name,
      score,
      timeSurvivedSec: this.timeSec,
      levelReached: this.level,
      kills: this.kills,
      bossesKilled: this.bossesKilled,
      goldEarned: totalGold,
      gemsEarned: totalGems,
      passXpEarned: passXp,
      doubled: false,
      weapons: Array.from(this.weapons.entries()).map(([id, w]) => ({
        id,
        level: w.level,
        evolved: w.evolved,
        damage: Math.round(w.damage),
      })),
    };

    this.callbacks.onRunEnd(summary);
  }

  private emitHud() {
    const bossEntity = this.enemies.find((e) => e.kind === 'boss') || null;
    const waveNum = Math.floor(this.timeSec / 30) + 1;
    this.callbacks.onHudUpdate({
      heroId: this.heroId,
      hp: Math.ceil(this.hp),
      maxHp: Math.ceil(this.maxHp),
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      timeSec: this.timeSec,
      durationSec: this.stage.durationSec,
      kills: this.kills,
      gold: this.runGold,
      waveLabel: `WAVE ${waveNum}`,
      ultCharge: Math.floor(this.ultCharge),
      ultActiveSec: this.ultActiveSec,
      gameSpeed: this.gameSpeed,
      weapons: Array.from(this.weapons.entries()).map(([id, w]) => ({
        id,
        level: w.level,
        evolved: w.evolved,
      })),
      passives: Array.from(this.passives.entries()).map(([id, level]) => ({ id, level })),
      boss: bossEntity
        ? { name: bossEntity.name || 'SECTOR BOSS', hp: Math.max(0, Math.ceil(bossEntity.hp)), maxHp: Math.ceil(bossEntity.maxHp) }
        : null,
      bossWarning: this.bossWarningText,
      revivesLeft: this.revivesLeft,
    });
  }

  private render(tSec: number) {
    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;

    ctx.fillStyle = '#050812';
    ctx.fillRect(0, 0, w, h);

    const camX = this.running ? this.px : Math.cos(tSec * 0.15) * 260;
    const camY = this.running ? this.py : Math.sin(tSec * 0.12) * 200;
    const shakeX = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag : 0;
    const shakeY = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag : 0;

    // Layer 1: Cosmic Nebula Clouds (0.06x deep parallax)
    const nebTile = 1900;
    for (const nb of this.bgNebulae) {
      const nx = (((nb.x - camX * 0.06) % nebTile) + nebTile) % nebTile - 260;
      const ny = (((nb.y - camY * 0.06) % nebTile) + nebTile) % nebTile - 260;
      if (nx > -nb.size && nx < w + nb.size && ny > -nb.size && ny < h + nb.size) {
        ctx.drawImage(sprites.get(nb.key), nx - nb.size * 0.5, ny - nb.size * 0.5, nb.size, nb.size);
      }
    }

    // Layer 2: Twinkling Multi-Depth Starfield (colored stars!)
    for (const s of this.bgStars) {
      const sx = (((s.x - camX * s.depth) % w) + w) % w;
      const sy = (((s.y - camY * s.depth) % h) + h) % h;
      const tw = 0.72 + 0.28 * Math.sin(tSec * 2.4 + s.twinkle);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = s.color;
      ctx.fillRect(sx, sy, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    // Layer 3: Distant Planets & Ringed Gas Giants (0.14–0.18x parallax)
    const planetTile = 1950;
    for (const pl of this.bgPlanets) {
      const px = (((pl.x - camX * pl.depth) % planetTile) + planetTile) % planetTile - 180;
      const py = (((pl.y - camY * pl.depth) % planetTile) + planetTile) % planetTile - 180;
      if (px > -pl.size && px < w + pl.size && py > -pl.size && py < h + pl.size) {
        ctx.globalAlpha = 0.85;
        ctx.drawImage(sprites.get(pl.key), px - pl.size * 0.5, py - pl.size * 0.5, pl.size, pl.size);
      }
    }
    ctx.globalAlpha = 1;

    // Layer 4: Faint Tactical Star-Chart Grid (subtle so cosmos shines!)
    const gridSize = 80;
    const offsetX = ((-camX + shakeX) % gridSize + gridSize) % gridSize;
    const offsetY = ((-camY + shakeY) % gridSize + gridSize) % gridSize;
    ctx.strokeStyle = this.stage.gridColor;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = offsetX; x < w; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = offsetY; y < h; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Layer 5: Slowly Tumbling Space Asteroids (0.42x parallax)
    const astTile = 1600;
    ctx.globalAlpha = 0.38;
    for (const ast of this.bgAsteroids) {
      const ax = (((ast.x - camX * 0.42) % astTile) + astTile) % astTile - 80;
      const ay = (((ast.y - camY * 0.42) % astTile) + astTile) % astTile - 80;
      if (ax > -40 && ax < w + 40 && ay > -40 && ay < h + 40) {
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ast.phase + tSec * ast.rotSpd);
        ctx.drawImage(sprites.get(ast.key), -ast.size * 0.5, -ast.size * 0.5, ast.size, ast.size);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    if (!this.running) return;

    const viewHalfW = w * 0.5 + 90;
    const viewHalfH = h * 0.5 + 90;

    ctx.save();
    ctx.translate(w / 2 - camX + shakeX, h / 2 - camY + shakeY);

    // Cryo Field aura
    const frost = this.weapons.get('frost');
    if (frost) {
      const r = frost.evolved ? 210 : 105 + frost.level * 18;
      ctx.fillStyle = 'rgba(45, 212, 191, 0.11)';
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.px, this.py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Hero motion trails
    for (const tr of this.trails) {
      ctx.globalAlpha = Math.max(0, tr.life * 2.2);
      ctx.fillStyle = tr.color;
      const sz = 14 * (tr.life / 0.25);
      ctx.fillRect(tr.x - sz * 0.5, tr.y - sz * 0.5, sz, sz);
    }
    ctx.globalAlpha = 1;

    // Pickups (pre-baked sprites + viewport culling — zero shadowBlur/path churn!)
    const xpSSprite = sprites.get('xp_s');
    const xpMSprite = sprites.get('xp_m');
    const coinSprite = sprites.get('gold_coin');
    const chestSprite = sprites.get('chest');

    for (const p of this.pickups) {
      if (Math.abs(p.x - camX) > viewHalfW || Math.abs(p.y - camY) > viewHalfH) continue;
      const bob = Math.sin(p.bobPhase) * 2.2;
      if (p.kind === 'xp_s') {
        ctx.drawImage(xpSSprite, p.x - 8, p.y - 8 + bob, 16, 16);
      } else if (p.kind === 'xp_m' || p.kind === 'xp_l') {
        ctx.drawImage(xpMSprite, p.x - 10, p.y - 10 + bob, 20, 20);
      } else if (p.kind === 'gold') {
        ctx.drawImage(coinSprite, p.x - 8, p.y - 8 + bob, 16, 16);
      } else if (p.kind === 'heal') {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(p.x - 7, p.y - 7 + bob, 14, 14);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(p.x - 2, p.y - 5 + bob, 4, 10);
        ctx.fillRect(p.x - 5, p.y - 2 + bob, 10, 4);
      } else if (p.kind === 'magnet') {
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.arc(p.x, p.y + bob, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('M', p.x, p.y + bob);
      } else if (p.kind === 'chest') {
        ctx.drawImage(chestSprite, p.x - 22, p.y - 22 + bob, 44, 44);
      }
    }

    // Enemies using pre-baked normal / flash / slow sprites + viewport culling (ZERO ctx.filter GPU stalls!)
    for (const e of this.enemies) {
      if (Math.abs(e.x - camX) > viewHalfW + e.radius || Math.abs(e.y - camY) > viewHalfH + e.radius) continue;
      if (e.chargeState === 'telegraph') {
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + (e.chargeDirX || 0) * 200, e.y + (e.chargeDirY || 0) * 200);
        ctx.stroke();
        ctx.restore();
      }

      const variant = e.hitFlash > 0 ? 'flash' : e.slowTimer > 0 ? 'slow' : 'normal';
      const sprite = sprites.get(`enemy_${e.kind}`, variant);
      const drawSize = e.radius * 2.5;
      const half = drawSize * 0.5;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.kind === 'boss' ? tSec * 0.7 : e.angle);
      ctx.drawImage(sprite, -half, -half, drawSize, drawSize);
      ctx.restore();

      if (e.kind === 'elite' || (e.kind !== 'boss' && e.hp < e.maxHp && e.maxHp > 50)) {
        const bw = e.radius * 2;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw, 4);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
    }

    // Orbital blades (pre-baked glowing sprites — ZERO shadowBlur!)
    const blades = this.weapons.get('blades');
    if (blades) {
      const evo = blades.evolved;
      const count = evo ? 8 : Math.min(6, 1 + blades.level);
      const orbitR = evo ? 116 : 80 + blades.level * 6;
      const bladeSprite = sprites.get(evo ? 'blade_evo' : 'blade_normal');
      const bSize = evo ? 42 : 32;
      const bHalf = bSize * 0.5;
      const spin = tSec * 14;
      for (let i = 0; i < count; i++) {
        const a = this.bladeAngle + (i * Math.PI * 2) / count;
        const bx = this.px + Math.cos(a) * orbitR;
        const by = this.py + Math.sin(a) * orbitR;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(spin);
        ctx.drawImage(bladeSprite, -bHalf, -bHalf, bSize, bSize);
        ctx.restore();
      }
    }

    // Player Hero Sprite + Ultimate Aura
    const heroSprite = sprites.get(`hero_${this.heroId}`);
    const fa = Math.atan2(this.facingY, this.facingX);
    ctx.save();
    ctx.translate(this.px, this.py);
    if (this.ultActiveSec > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = HEROES[this.heroId].accentColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 28 + Math.sin(tSec * 16) * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const blink = this.invulnTimer > 0 && this.ultActiveSec <= 0 && Math.floor(tSec * 20) % 2 === 0;
    ctx.globalAlpha = blink ? 0.45 : 1;
    ctx.rotate(fa);
    ctx.drawImage(heroSprite, -24, -24, 48, 48);
    ctx.restore();

    // Player world HP bar
    const hpW = 42;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(this.px - hpW / 2, this.py + 24, hpW, 5);
    const hpPct = Math.max(0, this.hp / this.maxHp);
    ctx.fillStyle = hpPct > 0.45 ? '#22c55e' : hpPct > 0.2 ? '#facc15' : '#ef4444';
    ctx.fillRect(this.px - hpW / 2, this.py + 24, hpW * hpPct, 5);

    // Additive Bloom Pass for Lasers, Shockwaves, Projectiles & Glow Particles!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const bm of this.beams) {
      const alpha = Math.max(0, bm.life / bm.maxLife);
      ctx.globalAlpha = alpha * 0.85;
      const grad = ctx.createRadialGradient(bm.x, bm.y, 4, bm.x, bm.y, bm.radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, bm.color);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bm.x, bm.y, bm.radius, 0, Math.PI * 2);
      ctx.fill();

      // Vertical sky beam column
      ctx.fillStyle = bm.color;
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillRect(bm.x - bm.radius * 0.28, bm.y - 700, bm.radius * 0.56, 700);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillRect(bm.x - bm.radius * 0.1, bm.y - 700, bm.radius * 0.2, 700);
    }

    for (const r of this.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    const glowCyan = sprites.get('glow_cyan');
    const glowGold = sprites.get('glow_gold');
    const glowPink = sprites.get('glow_pink');
    const glowRed = sprites.get('glow_red');
    for (const p of this.projectiles) {
      if (Math.abs(p.x - camX) > viewHalfW || Math.abs(p.y - camY) > viewHalfH) continue;
      const orb =
        p.color === '#fbbf24'
          ? glowGold
          : p.color === '#fb7185'
            ? glowPink
            : p.color === '#f43f5e'
              ? glowRed
              : glowCyan;
      const sz = p.radius * 4.2;
      ctx.globalAlpha = 1;
      ctx.drawImage(orb, p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
    }

    for (const arc of this.arcs) {
      ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      arc.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x + (Math.random() - 0.5) * 8, pt.y + (Math.random() - 0.5) * 8);
      });
      ctx.stroke();
    }

    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }

    ctx.restore();

    // Floating Damage Numbers
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.font = `800 ${t.size}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Screen-space damage & ultimate vignette shaders
    if (this.hurtFlashAlpha > 0) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.65);
      vg.addColorStop(0, 'rgba(239, 68, 68, 0)');
      vg.addColorStop(1, `rgba(239, 68, 68, ${this.hurtFlashAlpha})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.ultFlashAlpha > 0) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.7);
      vg.addColorStop(0, 'rgba(56, 189, 248, 0)');
      vg.addColorStop(1, `rgba(56, 189, 248, ${this.ultFlashAlpha})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    // Tactical Radar Minimap (shows enemy distribution, Elites, Bosses, and Chests)
    this.renderMinimap(ctx, w, tSec);

    // Virtual Joystick Visual
    if (this.joyActive && !this.paused) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.joyOriginX, this.joyOriginY, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.beginPath();
      ctx.arc(this.joyCurX, this.joyCurY, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderMinimap(ctx: CanvasRenderingContext2D, viewW: number, tSec: number) {
    const r = viewW < 560 ? 44 : 54;
    const cx = viewW - r - 14;
    const cy = 76 + r;
    const radarRange = 1100;
    const scale = (r - 4) / radarRange;

    ctx.save();

    // Dark translucent radar disc
    ctx.fillStyle = 'rgba(7, 12, 24, 0.78)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle range rings & crosshairs
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.moveTo(cx - r + 4, cy);
    ctx.lineTo(cx + r - 4, cy);
    ctx.moveTo(cx, cy - r + 4);
    ctx.lineTo(cx, cy + r - 4);
    ctx.stroke();

    // Outer radar bezel
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Important pickups (Chests, Magnets, Medkits)
    for (const p of this.pickups) {
      if (p.kind !== 'chest' && p.kind !== 'magnet' && p.kind !== 'heal') continue;
      let dx = (p.x - this.px) * scale;
      let dy = (p.y - this.py) * scale;
      const d = Math.hypot(dx, dy);
      if (d > r - 5) {
        if (p.kind !== 'chest') continue;
        dx = (dx / d) * (r - 5);
        dy = (dy / d) * (r - 5);
      }
      ctx.fillStyle = p.kind === 'chest' ? '#fbbf24' : p.kind === 'magnet' ? '#2dd4bf' : '#4ade80';
      const sz = p.kind === 'chest' ? 5 : 3.2;
      ctx.fillRect(cx + dx - sz * 0.5, cy + dy - sz * 0.5, sz, sz);
    }

    // Enemy distribution blips
    const maxR = r - 4;
    const maxR2 = maxR * maxR;
    for (const e of this.enemies) {
      let dx = (e.x - this.px) * scale;
      let dy = (e.y - this.py) * scale;
      const d2 = dx * dx + dy * dy;

      if (e.kind === 'boss') {
        if (d2 > maxR2) {
          const d = Math.sqrt(d2);
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        const pulse = 5 + Math.sin(tSec * 10) * 1.5;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (e.kind === 'elite') {
        if (d2 > maxR2) {
          const d = Math.sqrt(d2);
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx + dx - 2.5, cy + dy - 2.5, 5, 5);
      } else if (d2 <= maxR2) {
        ctx.fillStyle = e.kind === 'shooter' ? '#38bdf8' : e.kind === 'charger' ? '#e879f9' : '#fb7185';
        ctx.fillRect(cx + dx - 1.3, cy + dy - 1.3, 2.6, 2.6);
      }
    }

    // Player center indicator (directional arrow)
    const fa = Math.atan2(this.facingY, this.facingX);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(fa);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3.5, -3);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-3.5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }
}
