import {
  GEAR_TEMPLATES,
  HEROES,
  PASS_TIERS,
  QUESTS,
  RARITY_CONFIG,
  SHOP_OFFERS,
  TALENTS,
} from './config';
import { ComputedHeroStats, GearItem, GearSlot, HeroId, Rarity, RunSummary, SaveState } from './types';

const SAVE_KEY = 'nova_swarm_save_v1';
const ENERGY_REGEN_MS = 60_000;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function randomPlayerId(): string {
  return `plr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createInitialSave(): SaveState {
  const starterWeapon: GearItem = {
    uid: 'gear_starter_1',
    templateId: 'w_pulse',
    name: 'Valkyrie Pulse Rifle',
    slot: 'weapon',
    rarity: 'common',
    icon: '🔫',
    atkBonus: 14,
    hpBonus: 0,
    speedBonus: 0,
    critBonus: 3,
    level: 1,
  };

  return {
    playerId: randomPlayerId(),
    callsign: `CMD-${Math.floor(1000 + Math.random() * 9000)}`,
    selectedHero: 'nova',
    unlockedHeroes: { nova: true, valkyrie: false, titan: false },
    gold: 450,
    gems: 320,
    energy: 30,
    maxEnergy: 30,
    lastEnergyTs: Date.now(),
    selectedStage: 1,
    highestStageCleared: 0,
    talents: {},
    inventory: [starterWeapon],
    equipped: { weapon: starterWeapon.uid },
    pityCounter: 0,
    totalCratesOpened: 0,
    stats: {
      totalKills: 0,
      totalRuns: 0,
      totalBosses: 0,
      highestLevel: 1,
      bestSurvivalSec: 0,
      bestScore: 0,
    },
    claimedQuests: {},
    passXp: 0,
    passPremiumUnlocked: false,
    claimedPassFree: {},
    claimedPassPremium: {},
    purchasedOffers: {},
    lastDailyGiftDate: '',
    soundEnabled: true,
  };
}

export class SaveManager {
  state: SaveState;
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.state = this.load();
    this.refreshEnergy();
  }

  private load(): SaveState {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createInitialSave();
      const parsed = JSON.parse(raw) as Partial<SaveState>;
      const base = createInitialSave();
      return {
        ...base,
        ...parsed,
        playerId: parsed.playerId || base.playerId,
        callsign: parsed.callsign || base.callsign,
        selectedHero: parsed.selectedHero && HEROES[parsed.selectedHero] ? parsed.selectedHero : 'nova',
        unlockedHeroes: { ...base.unlockedHeroes, ...(parsed.unlockedHeroes || {}), nova: true },
        stats: { ...base.stats, ...(parsed.stats || {}) },
        talents: parsed.talents || {},
        inventory: Array.isArray(parsed.inventory) && parsed.inventory.length > 0 ? parsed.inventory : base.inventory,
        equipped: parsed.equipped || base.equipped,
        claimedQuests: parsed.claimedQuests || {},
        claimedPassFree: parsed.claimedPassFree || {},
        claimedPassPremium: parsed.claimedPassPremium || {},
        purchasedOffers: parsed.purchasedOffers || {},
      };
    } catch {
      return createInitialSave();
    }
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore quota errors
    }
    this.listeners.forEach((fn) => fn());
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setCallsign(name: string) {
    const clean = name.trim().replace(/[^a-zA-Z0-9_\- ]/g, '').slice(0, 18);
    if (!clean) return;
    this.state.callsign = clean.toUpperCase();
    this.save();
  }

  selectHero(heroId: HeroId): boolean {
    if (!this.state.unlockedHeroes[heroId]) return false;
    this.state.selectedHero = heroId;
    this.save();
    return true;
  }

  unlockHero(heroId: HeroId, currency: 'gold' | 'gems'): boolean {
    const def = HEROES[heroId];
    if (!def || this.state.unlockedHeroes[heroId]) return false;
    if (currency === 'gold') {
      if (this.state.gold < def.unlockCostGold) return false;
      this.state.gold -= def.unlockCostGold;
    } else {
      if (this.state.gems < def.unlockCostGems) return false;
      this.state.gems -= def.unlockCostGems;
    }
    this.state.unlockedHeroes[heroId] = true;
    this.state.selectedHero = heroId;
    this.save();
    return true;
  }

  refreshEnergy() {
    if (this.state.energy >= this.state.maxEnergy) {
      this.state.lastEnergyTs = Date.now();
      return;
    }
    const elapsed = Date.now() - this.state.lastEnergyTs;
    const gained = Math.floor(elapsed / ENERGY_REGEN_MS);
    if (gained > 0) {
      this.state.energy = Math.min(this.state.maxEnergy, this.state.energy + gained);
      this.state.lastEnergyTs = Date.now() - (elapsed % ENERGY_REGEN_MS);
      this.save();
    }
  }

  spendEnergy(cost: number): boolean {
    this.refreshEnergy();
    if (this.state.energy < cost) return false;
    this.state.energy -= cost;
    this.state.lastEnergyTs = Date.now();
    this.save();
    return true;
  }

  getTalentCost(talentId: string): number {
    const def = TALENTS.find((t) => t.id === talentId);
    if (!def) return 999999;
    const lvl = this.state.talents[talentId] || 0;
    return Math.round(def.baseCost * Math.pow(def.costScale, lvl));
  }

  upgradeTalent(talentId: string): boolean {
    const def = TALENTS.find((t) => t.id === talentId);
    if (!def) return false;
    const lvl = this.state.talents[talentId] || 0;
    if (lvl >= def.maxLevel) return false;
    const cost = this.getTalentCost(talentId);
    if (this.state.gold < cost) return false;
    this.state.gold -= cost;
    this.state.talents[talentId] = lvl + 1;
    this.save();
    return true;
  }

  getHeroStats(): ComputedHeroStats {
    const hero = HEROES[this.state.selectedHero] || HEROES.nova;
    const t = this.state.talents;
    let atkPct = (t['atk'] || 0) * 8 + hero.bonusAtkPct;
    let bonusHp = (t['hp'] || 0) * 25;
    let armor = (t['armor'] || 0) * 2 + hero.bonusArmor;
    let speedPct = (t['speed'] || 0) * 4 + hero.bonusSpeedPct;
    let critChance = 0.08 + (t['crit'] || 0) * 0.03 + hero.bonusCritPct / 100;
    const goldMult = 1 + (t['greed'] || 0) * 0.1;
    const magnetRadius = 130 + (t['magnet'] || 0) * 14;

    for (const slot of ['weapon', 'armor', 'core', 'boots'] as GearSlot[]) {
      const uid = this.state.equipped[slot];
      if (!uid) continue;
      const item = this.state.inventory.find((g) => g.uid === uid);
      if (!item) continue;
      atkPct += item.atkBonus;
      bonusHp += item.hpBonus;
      speedPct += item.speedBonus;
      critChance += item.critBonus / 100;
    }

    const maxHp = Math.round((120 + bonusHp) * (1 + hero.bonusHpPct / 100));
    const atkMult = 1 + atkPct / 100;
    const moveSpeed = 370 * (1 + speedPct / 100);
    const powerScore = Math.round(
      maxHp * 1.1 + atkMult * 180 + armor * 18 + critChance * 400 + speedPct * 3 + hero.bonusHastePct * 5
    );

    return {
      heroId: hero.id,
      maxHp,
      atkMult,
      hasteBonus: hero.bonusHastePct / 100,
      moveSpeed,
      armor,
      critChance: Math.min(0.8, critChance),
      critMult: 1.75,
      magnetRadius,
      goldMult,
      startRevives: 1,
      powerScore,
    };
  }

  rollCrate(tier: 'basic' | 'epic' | 's_tier', free = false): GearItem | null {
    const gemCost = tier === 'basic' ? 80 : tier === 'epic' ? 180 : 300;
    if (!free) {
      if (this.state.gems < gemCost) return null;
      this.state.gems -= gemCost;
    }

    this.state.totalCratesOpened += 1;
    this.state.pityCounter += 1;

    let rarity: Rarity = 'common';
    if (this.state.pityCounter >= 10) {
      rarity = 'legendary';
      this.state.pityCounter = 0;
    } else {
      const r = Math.random();
      if (tier === 's_tier') {
        if (r < 0.25) {
          rarity = 'legendary';
          this.state.pityCounter = 0;
        } else if (r < 0.72) {
          rarity = 'epic';
        } else {
          rarity = 'rare';
        }
      } else if (tier === 'epic') {
        if (r < 0.08) {
          rarity = 'legendary';
          this.state.pityCounter = 0;
        } else if (r < 0.42) {
          rarity = 'epic';
        } else if (r < 0.85) {
          rarity = 'rare';
        } else {
          rarity = 'common';
        }
      } else {
        if (r < 0.02) {
          rarity = 'legendary';
          this.state.pityCounter = 0;
        } else if (r < 0.14) {
          rarity = 'epic';
        } else if (r < 0.45) {
          rarity = 'rare';
        } else {
          rarity = 'common';
        }
      }
    }

    const tpl = GEAR_TEMPLATES[Math.floor(Math.random() * GEAR_TEMPLATES.length)];
    const mult = RARITY_CONFIG[rarity].mult;
    const item: GearItem = {
      uid: `gear_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      templateId: tpl.templateId,
      name: tpl.name,
      slot: tpl.slot,
      rarity,
      icon: tpl.icon,
      atkBonus: Math.round(tpl.baseAtk * mult),
      hpBonus: Math.round(tpl.baseHp * mult),
      speedBonus: Math.round(tpl.baseSpeed * mult),
      critBonus: Math.round(tpl.baseCrit * mult),
      level: 1,
    };

    this.state.inventory.unshift(item);

    if (!this.state.equipped[item.slot]) {
      this.state.equipped[item.slot] = item.uid;
    }
    this.save();
    return item;
  }

  equipGear(uid: string) {
    const item = this.state.inventory.find((g) => g.uid === uid);
    if (!item) return;
    this.state.equipped[item.slot] = item.uid;
    this.save();
  }

  salvageGear(uid: string): number {
    const idx = this.state.inventory.findIndex((g) => g.uid === uid);
    if (idx === -1) return 0;
    const item = this.state.inventory[idx];
    if (this.state.equipped[item.slot] === uid) return 0;
    const gold = RARITY_CONFIG[item.rarity].sellGold;
    this.state.inventory.splice(idx, 1);
    this.state.gold += gold;
    this.save();
    return gold;
  }

  recordRun(summary: RunSummary) {
    this.state.gold += summary.goldEarned;
    this.state.gems += summary.gemsEarned;
    this.state.passXp += summary.passXpEarned;
    this.state.stats.totalKills += summary.kills;
    this.state.stats.totalRuns += 1;
    this.state.stats.totalBosses += summary.bossesKilled;
    this.state.stats.highestLevel = Math.max(this.state.stats.highestLevel, summary.levelReached);
    this.state.stats.bestSurvivalSec = Math.max(
      this.state.stats.bestSurvivalSec,
      Math.floor(summary.timeSurvivedSec)
    );
    this.state.stats.bestScore = Math.max(this.state.stats.bestScore || 0, summary.score);
    if (summary.victory && summary.stageId > this.state.highestStageCleared) {
      this.state.highestStageCleared = summary.stageId;
    }
    this.save();
  }

  doubleRunRewards(summary: RunSummary) {
    if (summary.doubled) return;
    summary.doubled = true;
    this.state.gold += summary.goldEarned;
    this.state.gems += summary.gemsEarned;
    summary.goldEarned *= 2;
    summary.gemsEarned *= 2;
    this.save();
  }

  getQuestProgress(metric: string): number {
    switch (metric) {
      case 'kills':
        return this.state.stats.totalKills;
      case 'runs':
        return this.state.stats.totalRuns;
      case 'bosses':
        return this.state.stats.totalBosses;
      case 'level':
        return this.state.stats.highestLevel;
      case 'crates':
        return this.state.totalCratesOpened;
      default:
        return 0;
    }
  }

  claimQuest(questId: string): boolean {
    const q = QUESTS.find((x) => x.id === questId);
    if (!q || this.state.claimedQuests[questId]) return false;
    if (this.getQuestProgress(q.metric) < q.target) return false;
    this.state.claimedQuests[questId] = true;
    this.state.gold += q.rewardGold;
    this.state.gems += q.rewardGems;
    this.state.passXp += 60;
    this.save();
    return true;
  }

  claimPassReward(tier: number, track: 'free' | 'premium'): { crateItem?: GearItem } | null {
    const def = PASS_TIERS.find((p) => p.tier === tier);
    if (!def || this.state.passXp < def.xpRequired) return null;
    if (track === 'free') {
      if (this.state.claimedPassFree[tier]) return null;
      this.state.claimedPassFree[tier] = true;
      const r = def.freeReward;
      if (r.type === 'gold') this.state.gold += r.amount;
      if (r.type === 'gems') this.state.gems += r.amount;
      if (r.type === 'energy') this.state.energy = Math.min(this.state.maxEnergy + 20, this.state.energy + r.amount);
      this.save();
      return {};
    } else {
      if (!this.state.passPremiumUnlocked || this.state.claimedPassPremium[tier]) return null;
      this.state.claimedPassPremium[tier] = true;
      const r = def.premiumReward;
      let crateItem: GearItem | undefined;
      if (r.type === 'gold') this.state.gold += r.amount;
      if (r.type === 'gems') this.state.gems += r.amount;
      if (r.type === 'crate') {
        for (let i = 0; i < r.amount; i++) {
          crateItem = this.rollCrate('epic', true) || crateItem;
        }
      }
      this.save();
      return { crateItem };
    }
  }

  unlockPremiumPass() {
    this.state.passPremiumUnlocked = true;
    this.save();
  }

  canClaimDailyGift(): boolean {
    return this.state.lastDailyGiftDate !== todayKey();
  }

  claimDailyGift(): boolean {
    if (!this.canClaimDailyGift()) return false;
    this.state.lastDailyGiftDate = todayKey();
    this.state.gems += 100;
    this.state.gold += 500;
    this.save();
    return true;
  }

  buyShopOffer(offerId: string): { ok: boolean; crateItem?: GearItem } {
    const offer = SHOP_OFFERS.find((o) => o.id === offerId);
    if (!offer) return { ok: false };
    if (offer.oneTime && this.state.purchasedOffers[offerId]) return { ok: false };
    if (offer.currency === 'gems') {
      if (this.state.gems < offer.cost) return { ok: false };
      this.state.gems -= offer.cost;
    }
    if (offer.oneTime) {
      this.state.purchasedOffers[offerId] = true;
    }
    if (offer.rewards.gold) this.state.gold += offer.rewards.gold;
    if (offer.rewards.gems) this.state.gems += offer.rewards.gems;
    if (offer.rewards.energy) {
      this.state.energy = Math.min(this.state.maxEnergy + 20, this.state.energy + offer.rewards.energy);
    }
    let crateItem: GearItem | undefined;
    if (offer.rewards.crate) {
      crateItem = this.rollCrate(offer.rewards.crate, true) || undefined;
    }
    this.save();
    return { ok: true, crateItem };
  }

  getClaimableBadgeCount(): number {
    let count = 0;
    for (const q of QUESTS) {
      if (!this.state.claimedQuests[q.id] && this.getQuestProgress(q.metric) >= q.target) {
        count++;
      }
    }
    for (const p of PASS_TIERS) {
      if (this.state.passXp >= p.xpRequired) {
        if (!this.state.claimedPassFree[p.tier]) count++;
        if (this.state.passPremiumUnlocked && !this.state.claimedPassPremium[p.tier]) count++;
      }
    }
    return count;
  }
}
