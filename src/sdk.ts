// Unified Platform & Monetization SDK Adapter
// Supports CrazyGames SDK v3, Poki SDK, Stripe Payment Links, and Local Demo fallback

export type AdProvider = 'crazygames' | 'poki' | 'demo';

interface CrazyGamesSDK {
  init?: () => Promise<void>;
  ad?: {
    requestAd: (
      type: 'midgame' | 'rewarded',
      callbacks: { adStarted?: () => void; adFinished?: () => void; adError?: (err: unknown) => void }
    ) => void;
  };
  game?: {
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
  };
}

interface PokiSDK {
  init?: () => Promise<void>;
  rewardedBreak?: () => Promise<boolean>;
  commercialBreak?: () => Promise<void>;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazyGamesSDK };
    PokiSDK?: PokiSDK;
  }
}

class PlatformSDKManager {
  private provider: AdProvider = 'demo';
  private initialized = false;

  async init() {
    if (this.initialized) return;
    this.initialized = true;

    if (typeof window !== 'undefined' && window.CrazyGames?.SDK) {
      this.provider = 'crazygames';
      try {
        await window.CrazyGames.SDK.init?.();
      } catch {
        // fallback silently
      }
      return;
    }

    if (typeof window !== 'undefined' && window.PokiSDK) {
      this.provider = 'poki';
      try {
        await window.PokiSDK.init?.();
      } catch {
        // fallback silently
      }
      return;
    }

    this.provider = 'demo';
  }

  getAdProvider(): AdProvider {
    return this.provider;
  }

  getProviderLabel(): string {
    if (this.provider === 'crazygames') return 'CrazyGames SDK v3';
    if (this.provider === 'poki') return 'Poki SDK';
    return 'Local Demo SDK';
  }

  isStripeConfigured(): boolean {
    const env = import.meta.env as Record<string, string | undefined>;
    return Boolean(
      env.VITE_STRIPE_LINK_STARTER ||
        env.VITE_STRIPE_LINK_POUCH ||
        env.VITE_STRIPE_LINK_VAULT
    );
  }

  getStripeLink(envKey?: string): string | null {
    if (!envKey) return null;
    const env = import.meta.env as Record<string, string | undefined>;
    return env[envKey] || null;
  }

  gameplayStart() {
    try {
      if (this.provider === 'crazygames') window.CrazyGames?.SDK?.game?.gameplayStart?.();
      else if (this.provider === 'poki') window.PokiSDK?.gameplayStart?.();
    } catch {
      // ignore
    }
  }

  gameplayStop() {
    try {
      if (this.provider === 'crazygames') window.CrazyGames?.SDK?.game?.gameplayStop?.();
      else if (this.provider === 'poki') window.PokiSDK?.gameplayStop?.();
    } catch {
      // ignore
    }
  }

  happytime() {
    try {
      if (this.provider === 'crazygames') window.CrazyGames?.SDK?.game?.happytime?.();
    } catch {
      // ignore
    }
  }

  /**
   * Requests a real Rewarded Ad on CrazyGames / Poki.
   * Returns 'native_ok' | 'native_failed' | 'use_demo_ui'.
   */
  async requestNativeRewardedAd(): Promise<'native_ok' | 'native_failed' | 'use_demo_ui'> {
    if (this.provider === 'crazygames' && window.CrazyGames?.SDK?.ad) {
      return new Promise((resolve) => {
        window.CrazyGames!.SDK!.ad!.requestAd('rewarded', {
          adFinished: () => resolve('native_ok'),
          adError: () => resolve('native_failed'),
        });
      });
    }

    if (this.provider === 'poki' && window.PokiSDK?.rewardedBreak) {
      try {
        const rewarded = await window.PokiSDK.rewardedBreak();
        return rewarded ? 'native_ok' : 'native_failed';
      } catch {
        return 'native_failed';
      }
    }

    return 'use_demo_ui';
  }

  /**
   * Opens a configured Stripe Payment Link in a new tab if present.
   * Returns true if a real Stripe Checkout link was opened; false to fall back to Demo IAP.
   */
  openStripeCheckout(envKey?: string, playerId?: string): boolean {
    const link = this.getStripeLink(envKey);
    if (!link) return false;
    const sep = link.includes('?') ? '&' : '?';
    const url = playerId ? `${link}${sep}client_reference_id=${encodeURIComponent(playerId)}` : link;
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
}

export const platformSDK = new PlatformSDKManager();
