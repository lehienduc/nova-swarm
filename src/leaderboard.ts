// Supabase REST Leaderboard Client with automatic Local+Cloud hybrid fallback

import { HeroId, LeaderboardEntry } from './types';

const LOCAL_LB_KEY = 'nova_swarm_leaderboard_v1';

const SEED_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'seed_1',
    callsign: 'ASTRAL_KAI',
    hero_id: 'valkyrie',
    stage_id: 3,
    score: 28450,
    kills: 612,
    survival_sec: 180,
    power_score: 1840,
    created_at: new Date(Date.now() - 3600_000 * 6).toISOString(),
  },
  {
    id: 'seed_2',
    callsign: 'IRON_VALKYRIE',
    hero_id: 'titan',
    stage_id: 3,
    score: 24100,
    kills: 530,
    survival_sec: 180,
    power_score: 1620,
    created_at: new Date(Date.now() - 3600_000 * 11).toISOString(),
  },
  {
    id: 'seed_3',
    callsign: 'NEON_SHARD',
    hero_id: 'nova',
    stage_id: 2,
    score: 18920,
    kills: 418,
    survival_sec: 150,
    power_score: 1210,
    created_at: new Date(Date.now() - 3600_000 * 18).toISOString(),
  },
  {
    id: 'seed_4',
    callsign: 'ZERO_COOL',
    hero_id: 'valkyrie',
    stage_id: 2,
    score: 14650,
    kills: 342,
    survival_sec: 150,
    power_score: 980,
    created_at: new Date(Date.now() - 3600_000 * 24).toISOString(),
  },
  {
    id: 'seed_5',
    callsign: 'ORBITAL_ACE',
    hero_id: 'nova',
    stage_id: 1,
    score: 9840,
    kills: 235,
    survival_sec: 120,
    power_score: 640,
    created_at: new Date(Date.now() - 3600_000 * 30).toISOString(),
  },
  {
    id: 'seed_6',
    callsign: 'SOLAR_DRIFT',
    hero_id: 'titan',
    stage_id: 1,
    score: 6420,
    kills: 168,
    survival_sec: 120,
    power_score: 520,
    created_at: new Date(Date.now() - 3600_000 * 36).toISOString(),
  },
];

class LeaderboardService {
  private entries: LeaderboardEntry[] = [];
  private mode: 'supabase' | 'local' = 'local';
  private loading = false;

  constructor() {
    this.entries = this.loadLocal();
    if (this.getSupabaseConfig()) {
      this.mode = 'supabase';
    }
  }

  private getSupabaseConfig(): { url: string; anonKey: string } | null {
    const env = import.meta.env as Record<string, string | undefined>;
    const url = env.VITE_SUPABASE_URL?.trim();
    const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim();
    if (!url || !anonKey) return null;
    return { url: url.replace(/\/$/, ''), anonKey };
  }

  getMode(): 'supabase' | 'local' {
    return this.mode;
  }

  isLoading(): boolean {
    return this.loading;
  }

  getCachedEntries(): LeaderboardEntry[] {
    return this.entries;
  }

  private loadLocal(): LeaderboardEntry[] {
    try {
      const raw = localStorage.getItem(LOCAL_LB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LeaderboardEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.sort((a, b) => b.score - a.score);
        }
      }
    } catch {
      // ignore
    }
    return [...SEED_ENTRIES];
  }

  private saveLocal(list: LeaderboardEntry[]) {
    try {
      localStorage.setItem(LOCAL_LB_KEY, JSON.stringify(list.slice(0, 50)));
    } catch {
      // ignore
    }
  }

  private buildHeaders(apiKey: string, extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      apikey: apiKey,
      ...(extra || {}),
    };
    if (apiKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    return headers;
  }

  private deduplicateBestPerPlayer(rows: LeaderboardEntry[]): LeaderboardEntry[] {
    const seen = new Set<string>();
    const out: LeaderboardEntry[] = [];
    for (const r of rows) {
      if (r.player_id && r.player_id.startsWith('seed_')) continue;
      const key = r.player_id || r.callsign;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(r);
    }
    return out;
  }

  async fetchTop(limit = 25): Promise<LeaderboardEntry[]> {
    const cfg = this.getSupabaseConfig();
    if (!cfg) {
      this.mode = 'local';
      this.entries = this.deduplicateBestPerPlayer(this.loadLocal()).slice(0, limit);
      return this.entries;
    }

    this.loading = true;
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/leaderboard_entries?select=*&order=score.desc&limit=100`,
        {
          headers: this.buildHeaders(cfg.anonKey),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = (await res.json()) as LeaderboardEntry[];
      this.mode = 'supabase';
      this.entries = this.deduplicateBestPerPlayer(rows).slice(0, limit);
      return this.entries;
    } catch {
      // Fall back to local cache gracefully
      this.mode = 'local';
      this.entries = this.deduplicateBestPerPlayer(this.loadLocal()).slice(0, limit);
      return this.entries;
    } finally {
      this.loading = false;
    }
  }

  async submitScore(payload: {
    playerId: string;
    callsign: string;
    heroId: HeroId;
    stageId: number;
    score: number;
    kills: number;
    survivalSec: number;
    powerScore: number;
  }): Promise<void> {
    const entry: LeaderboardEntry = {
      id: `${payload.playerId}_${Date.now()}`,
      player_id: payload.playerId,
      callsign: payload.callsign.trim().slice(0, 18) || 'COMMANDER',
      hero_id: payload.heroId,
      stage_id: payload.stageId,
      score: Math.round(payload.score),
      kills: payload.kills,
      survival_sec: Math.round(payload.survivalSec),
      power_score: payload.powerScore,
      created_at: new Date().toISOString(),
      isLocalPlayer: true,
    };

    // Always update local board immediately
    const local = this.loadLocal();
    local.push(entry);
    local.sort((a, b) => b.score - a.score);
    this.entries = local.slice(0, 30);
    this.saveLocal(this.entries);

    const cfg = this.getSupabaseConfig();
    if (!cfg) return;

    try {
      const res = await fetch(`${cfg.url}/rest/v1/leaderboard_entries`, {
        method: 'POST',
        headers: this.buildHeaders(cfg.anonKey, {
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        }),
        body: JSON.stringify({
          player_id: payload.playerId,
          callsign: entry.callsign,
          hero_id: entry.hero_id,
          stage_id: entry.stage_id,
          score: entry.score,
          kills: entry.kills,
          survival_sec: entry.survival_sec,
          power_score: entry.power_score,
        }),
      });
      if (res.ok) {
        this.mode = 'supabase';
        await this.fetchTop(25);
      }
    } catch {
      // Keep local score saved
    }
  }
}

export const leaderboard = new LeaderboardService();
