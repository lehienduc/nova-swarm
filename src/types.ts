export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export type HeroId = 'nova' | 'valkyrie' | 'titan';

export type WeaponId =
  | 'plasma'
  | 'blades'
  | 'lightning'
  | 'nova'
  | 'missiles'
  | 'frost';

export type PassiveId =
  | 'might'
  | 'haste'
  | 'vitality'
  | 'magnet'
  | 'crit'
  | 'greed';

export type GearSlot = 'weapon' | 'armor' | 'core' | 'boots';

export interface HeroDef {
  id: HeroId;
  name: string;
  codename: string;
  title: string;
  accentColor: string;
  secondaryColor: string;
  startingWeapon: WeaponId;
  passiveLabel: string;
  ultimateName: string;
  ultimateIcon: string;
  ultimateDesc: string;
  bonusHpPct: number;
  bonusAtkPct: number;
  bonusSpeedPct: number;
  bonusCritPct: number;
  bonusArmor: number;
  bonusHastePct: number;
  unlockCostGold: number;
  unlockCostGems: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  evoName: string;
  evoPassive: PassiveId;
  icon: string;
  color: string;
  description: string;
  evoDescription: string;
  levelDescriptions: string[];
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  icon: string;
  color: string;
  description: string;
  perLevelText: string;
  maxLevel: number;
}

export interface UpgradeChoice {
  kind: 'weapon' | 'passive' | 'evo' | 'heal';
  id: string;
  name: string;
  icon: string;
  color: string;
  level: number;
  maxLevel: number;
  description: string;
  rarity: Rarity;
  isNew?: boolean;
  synergyHint?: string;
}

export interface TalentDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costScale: number;
  statPerLevel: number;
  unit: string;
}

export interface GearItem {
  uid: string;
  templateId: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  icon: string;
  atkBonus: number;
  hpBonus: number;
  speedBonus: number;
  critBonus: number;
  level: number;
}

export interface QuestDef {
  id: string;
  title: string;
  metric: 'kills' | 'runs' | 'bosses' | 'level' | 'crates';
  target: number;
  rewardGold: number;
  rewardGems: number;
}

export interface PassTierDef {
  tier: number;
  xpRequired: number;
  freeReward: { type: 'gold' | 'gems' | 'energy'; amount: number };
  premiumReward: { type: 'gold' | 'gems' | 'crate'; amount: number };
}

export interface ShopOffer {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  icon: string;
  priceLabel: string;
  currency: 'free' | 'gems' | 'usd_sim';
  cost: number;
  stripeEnvKey?: string;
  rewards: { gold?: number; gems?: number; energy?: number; crate?: 'epic' | 's_tier' };
  oneTime?: boolean;
}

export interface StageDef {
  id: number;
  name: string;
  subtitle: string;
  durationSec: number;
  hpMult: number;
  dmgMult: number;
  goldMult: number;
  accentColor: string;
  gridColor: string;
}

export interface LeaderboardEntry {
  id: string;
  player_id?: string;
  callsign: string;
  hero_id: HeroId;
  stage_id: number;
  score: number;
  kills: number;
  survival_sec: number;
  power_score: number;
  created_at: string;
  isLocalPlayer?: boolean;
}

export interface SaveState {
  playerId: string;
  callsign: string;
  selectedHero: HeroId;
  unlockedHeroes: Record<HeroId, boolean>;
  gold: number;
  gems: number;
  energy: number;
  maxEnergy: number;
  lastEnergyTs: number;
  selectedStage: number;
  highestStageCleared: number;
  talents: Record<string, number>;
  inventory: GearItem[];
  equipped: Partial<Record<GearSlot, string>>;
  pityCounter: number;
  totalCratesOpened: number;
  stats: {
    totalKills: number;
    totalRuns: number;
    totalBosses: number;
    highestLevel: number;
    bestSurvivalSec: number;
    bestScore: number;
  };
  claimedQuests: Record<string, boolean>;
  passXp: number;
  passPremiumUnlocked: boolean;
  claimedPassFree: Record<number, boolean>;
  claimedPassPremium: Record<number, boolean>;
  purchasedOffers: Record<string, boolean>;
  lastDailyGiftDate: string;
  soundEnabled: boolean;
}

export interface ComputedHeroStats {
  heroId: HeroId;
  maxHp: number;
  atkMult: number;
  hasteBonus: number;
  moveSpeed: number;
  armor: number;
  critChance: number;
  critMult: number;
  magnetRadius: number;
  goldMult: number;
  startRevives: number;
  powerScore: number;
}

export interface RunSummary {
  victory: boolean;
  heroId: HeroId;
  stageId: number;
  stageName: string;
  score: number;
  timeSurvivedSec: number;
  levelReached: number;
  kills: number;
  bossesKilled: number;
  goldEarned: number;
  gemsEarned: number;
  passXpEarned: number;
  doubled: boolean;
  weapons: Array<{ id: WeaponId; level: number; evolved: boolean; damage: number }>;
}

export interface HudSnapshot {
  heroId: HeroId;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  timeSec: number;
  durationSec: number;
  kills: number;
  gold: number;
  waveLabel: string;
  ultCharge: number; // 0 to 100
  ultActiveSec: number;
  gameSpeed: number;
  weapons: Array<{ id: WeaponId; level: number; evolved: boolean }>;
  passives: Array<{ id: PassiveId; level: number }>;
  boss: { name: string; hp: number; maxHp: number } | null;
  bossWarning: string | null;
  revivesLeft: number;
}
