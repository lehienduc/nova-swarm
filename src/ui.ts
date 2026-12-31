import { sfx } from './audio';
import {
  HEROES,
  HERO_LIST,
  PASSIVES,
  PASS_TIERS,
  QUESTS,
  RARITY_CONFIG,
  SHOP_OFFERS,
  STAGES,
  TALENTS,
  WEAPONS,
} from './config';
import { GameEngine } from './engine';
import { leaderboard } from './leaderboard';
import { platformSDK } from './sdk';
import { SaveManager } from './storage';
import { GearItem, GearSlot, HeroId, HudSnapshot, RunSummary, UpgradeChoice } from './types';

type LobbyTab = 'battle' | 'talents' | 'gear' | 'quests' | 'ranks' | 'shop';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function fmtAgo(iso?: string): string {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export class GameUI {
  private root: HTMLElement;
  private save: SaveManager;
  private engine: GameEngine;

  private activeTab: LobbyTab = 'battle';
  private inGame = false;
  private hud: HudSnapshot | null = null;
  private modalHtml = '';
  private toastMsg = '';
  private toastTimer = 0;

  private pendingChoices: UpgradeChoice[] = [];
  private selectedChoiceIdx = 0;
  private activeModalKind: 'none' | 'levelup' | 'chest' | 'pause' | 'revive' | 'summary' | 'ad' = 'none';
  private pendingSummary: RunSummary | null = null;

  constructor(root: HTMLElement, save: SaveManager, engine: GameEngine) {
    this.root = root;
    this.save = save;
    this.engine = engine;
    sfx.setEnabled(this.save.state.soundEnabled);

    this.save.subscribe(() => {
      if (!this.inGame) this.renderLobby();
    });

    this.root.addEventListener('click', (e) => this.handleClick(e));
    window.addEventListener('keydown', (e) => this.handleKeyDown(e));
    this.renderLobby();
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (!this.inGame) return;
    const key = e.key;

    if (this.activeModalKind === 'levelup' && this.pendingChoices.length > 0) {
      const len = this.pendingChoices.length;
      if (key === 'ArrowLeft' || key === 'ArrowUp' || key.toLowerCase() === 'a') {
        e.preventDefault();
        this.selectedChoiceIdx = (this.selectedChoiceIdx + len - 1) % len;
        sfx.click();
        this.modalHtml = this.buildLevelUpModal(this.pendingChoices);
        this.renderHud();
      } else if (key === 'ArrowRight' || key === 'ArrowDown' || key.toLowerCase() === 'd') {
        e.preventDefault();
        this.selectedChoiceIdx = (this.selectedChoiceIdx + 1) % len;
        sfx.click();
        this.modalHtml = this.buildLevelUpModal(this.pendingChoices);
        this.renderHud();
      } else if (key === 'Enter' || key === ' ') {
        e.preventDefault();
        this.pickUpgradeByIndex(this.selectedChoiceIdx);
      } else if (key === '1' || key === '2' || key === '3') {
        const idx = Number(key) - 1;
        if (idx >= 0 && idx < len) {
          e.preventDefault();
          this.pickUpgradeByIndex(idx);
        }
      }
      return;
    }

    if (this.activeModalKind === 'chest' && (key === 'Enter' || key === ' ' || key === 'Escape')) {
      e.preventDefault();
      this.activeModalKind = 'none';
      this.modalHtml = '';
      this.engine.setPaused(false);
      this.renderHud();
      return;
    }

    if (this.activeModalKind === 'pause' && (key === 'Escape' || key === 'Enter')) {
      e.preventDefault();
      this.activeModalKind = 'none';
      this.modalHtml = '';
      this.engine.setPaused(false);
      this.renderHud();
      return;
    }

    if (this.activeModalKind === 'none' && key === 'Escape') {
      e.preventDefault();
      this.openPauseModal();
    }
  }

  private pickUpgradeByIndex(idx: number) {
    const choice = this.pendingChoices[idx];
    if (!choice) return;
    sfx.click();
    this.pendingChoices = [];
    this.activeModalKind = 'none';
    this.modalHtml = '';
    this.engine.applyUpgrade(choice);
  }

  private openPauseModal() {
    this.engine.setPaused(true);
    this.activeModalKind = 'pause';
    this.modalHtml = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2 class="modal-title">GAME PAUSED</h2>
          <div class="modal-actions-col">
            <button class="btn-primary btn-full" data-action="resume-game">RESUME BATTLE [ESC]</button>
            <button class="btn-ghost btn-full" data-action="quit-to-lobby">Abandon Run</button>
          </div>
        </div>
      </div>
    `;
    this.renderHud();
  }

  showToast(msg: string) {
    this.toastMsg = msg;
    clearTimeout(this.toastTimer);
    this.updateToastEl();
    this.toastTimer = window.setTimeout(() => {
      this.toastMsg = '';
      this.updateToastEl();
    }, 2400);
  }

  private updateToastEl() {
    let el = document.getElementById('ns-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ns-toast';
      el.className = 'ns-toast';
      document.body.appendChild(el);
    }
    el.textContent = this.toastMsg;
    el.classList.toggle('visible', Boolean(this.toastMsg));
  }

  onHudUpdate(hud: HudSnapshot) {
    this.hud = hud;
    if (this.inGame) this.renderHud();
  }

  onLevelUp(choices: UpgradeChoice[]) {
    this.pendingChoices = choices;
    this.selectedChoiceIdx = 0;
    this.activeModalKind = 'levelup';
    this.modalHtml = this.buildLevelUpModal(choices);
    this.renderHud();
  }

  onChestOpen(rewards: UpgradeChoice[], bonusGold: number) {
    this.activeModalKind = 'chest';
    this.modalHtml = `
      <div class="modal-backdrop">
        <div class="modal-card modal-gold">
          <div class="modal-badge">SUPPLY CHEST JACKPOT</div>
          <h2 class="modal-title">${rewards.length > 1 ? 'TRIPLE UPGRADE!' : 'ELITE LOOT!'}</h2>
          <div class="chest-rewards">
            ${rewards
              .map(
                (r) => `
              <div class="chest-row">
                <span class="chest-icon">${r.icon}</span>
                <div>
                  <div class="chest-name">${r.name} <span class="lvl-pill">Lv.${r.level}</span></div>
                  <div class="chest-desc">${r.description}</div>
                </div>
              </div>
            `
              )
              .join('')}
            <div class="chest-row gold-row">
              <span class="chest-icon">🪙</span>
              <div>
                <div class="chest-name">+${fmtNum(bonusGold)} Gold</div>
                <div class="chest-desc">Bonus combat salvage</div>
              </div>
            </div>
          </div>
          <button class="btn-primary btn-full" data-action="close-chest">CLAIM & CONTINUE</button>
        </div>
      </div>
    `;
    this.renderHud();
  }

  onRevivePrompt(revivesLeft: number) {
    this.activeModalKind = 'revive';
    this.modalHtml = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-badge danger">CRITICAL HULL FAILURE</div>
          <h2 class="modal-title">SECOND WIND?</h2>
          <p class="modal-sub">Revive with 100% HP & blast nearby enemies! (${revivesLeft} left)</p>
          <div class="modal-actions-col">
            <button class="btn-primary btn-full" data-action="revive-ad">🎬 Watch Ad — FREE REVIVE</button>
            <button class="btn-gem btn-full" data-action="revive-gems">💎 Spend 30 Gems to Revive</button>
            <button class="btn-ghost btn-full" data-action="forfeit-run">End Run & Collect Loot</button>
          </div>
        </div>
      </div>
    `;
    this.renderHud();
  }

  onRunEnd(summary: RunSummary) {
    this.pendingSummary = summary;
    this.save.recordRun(summary);

    // Automatically submit score to Supabase / Local Season Leaderboard
    const stats = this.save.getHeroStats();
    leaderboard
      .submitScore({
        playerId: this.save.state.playerId,
        callsign: this.save.state.callsign,
        heroId: summary.heroId,
        stageId: summary.stageId,
        score: summary.score,
        kills: summary.kills,
        survivalSec: summary.timeSurvivedSec,
        powerScore: stats.powerScore,
      })
      .catch(() => {});

    this.activeModalKind = 'summary';
    this.modalHtml = this.buildSummaryModal(summary);
    this.renderHud();
  }

  private buildLevelUpModal(choices: UpgradeChoice[]): string {
    return `
      <div class="modal-backdrop">
        <div class="modal-card modal-wide">
          <div class="modal-badge">LEVEL UP · LV.${this.hud?.level || 2}</div>
          <h2 class="modal-title">SELECT AN UPGRADE</h2>
          <div class="kbd-hint">Use <b>← →</b> + <b>ENTER</b> or press <b>1 / 2 / 3</b></div>
          <div class="choice-grid">
            ${choices
              .map((c, idx) => {
                const rc = RARITY_CONFIG[c.rarity];
                const focused = idx === this.selectedChoiceIdx;
                return `
                  <button class="choice-card rarity-${c.rarity} ${focused ? 'kbd-focused' : ''}" data-action="pick-upgrade" data-idx="${idx}" style="--accent:${rc.color}">
                    <div class="choice-top">
                      <span class="choice-rarity" style="color:${rc.color}">[${idx + 1}] ${c.kind === 'evo' ? '⚡ EVOLUTION' : c.isNew ? 'NEW' : rc.label}</span>
                      <span class="choice-lvl">Lv.${c.level}/${c.maxLevel}</span>
                    </div>
                    <div class="choice-icon">${c.icon}</div>
                    <div class="choice-name">${c.name}</div>
                    <div class="choice-desc">${c.description}</div>
                    ${c.synergyHint ? `<div class="choice-synergy">${c.synergyHint}</div>` : ''}
                  </button>
                `;
              })
              .join('')}
          </div>
          <div class="modal-footer-row">
            <button class="btn-ghost" data-action="reroll-ad">🎬 Free Reroll (Ad)</button>
            <button class="btn-gem" data-action="reroll-gems">💎 Reroll (20 Gems)</button>
          </div>
        </div>
      </div>
    `;
  }

  private buildSummaryModal(s: RunSummary): string {
    const topWeapons = [...s.weapons].sort((a, b) => b.damage - a.damage);
    const maxDmg = Math.max(1, topWeapons[0]?.damage || 1);
    return `
      <div class="modal-backdrop">
        <div class="modal-card modal-wide">
          <div class="modal-badge ${s.victory ? 'victory' : 'danger'}">${s.victory ? 'SECTOR CLEARED!' : 'MISSION ENDED'}</div>
          <h2 class="modal-title">${s.stageName}</h2>
          <div class="score-callout">🏆 RUN SCORE: <strong>${fmtNum(s.score)}</strong> · Submitted to Leaderboard</div>
          <div class="summary-stats">
            <div class="stat-pill"><span>⏱️ Time</span><strong>${fmtTime(s.timeSurvivedSec)}</strong></div>
            <div class="stat-pill"><span>💀 Kills</span><strong>${fmtNum(s.kills)}</strong></div>
            <div class="stat-pill"><span>⭐ Level</span><strong>${s.levelReached}</strong></div>
            <div class="stat-pill"><span>👑 Bosses</span><strong>${s.bossesKilled}</strong></div>
          </div>
          <div class="reward-banner">
            <div class="reward-chip gold">🪙 +${fmtNum(s.goldEarned)} Gold</div>
            <div class="reward-chip gem">💎 +${fmtNum(s.gemsEarned)} Gems</div>
            <div class="reward-chip pass">🎖️ +${s.passXpEarned} Pass XP</div>
          </div>
          <div class="dps-list">
            <div class="dps-title">WEAPON DAMAGE BREAKDOWN</div>
            ${topWeapons
              .map((w) => {
                const def = WEAPONS[w.id];
                const pct = Math.max(4, Math.round((w.damage / maxDmg) * 100));
                return `
                  <div class="dps-row">
                    <span class="dps-name">${def.icon} ${w.evolved ? def.evoName : def.name}</span>
                    <div class="dps-bar-wrap"><div class="dps-bar" style="width:${pct}%;background:${def.color}"></div></div>
                    <span class="dps-val">${fmtNum(w.damage)}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="modal-actions-col">
            ${
              !s.doubled
                ? `<button class="btn-gold btn-full" data-action="double-rewards">🎬 Watch Ad — 2X GOLD & GEMS!</button>`
                : `<div class="doubled-tag">✨ REWARDS DOUBLED!</div>`
            }
            <button class="btn-primary btn-full" data-action="return-lobby">RETURN TO BASE</button>
          </div>
        </div>
      </div>
    `;
  }

  private async runRewardedAd(label: string, onComplete: () => void) {
    const res = await platformSDK.requestNativeRewardedAd();
    if (res === 'native_ok') {
      onComplete();
      return;
    }
    if (res === 'native_failed') {
      this.showToast('Ad closed early — reward not granted.');
      return;
    }
    // Fallback to clean 2s local Demo Ad Simulator
    let remaining = 2;
    const renderAd = () => {
      const html = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-badge">REWARDED AD · ${platformSDK.getProviderLabel().toUpperCase()}</div>
            <h2 class="modal-title">🎬 ${label}</h2>
            <p class="modal-sub">Automatically routes to CrazyGames SDK v3 / Poki SDK when hosted on game portals.</p>
            <div class="ad-countdown">${remaining > 0 ? `Granting reward in ${remaining}s...` : 'Reward Ready!'}</div>
          </div>
        </div>
      `;
      this.modalHtml = html;
      if (this.inGame) this.renderHud();
      else this.renderLobby();
    };
    renderAd();
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer);
        this.modalHtml = '';
        onComplete();
      } else {
        renderAd();
      }
    }, 900);
  }

  private showGearReveal(item: GearItem) {
    const rc = RARITY_CONFIG[item.rarity];
    sfx.chestOpen();
    this.modalHtml = `
      <div class="modal-backdrop">
        <div class="modal-card" style="border-color:${rc.color}">
          <div class="modal-badge" style="background:${rc.bg};color:${rc.color}">${rc.label} DROP!</div>
          <div class="reveal-icon" style="border-color:${rc.color}">${item.icon}</div>
          <h2 class="modal-title" style="color:${rc.color}">${item.name}</h2>
          <p class="modal-sub">Slot: ${item.slot.toUpperCase()}</p>
          <div class="gear-stat-tags">
            ${item.atkBonus ? `<span>⚔️ +${item.atkBonus}% ATK</span>` : ''}
            ${item.hpBonus ? `<span>❤️ +${item.hpBonus} HP</span>` : ''}
            ${item.speedBonus ? `<span>👟 +${item.speedBonus}% SPD</span>` : ''}
            ${item.critBonus ? `<span>🎯 +${item.critBonus}% CRIT</span>` : ''}
          </div>
          <div class="modal-footer-row">
            <button class="btn-primary btn-full" data-action="equip-and-close" data-uid="${item.uid}">EQUIP NOW</button>
            <button class="btn-ghost" data-action="close-lobby-modal">KEEP</button>
          </div>
        </div>
      </div>
    `;
    this.renderLobby();
  }

  private hudMounted = false;
  private lastLoadoutKey = '';
  private lastModalHtml = '';
  private hudRefs: {
    xpFill?: HTMLElement;
    xpLabel?: HTMLElement;
    kills?: HTMLElement;
    gold?: HTMLElement;
    timer?: HTMLElement;
    wave?: HTMLElement;
    speedBtn?: HTMLElement;
    soundBtn?: HTMLElement;
    bossWrap?: HTMLElement;
    bossTitle?: HTMLElement;
    bossFill?: HTMLElement;
    bossWarn?: HTMLElement;
    loadout?: HTMLElement;
    ultBtn?: HTMLElement;
    ultFill?: HTMLElement;
    ultIcon?: HTMLElement;
    ultPct?: HTMLElement;
    hpFill?: HTMLElement;
    hpText?: HTMLElement;
    hint?: HTMLElement;
    modalSlot?: HTMLElement;
  } = {};

  private renderHud() {
    const h = this.hud;
    if (!h) return;
    const hero = HEROES[h.heroId] || HEROES.nova;
    const xpPct = Math.min(100, (h.xp / Math.max(1, h.xpToNext)) * 100);
    const hpPct = Math.min(100, (h.hp / Math.max(1, h.maxHp)) * 100);
    const ultReady = h.ultCharge >= 100;

    // Mount HUD DOM ONCE per run — zero innerHTML thrashing at 60-120fps!
    if (!this.hudMounted) {
      this.hudMounted = true;
      this.lastLoadoutKey = '';
      this.lastModalHtml = '';
      this.root.innerHTML = `
        <div class="hud-layer">
          <div class="xp-bar-top">
            <div class="xp-fill" id="h-xp-fill"></div>
            <span class="xp-label" id="h-xp-label"></span>
          </div>

          <div class="hud-top-row">
            <div class="hud-left">
              <div class="hud-chip" id="h-kills"></div>
              <div class="hud-chip gold" id="h-gold"></div>
            </div>
            <div class="hud-center">
              <div class="hud-timer" id="h-timer"></div>
              <div class="hud-wave" id="h-wave"></div>
            </div>
            <div class="hud-right">
              <button class="hud-speed-btn" id="h-speed" data-action="cycle-speed" title="Toggle Game Speed [F]"></button>
              <button class="hud-icon-btn" id="h-sound" data-action="toggle-sound" title="Toggle Sound"></button>
              <button class="hud-icon-btn" data-action="pause-game" title="Pause">⏸️</button>
            </div>
          </div>

          <div class="boss-bar-wrap" id="h-boss-wrap" style="display:none">
            <div class="boss-bar-title" id="h-boss-title"></div>
            <div class="boss-bar-track">
              <div class="boss-bar-fill" id="h-boss-fill"></div>
            </div>
          </div>

          <div class="boss-warning-banner" id="h-boss-warn" style="display:none"></div>
          <div class="hud-loadout" id="h-loadout"></div>

          <button class="ult-btn" id="h-ult-btn" data-action="trigger-ult">
            <div class="ult-fill" id="h-ult-fill"></div>
            <div class="ult-inner">
              <span class="ult-icon" id="h-ult-icon"></span>
              <span class="ult-pct" id="h-ult-pct"></span>
            </div>
          </button>

          <div class="hud-bottom-hp">
            <div class="hp-pill">
              <div class="hp-fill" id="h-hp-fill"></div>
              <span id="h-hp-text"></span>
            </div>
            <div class="controls-hint" id="h-hint"></div>
          </div>
        </div>
        <div id="h-modal-slot"></div>
      `;

      const q = (id: string) => document.getElementById(id) || undefined;
      this.hudRefs = {
        xpFill: q('h-xp-fill'),
        xpLabel: q('h-xp-label'),
        kills: q('h-kills'),
        gold: q('h-gold'),
        timer: q('h-timer'),
        wave: q('h-wave'),
        speedBtn: q('h-speed'),
        soundBtn: q('h-sound'),
        bossWrap: q('h-boss-wrap'),
        bossTitle: q('h-boss-title'),
        bossFill: q('h-boss-fill'),
        bossWarn: q('h-boss-warn'),
        loadout: q('h-loadout'),
        ultBtn: q('h-ult-btn'),
        ultFill: q('h-ult-fill'),
        ultIcon: q('h-ult-icon'),
        ultPct: q('h-ult-pct'),
        hpFill: q('h-hp-fill'),
        hpText: q('h-hp-text'),
        hint: q('h-hint'),
        modalSlot: q('h-modal-slot'),
      };
    }

    const r = this.hudRefs;
    if (r.xpFill) r.xpFill.style.width = `${xpPct}%`;
    if (r.xpLabel) r.xpLabel.textContent = `LV.${h.level}`;
    if (r.kills) r.kills.textContent = `💀 ${fmtNum(h.kills)}`;
    if (r.gold) r.gold.textContent = `🪙 ${fmtNum(h.gold)}`;
    if (r.timer) r.timer.textContent = fmtTime(h.timeSec);
    if (r.wave) r.wave.textContent = `${h.waveLabel} · GOAL ${fmtTime(h.durationSec)}`;
    if (r.speedBtn) {
      r.speedBtn.textContent = `⚡ ${h.gameSpeed}x`;
      r.speedBtn.classList.toggle('turbo', h.gameSpeed > 1);
    }
    if (r.soundBtn) r.soundBtn.textContent = sfx.isEnabled() ? '🔊' : '🔇';

    if (r.bossWrap && r.bossTitle && r.bossFill) {
      if (h.boss) {
        r.bossWrap.style.display = 'block';
        r.bossTitle.textContent = `☠️ ${h.boss.name}`;
        r.bossFill.style.width = `${(h.boss.hp / Math.max(1, h.boss.maxHp)) * 100}%`;
      } else {
        r.bossWrap.style.display = 'none';
      }
    }

    if (r.bossWarn) {
      if (h.bossWarning) {
        r.bossWarn.style.display = 'block';
        r.bossWarn.textContent = h.bossWarning;
      } else {
        r.bossWarn.style.display = 'none';
      }
    }

    const loadoutKey =
      h.weapons.map((w) => `${w.id}${w.level}${w.evolved ? 1 : 0}`).join(',') +
      '|' +
      h.passives.map((p) => `${p.id}${p.level}`).join(',');
    if (r.loadout && loadoutKey !== this.lastLoadoutKey) {
      this.lastLoadoutKey = loadoutKey;
      r.loadout.innerHTML = `
        <div class="loadout-row">
          ${h.weapons
            .map((w) => {
              const def = WEAPONS[w.id];
              return `<div class="slot-chip ${w.evolved ? 'evo' : ''}" title="${w.evolved ? def.evoName : def.name}">${def.icon}<span>${w.evolved ? '★' : w.level}</span></div>`;
            })
            .join('')}
        </div>
        <div class="loadout-row">
          ${h.passives
            .map((p) => {
              const def = PASSIVES[p.id];
              return `<div class="slot-chip passive" title="${def.name}">${def.icon}<span>${p.level}</span></div>`;
            })
            .join('')}
        </div>
      `;
    }

    if (r.ultBtn && r.ultFill && r.ultIcon && r.ultPct) {
      r.ultBtn.style.setProperty('--ult-accent', hero.accentColor);
      r.ultBtn.classList.toggle('ready', ultReady);
      r.ultBtn.classList.toggle('active', h.ultActiveSec > 0);
      r.ultFill.style.height = `${h.ultActiveSec > 0 ? 100 : h.ultCharge}%`;
      r.ultIcon.textContent = hero.ultimateIcon;
      r.ultPct.textContent = h.ultActiveSec > 0 ? 'ACTIVE' : ultReady ? 'SPACE' : `${h.ultCharge}%`;
    }

    if (r.hpFill) r.hpFill.style.width = `${hpPct}%`;
    if (r.hpText) r.hpText.textContent = `❤️ ${h.hp} / ${h.maxHp}`;
    if (r.hint) r.hint.textContent = `WASD / Drag · [SPACE] Ultimate · [F] Speed (${h.gameSpeed}x)`;

    if (r.modalSlot && this.modalHtml !== this.lastModalHtml) {
      this.lastModalHtml = this.modalHtml;
      r.modalSlot.innerHTML = this.modalHtml;
    }
  }

  private renderLobby() {
    this.hudMounted = false;
    this.save.refreshEnergy();
    const st = this.save.state;
    const stats = this.save.getHeroStats();
    const hero = HEROES[st.selectedHero] || HEROES.nova;
    const claimable = this.save.getClaimableBadgeCount();
    const dailyReady = this.save.canClaimDailyGift();

    let body = '';
    if (this.activeTab === 'battle') {
      const stage = STAGES.find((s) => s.id === st.selectedStage) || STAGES[0];
      body = `
        <div class="lobby-panel battle-panel">
          <div class="hero-showcase" style="--hero-accent:${hero.accentColor}">
            <div class="hero-orb">
              <div class="hero-ring" style="border-color:${hero.accentColor}"></div>
              <div class="hero-core" style="background:linear-gradient(135deg,${hero.accentColor},${hero.secondaryColor})">${hero.ultimateIcon}</div>
            </div>
            <div class="hero-meta">
              <div class="power-badge">⚔️ COMBAT POWER ${fmtNum(stats.powerScore)} · ${hero.codename}</div>
              <h1 class="game-title">NOVA SWARM</h1>
              <div class="hero-mini-stats">
                <span>❤️ ${stats.maxHp} HP</span>
                <span>⚔️ ${Math.round(stats.atkMult * 100)}% ATK</span>
                <span>🎯 ${Math.round(stats.critChance * 100)}% CRIT</span>
                <span>🛡️ ${stats.armor} ARM</span>
              </div>
            </div>
          </div>

          <div class="hero-picker">
            ${HERO_LIST.map((hdef) => {
              const unlocked = Boolean(st.unlockedHeroes[hdef.id]);
              const selected = st.selectedHero === hdef.id;
              return `
                <div class="hero-card ${selected ? 'selected' : ''} ${!unlocked ? 'locked' : ''}" style="--hero-accent:${hdef.accentColor}">
                  <div class="hero-card-top">
                    <span class="hero-card-name" style="color:${hdef.accentColor}">${hdef.ultimateIcon} ${hdef.name}</span>
                    <span class="hero-card-tag">${selected ? 'ACTIVE' : unlocked ? 'READY' : 'LOCKED'}</span>
                  </div>
                  <div class="hero-card-role">${hdef.title} · ${WEAPONS[hdef.startingWeapon].icon} ${WEAPONS[hdef.startingWeapon].name}</div>
                  <div class="hero-card-trait">${hdef.passiveLabel}</div>
                  <div class="hero-card-ult"><b>ULT:</b> ${hdef.ultimateName}</div>
                  ${
                    unlocked
                      ? `<button class="btn-mini ${selected ? 'btn-selected' : ''}" data-action="select-hero" data-hero="${hdef.id}">${selected ? 'SELECTED' : 'SELECT HERO'}</button>`
                      : `<div class="hero-unlock-row">
                           <button class="btn-mini" data-action="unlock-hero" data-hero="${hdef.id}" data-currency="gold">🪙 ${hdef.unlockCostGold}</button>
                           <button class="btn-mini gem-mini" data-action="unlock-hero" data-hero="${hdef.id}" data-currency="gems">💎 ${hdef.unlockCostGems}</button>
                         </div>`
                  }
                </div>
              `;
            }).join('')}
          </div>

          <div class="stage-picker">
            ${STAGES.map((s) => {
              const unlocked = s.id === 1 || st.highestStageCleared >= s.id - 1;
              const selected = s.id === stage.id;
              return `
                <button class="stage-card ${selected ? 'selected' : ''} ${!unlocked ? 'locked' : ''}"
                  data-action="select-stage" data-stage="${s.id}" style="--stage-accent:${s.accentColor}">
                  <div class="stage-top">
                    <span class="stage-num">CH.${s.id}</span>
                    <span class="stage-status">${st.highestStageCleared >= s.id ? '✅ CLEARED' : unlocked ? 'OPEN' : '🔒 LOCKED'}</span>
                  </div>
                  <div class="stage-name">${s.name}</div>
                  <div class="stage-sub">${s.subtitle} · ${s.goldMult}x Gold</div>
                </button>
              `;
            }).join('')}
          </div>

          <div class="record-strip">
            <span>Callsign: <b>${st.callsign}</b></span>
            <span>Best Score: <b>${fmtNum(st.stats.bestScore || 0)}</b></span>
            <span>Kills: <b>${fmtNum(st.stats.totalKills)}</b></span>
            <span>Bosses: <b>${st.stats.totalBosses}</b></span>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'talents') {
      body = `
        <div class="lobby-panel">
          <div class="panel-header">
            <h2>🧬 PERMANENT TALENTS</h2>
            <p>Upgrade your Commander permanently with Gold earned in runs.</p>
          </div>
          <div class="talent-grid">
            ${TALENTS.map((t) => {
              const lvl = st.talents[t.id] || 0;
              const maxed = lvl >= t.maxLevel;
              const cost = this.save.getTalentCost(t.id);
              const canAfford = st.gold >= cost && !maxed;
              return `
                <div class="talent-card">
                  <div class="talent-icon">${t.icon}</div>
                  <div class="talent-info">
                    <div class="talent-top">
                      <strong>${t.name}</strong>
                      <span class="lvl-pill">Lv.${lvl}/${t.maxLevel}</span>
                    </div>
                    <div class="talent-desc">${t.description}</div>
                    <div class="talent-bonus">Current: +${lvl * t.statPerLevel}${t.unit}</div>
                  </div>
                  <button class="btn-upgrade ${canAfford ? '' : 'disabled'}" data-action="upgrade-talent" data-id="${t.id}" ${maxed ? 'disabled' : ''}>
                    ${maxed ? 'MAXED' : `🪙 ${fmtNum(cost)}`}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (this.activeTab === 'gear') {
      const slots: GearSlot[] = ['weapon', 'armor', 'core', 'boots'];
      body = `
        <div class="lobby-panel">
          <div class="panel-header">
            <h2>📦 SUPPLY CRATES & GEAR</h2>
            <p>Guaranteed S-Tier Legendary in <b>${10 - st.pityCounter}</b> pulls (Pity ${st.pityCounter}/10)</p>
          </div>

          <div class="crate-row">
            <button class="crate-card" data-action="open-crate" data-tier="basic">
              <div class="crate-emoji">📦</div>
              <div class="crate-name">Standard Crate</div>
              <div class="crate-odds">Rare 31% · Epic 12% · S 2%</div>
              <div class="crate-price">💎 80</div>
            </button>
            <button class="crate-card epic" data-action="open-crate" data-tier="epic">
              <div class="crate-emoji">🎁</div>
              <div class="crate-name">Cyber Crate</div>
              <div class="crate-odds">Epic 34% · S-Tier 8%</div>
              <div class="crate-price">💎 180</div>
            </button>
            <button class="crate-card legendary" data-action="open-crate" data-tier="s_tier">
              <div class="crate-emoji">👑</div>
              <div class="crate-name">Nova S-Crate</div>
              <div class="crate-odds">Epic 47% · S-Tier 25%</div>
              <div class="crate-price">💎 300</div>
            </button>
          </div>

          <h3 class="sub-heading">EQUIPPED LOADOUT</h3>
          <div class="equipped-grid">
            ${slots
              .map((slot) => {
                const uid = st.equipped[slot];
                const item = st.inventory.find((g) => g.uid === uid);
                if (!item) {
                  return `<div class="equip-slot empty"><span>${slot.toUpperCase()}</span><small>Empty</small></div>`;
                }
                const rc = RARITY_CONFIG[item.rarity];
                return `
                  <div class="equip-slot" style="border-color:${rc.color}">
                    <span class="slot-tag" style="color:${rc.color}">${rc.label} ${slot.toUpperCase()}</span>
                    <div class="slot-main">${item.icon} <strong>${item.name}</strong></div>
                    <div class="slot-stats">
                      ${item.atkBonus ? `+${item.atkBonus}% ATK ` : ''}
                      ${item.hpBonus ? `+${item.hpBonus} HP ` : ''}
                      ${item.speedBonus ? `+${item.speedBonus}% SPD ` : ''}
                      ${item.critBonus ? `+${item.critBonus}% CRIT` : ''}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <h3 class="sub-heading">ARMORY INVENTORY (${st.inventory.length})</h3>
          <div class="inv-grid">
            ${st.inventory
              .map((item) => {
                const rc = RARITY_CONFIG[item.rarity];
                const isEquipped = st.equipped[item.slot] === item.uid;
                return `
                  <div class="inv-card ${isEquipped ? 'is-equipped' : ''}" style="border-color:${rc.color}">
                    <div class="inv-top">
                      <span style="color:${rc.color};font-weight:700;font-size:11px">${rc.label}</span>
                      <span class="inv-slot">${item.slot}</span>
                    </div>
                    <div class="inv-title">${item.icon} ${item.name}</div>
                    <div class="inv-stats">
                      ${item.atkBonus ? `⚔️+${item.atkBonus}% ` : ''}
                      ${item.hpBonus ? `❤️+${item.hpBonus} ` : ''}
                      ${item.speedBonus ? `👟+${item.speedBonus}% ` : ''}
                      ${item.critBonus ? `🎯+${item.critBonus}%` : ''}
                    </div>
                    <div class="inv-actions">
                      ${
                        isEquipped
                          ? `<span class="equipped-pill">EQUIPPED</span>`
                          : `<button class="btn-mini" data-action="equip-gear" data-uid="${item.uid}">Equip</button>
                             <button class="btn-mini danger" data-action="salvage-gear" data-uid="${item.uid}">Salvage +${rc.sellGold}🪙</button>`
                      }
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    } else if (this.activeTab === 'quests') {
      body = `
        <div class="lobby-panel">
          <div class="panel-header">
            <h2>🎖️ SEASON PASS & QUESTS</h2>
            <p>Pass XP: <b>${st.passXp}</b> · Earn XP from every battle & quest.</p>
          </div>

          <div class="pass-header-card">
            <div>
              <strong>SEASON 1: GALACTIC VANGUARD</strong>
              <div class="muted-sm">${st.passPremiumUnlocked ? '✨ Premium Track Active' : 'Unlock Premium Track for Epic Crates & 3x Gems'}</div>
            </div>
            ${
              st.passPremiumUnlocked
                ? `<span class="equipped-pill">PREMIUM ACTIVE</span>`
                : `<button class="btn-gold" data-action="unlock-pass">Unlock Pass ($4.99)</button>`
            }
          </div>

          <div class="pass-track">
            ${PASS_TIERS.map((p) => {
              const unlocked = st.passXp >= p.xpRequired;
              const freeClaimed = Boolean(st.claimedPassFree[p.tier]);
              const premClaimed = Boolean(st.claimedPassPremium[p.tier]);
              return `
                <div class="pass-row ${unlocked ? 'unlocked' : ''}">
                  <div class="pass-tier-badge">T${p.tier}<small>${p.xpRequired} XP</small></div>
                  <button class="pass-node ${unlocked && !freeClaimed ? 'claimable' : ''}" data-action="claim-pass" data-tier="${p.tier}" data-track="free">
                    <span class="node-label">FREE</span>
                    <strong>${p.freeReward.amount} ${p.freeReward.type.toUpperCase()}</strong>
                    <small>${freeClaimed ? '✅ Claimed' : unlocked ? 'TAP TO CLAIM' : 'Locked'}</small>
                  </button>
                  <button class="pass-node premium ${unlocked && st.passPremiumUnlocked && !premClaimed ? 'claimable' : ''}" data-action="claim-pass" data-tier="${p.tier}" data-track="premium">
                    <span class="node-label">PREMIUM</span>
                    <strong>${p.premiumReward.amount} ${p.premiumReward.type.toUpperCase()}</strong>
                    <small>${premClaimed ? '✅ Claimed' : !st.passPremiumUnlocked ? '🔒 Pass' : unlocked ? 'TAP TO CLAIM' : 'Locked'}</small>
                  </button>
                </div>
              `;
            }).join('')}
          </div>

          <h3 class="sub-heading">MILESTONE QUESTS</h3>
          <div class="quest-list">
            ${QUESTS.map((q) => {
              const prog = this.save.getQuestProgress(q.metric);
              const done = prog >= q.target;
              const claimed = Boolean(st.claimedQuests[q.id]);
              const pct = Math.min(100, Math.round((prog / q.target) * 100));
              return `
                <div class="quest-card">
                  <div class="quest-info">
                    <strong>${q.title}</strong>
                    <div class="quest-bar"><div class="quest-bar-fill" style="width:${pct}%"></div></div>
                    <div class="quest-meta">${Math.min(prog, q.target)} / ${q.target} · Rewards: 🪙${q.rewardGold} + 💎${q.rewardGems}</div>
                  </div>
                  <button class="btn-upgrade ${done && !claimed ? '' : 'disabled'}" data-action="claim-quest" data-id="${q.id}" ${claimed || !done ? 'disabled' : ''}>
                    ${claimed ? 'DONE' : done ? 'CLAIM' : `${pct}%`}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (this.activeTab === 'ranks') {
      const entries = leaderboard.getCachedEntries();
      const mode = leaderboard.getMode();
      body = `
        <div class="lobby-panel">
          <div class="panel-header">
            <h2>🏆 GLOBAL LEADERBOARD</h2>
            <p>
              Backend: <b style="color:${mode === 'supabase' ? '#4ade80' : '#38bdf8'}">${mode === 'supabase' ? 'Supabase Cloud Live' : 'Local Season Board (Add VITE_SUPABASE_URL to sync cloud)'}</b>
            </p>
          </div>

          <div class="callsign-bar">
            <input id="callsign-input" class="callsign-input" type="text" maxlength="18" value="${st.callsign}" placeholder="Commander Callsign" />
            <button class="btn-primary" data-action="save-callsign">SAVE TAG</button>
            <button class="btn-ghost" data-action="refresh-ranks">🔄</button>
          </div>

          <div class="lb-table">
            ${
              entries.length === 0
                ? `<div class="lb-empty">No runs recorded yet. Deploy to claim #1!</div>`
                : entries
                    .slice(0, 20)
                    .map((row, idx) => {
                      const h = HEROES[row.hero_id] || HEROES.nova;
                      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                      const isMe =
                        Boolean(row.isLocalPlayer) ||
                        (row.player_id ? row.player_id === st.playerId : row.callsign === st.callsign);
                      const ago = fmtAgo(row.created_at);
                      return `
                  <div class="lb-row ${isMe ? 'me' : ''}">
                    <span class="lb-rank">${medal}</span>
                    <div class="lb-player">
                      <div class="lb-name-row">
                        <strong>${row.callsign}</strong>
                        ${isMe ? `<span class="you-pill">YOU</span>` : ''}
                        ${ago ? `<span class="lb-ago">${ago}</span>` : ''}
                      </div>
                      <small>${h.ultimateIcon} ${h.name} · CH.${row.stage_id} · 💀${fmtNum(row.kills)}</small>
                    </div>
                    <div class="lb-score">
                      <strong>${fmtNum(row.score)}</strong>
                      <small>PWR ${fmtNum(row.power_score)}</small>
                    </div>
                  </div>
                `;
                    })
                    .join('')
            }
          </div>
        </div>
      `;
    } else if (this.activeTab === 'shop') {
      const stripeOn = platformSDK.isStripeConfigured();
      body = `
        <div class="lobby-panel">
          <div class="panel-header">
            <h2>🛒 NOVA STORE</h2>
            <p>
              Ad SDK: <b>${platformSDK.getProviderLabel()}</b> · Checkout: <b>${stripeOn ? 'Stripe Live Links' : 'Demo Checkout (Set VITE_STRIPE_LINK_*)'}</b>
            </p>
          </div>
          <div class="shop-grid">
            ${SHOP_OFFERS.map((o) => {
              const bought = Boolean(o.oneTime && st.purchasedOffers[o.id]);
              return `
                <div class="shop-card ${o.badge ? 'featured' : ''}">
                  ${o.badge ? `<div class="shop-badge">${o.badge}</div>` : ''}
                  <div class="shop-icon">${o.icon}</div>
                  <div class="shop-title">${o.title}</div>
                  <div class="shop-sub">${o.subtitle}</div>
                  <button class="btn-primary btn-full ${bought ? 'disabled' : ''}" data-action="buy-offer" data-id="${o.id}" ${bought ? 'disabled' : ''}>
                    ${bought ? 'PURCHASED' : o.priceLabel}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    const selectedStage = STAGES.find((s) => s.id === st.selectedStage) || STAGES[0];
    const battleStickyFooter =
      this.activeTab === 'battle'
        ? `
        <div class="battle-sticky-footer">
          ${
            dailyReady
              ? `<button class="btn-daily-compact" data-action="claim-daily">🎁 Daily Gift (+100💎)</button>`
              : ''
          }
          <button class="btn-play" data-action="start-run">
            <span class="btn-play-main">DEPLOY AS ${hero.name.toUpperCase()}</span>
            <span class="btn-play-sub">⚡ 5 Energy · ${selectedStage.name}</span>
          </button>
        </div>
      `
        : '';

    this.root.innerHTML = `
      <div class="lobby-shell">
        <header class="top-bar">
          <div class="currency-pill">⚡ <b>${st.energy}/${st.maxEnergy}</b></div>
          <div class="currency-pill gold">🪙 <b>${fmtNum(st.gold)}</b></div>
          <div class="currency-pill gem">💎 <b>${fmtNum(st.gems)}</b></div>
          <button class="hud-icon-btn" data-action="toggle-sound" title="Toggle Sound">${sfx.isEnabled() ? '🔊' : '🔇'}</button>
        </header>

        <main class="lobby-content">${body}</main>
        ${battleStickyFooter}

        <nav class="bottom-nav">
          <button class="nav-btn ${this.activeTab === 'shop' ? 'active' : ''}" data-action="switch-tab" data-tab="shop">
            <span>🛒</span><small>Shop</small>
          </button>
          <button class="nav-btn ${this.activeTab === 'gear' ? 'active' : ''}" data-action="switch-tab" data-tab="gear">
            <span>📦</span><small>Gear</small>
          </button>
          <button class="nav-btn primary ${this.activeTab === 'battle' ? 'active' : ''}" data-action="switch-tab" data-tab="battle">
            <span>⚔️</span><small>Battle</small>
          </button>
          <button class="nav-btn ${this.activeTab === 'talents' ? 'active' : ''}" data-action="switch-tab" data-tab="talents">
            <span>🧬</span><small>Talents</small>
          </button>
          <button class="nav-btn ${this.activeTab === 'quests' ? 'active' : ''}" data-action="switch-tab" data-tab="quests">
            <span>🎖️</span><small>Quests</small>
            ${claimable > 0 ? `<em class="nav-badge">${claimable}</em>` : ''}
          </button>
          <button class="nav-btn ${this.activeTab === 'ranks' ? 'active' : ''}" data-action="switch-tab" data-tab="ranks">
            <span>🏆</span><small>Ranks</small>
          </button>
        </nav>
      </div>
      ${this.modalHtml}
    `;
  }

  private handleClick(e: Event) {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    sfx.click();

    switch (action) {
      case 'toggle-sound': {
        const next = !sfx.isEnabled();
        sfx.setEnabled(next);
        this.save.state.soundEnabled = next;
        this.save.save();
        if (this.inGame) this.renderHud();
        else this.renderLobby();
        break;
      }
      case 'switch-tab': {
        this.activeTab = (target.dataset.tab as LobbyTab) || 'battle';
        if (this.activeTab === 'ranks') {
          leaderboard.fetchTop(25).then(() => {
            if (!this.inGame && this.activeTab === 'ranks') this.renderLobby();
          });
        }
        this.renderLobby();
        break;
      }
      case 'select-hero': {
        const hid = target.dataset.hero as HeroId;
        if (this.save.selectHero(hid)) {
          this.showToast(`Selected ${HEROES[hid].name}!`);
        }
        break;
      }
      case 'unlock-hero': {
        const hid = target.dataset.hero as HeroId;
        const cur = (target.dataset.currency as 'gold' | 'gems') || 'gold';
        if (this.save.unlockHero(hid, cur)) {
          sfx.chestOpen();
          this.showToast(`Unlocked Hero: ${HEROES[hid].name}!`);
        } else {
          this.showToast(`Not enough ${cur === 'gold' ? 'Gold' : 'Gems'}!`);
        }
        break;
      }
      case 'select-stage': {
        const id = Number(target.dataset.stage);
        if (id > 1 && this.save.state.highestStageCleared < id - 1) {
          this.showToast(`Clear Sector 0${id - 1} first to unlock!`);
          return;
        }
        this.save.state.selectedStage = id;
        this.save.save();
        break;
      }
      case 'start-run': {
        if (!this.save.spendEnergy(5)) {
          this.showToast('Not enough Energy! Refill free in the Shop tab.');
          return;
        }
        const stage = STAGES.find((s) => s.id === this.save.state.selectedStage) || STAGES[0];
        this.inGame = true;
        this.modalHtml = '';
        this.engine.startRun(stage, this.save.getHeroStats());
        break;
      }
      case 'trigger-ult': {
        if (!this.engine.triggerUltimate()) {
          this.showToast('Ultimate still charging!');
        }
        break;
      }
      case 'cycle-speed': {
        const spd = this.engine.cycleGameSpeed();
        this.showToast(`Combat Speed: ${spd}x`);
        break;
      }
      case 'claim-daily': {
        if (this.save.claimDailyGift()) {
          sfx.chestOpen();
          this.showToast('Claimed Daily Gift: +100 Gems & +500 Gold!');
        }
        break;
      }
      case 'upgrade-talent': {
        const id = target.dataset.id || '';
        if (this.save.upgradeTalent(id)) {
          sfx.levelUp();
          this.showToast('Talent upgraded!');
        } else {
          this.showToast('Not enough Gold!');
        }
        break;
      }
      case 'open-crate': {
        const tier = (target.dataset.tier as 'basic' | 'epic' | 's_tier') || 'basic';
        const item = this.save.rollCrate(tier);
        if (!item) {
          this.showToast('Not enough Gems! Claim Quests or grab Gems in Shop.');
          return;
        }
        this.showGearReveal(item);
        break;
      }
      case 'equip-gear': {
        const uid = target.dataset.uid || '';
        this.save.equipGear(uid);
        this.showToast('Gear equipped!');
        break;
      }
      case 'equip-and-close': {
        const uid = target.dataset.uid || '';
        this.save.equipGear(uid);
        this.modalHtml = '';
        this.renderLobby();
        this.showToast('Gear equipped!');
        break;
      }
      case 'close-lobby-modal': {
        this.modalHtml = '';
        this.renderLobby();
        break;
      }
      case 'salvage-gear': {
        const uid = target.dataset.uid || '';
        const gold = this.save.salvageGear(uid);
        if (gold > 0) this.showToast(`Salvaged for +${gold} Gold!`);
        break;
      }
      case 'claim-quest': {
        const id = target.dataset.id || '';
        if (this.save.claimQuest(id)) {
          sfx.coin();
          this.showToast('Quest rewards claimed!');
        }
        break;
      }
      case 'claim-pass': {
        const tier = Number(target.dataset.tier);
        const track = (target.dataset.track as 'free' | 'premium') || 'free';
        const res = this.save.claimPassReward(tier, track);
        if (!res) {
          this.showToast(track === 'premium' && !this.save.state.passPremiumUnlocked ? 'Unlock Premium Pass first!' : 'Tier not ready or already claimed.');
          return;
        }
        if (res.crateItem) this.showGearReveal(res.crateItem);
        else {
          sfx.coin();
          this.showToast('Season Pass reward claimed!');
        }
        break;
      }
      case 'unlock-pass': {
        this.save.unlockPremiumPass();
        sfx.chestOpen();
        this.showToast('Premium Season Pass Unlocked!');
        break;
      }
      case 'save-callsign': {
        const input = document.getElementById('callsign-input') as HTMLInputElement | null;
        if (input && input.value.trim()) {
          this.save.setCallsign(input.value);
          this.showToast(`Callsign updated to ${this.save.state.callsign}!`);
        }
        break;
      }
      case 'refresh-ranks': {
        leaderboard.fetchTop(25).then(() => {
          this.renderLobby();
          this.showToast('Leaderboard synced!');
        });
        break;
      }
      case 'buy-offer': {
        const id = target.dataset.id || '';
        const offer = SHOP_OFFERS.find((o) => o.id === id);
        if (!offer) return;
        if (offer.currency === 'free') {
          this.runRewardedAd('Energy Refill Ad', () => {
            this.save.buyShopOffer(id);
            this.renderLobby();
            this.showToast('+15 Energy Restored!');
          });
          return;
        }
        if (offer.currency === 'usd_sim' && platformSDK.openStripeCheckout(offer.stripeEnvKey, this.save.state.playerId)) {
          this.showToast('Opened Stripe Checkout in a new tab!');
          return;
        }
        const res = this.save.buyShopOffer(id);
        if (!res.ok) {
          this.showToast('Insufficient Gems or already purchased.');
          return;
        }
        if (res.crateItem) this.showGearReveal(res.crateItem);
        else {
          sfx.chestOpen();
          this.showToast(`Purchased ${offer.title}!`);
        }
        break;
      }
      // In-game actions
      case 'pause-game': {
        this.openPauseModal();
        break;
      }
      case 'resume-game': {
        this.activeModalKind = 'none';
        this.modalHtml = '';
        this.engine.setPaused(false);
        this.renderHud();
        break;
      }
      case 'quit-to-lobby': {
        this.engine.stopRun();
        this.inGame = false;
        this.activeModalKind = 'none';
        this.modalHtml = '';
        this.renderLobby();
        break;
      }
      case 'pick-upgrade': {
        const idx = Number(target.dataset.idx);
        this.pickUpgradeByIndex(idx);
        break;
      }
      case 'reroll-ad': {
        this.activeModalKind = 'ad';
        this.runRewardedAd('Free Skill Reroll', () => {
          this.pendingChoices = this.engine.generateUpgradeChoices();
          this.selectedChoiceIdx = 0;
          this.activeModalKind = 'levelup';
          this.modalHtml = this.buildLevelUpModal(this.pendingChoices);
          this.renderHud();
        });
        break;
      }
      case 'reroll-gems': {
        if (this.save.state.gems < 20) {
          this.showToast('Need 20 Gems to reroll!');
          return;
        }
        this.save.state.gems -= 20;
        this.save.save();
        this.pendingChoices = this.engine.generateUpgradeChoices();
        this.selectedChoiceIdx = 0;
        this.activeModalKind = 'levelup';
        this.modalHtml = this.buildLevelUpModal(this.pendingChoices);
        this.renderHud();
        break;
      }
      case 'close-chest': {
        this.activeModalKind = 'none';
        this.modalHtml = '';
        this.engine.setPaused(false);
        this.renderHud();
        break;
      }
      case 'revive-ad': {
        this.activeModalKind = 'ad';
        this.runRewardedAd('Second Wind Revive', () => {
          this.activeModalKind = 'none';
          this.modalHtml = '';
          this.engine.revivePlayer();
        });
        break;
      }
      case 'revive-gems': {
        if (this.save.state.gems < 30) {
          this.showToast('Need 30 Gems! Try the Free Ad Revive.');
          return;
        }
        this.save.state.gems -= 30;
        this.save.save();
        this.activeModalKind = 'none';
        this.modalHtml = '';
        this.engine.revivePlayer();
        break;
      }
      case 'forfeit-run': {
        this.activeModalKind = 'none';
        this.modalHtml = '';
        this.engine.forfeitAfterDeath();
        break;
      }
      case 'double-rewards': {
        if (!this.pendingSummary || this.pendingSummary.doubled) return;
        this.activeModalKind = 'ad';
        this.runRewardedAd('2x Run Rewards', () => {
          if (this.pendingSummary) {
            this.save.doubleRunRewards(this.pendingSummary);
            this.activeModalKind = 'summary';
            this.modalHtml = this.buildSummaryModal(this.pendingSummary);
            this.renderHud();
            sfx.chestOpen();
          }
        });
        break;
      }
      case 'return-lobby': {
        this.inGame = false;
        this.activeModalKind = 'none';
        this.modalHtml = '';
        this.pendingSummary = null;
        this.renderLobby();
        break;
      }
    }
  }
}
