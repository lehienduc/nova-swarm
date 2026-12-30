// Procedural Web Audio API sound effects (zero external assets, instant arcade juice)

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private gemCombo = 0;
  private lastGemTs = 0;

  setEnabled(on: boolean) {
    this.enabled = on;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private getCtx(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  shoot() {
    this.tone(540 + Math.random() * 90, 190, 0.07, 'triangle', 0.055);
  }

  lightning() {
    this.tone(920, 260, 0.11, 'sawtooth', 0.05);
  }

  explosion() {
    this.tone(160, 38, 0.19, 'sawtooth', 0.09);
    this.tone(95, 28, 0.22, 'sine', 0.1);
  }

  hit(crit = false) {
    if (crit) {
      this.tone(860, 1180, 0.06, 'square', 0.045);
    } else {
      this.tone(240 + Math.random() * 60, 110, 0.045, 'triangle', 0.035);
    }
  }

  playerHurt() {
    this.tone(180, 60, 0.16, 'sawtooth', 0.11);
  }

  gem() {
    const now = performance.now();
    if (now - this.lastGemTs < 280) {
      this.gemCombo = Math.min(14, this.gemCombo + 1);
    } else {
      this.gemCombo = 0;
    }
    this.lastGemTs = now;
    const base = 520 * Math.pow(1.06, this.gemCombo);
    this.tone(base, base * 1.25, 0.075, 'sine', 0.055);
  }

  coin() {
    this.tone(980, 1320, 0.07, 'sine', 0.06);
    this.tone(1320, 1760, 0.09, 'sine', 0.05, 0.05);
  }

  levelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.02, 0.16, 'triangle', 0.08, idx * 0.055);
    });
  }

  bossWarning() {
    this.tone(220, 180, 0.25, 'sawtooth', 0.09, 0);
    this.tone(220, 180, 0.25, 'sawtooth', 0.09, 0.3);
  }

  chestOpen() {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((n, idx) => {
      this.tone(n, n, 0.18, 'triangle', 0.08, idx * 0.065);
    });
  }

  click() {
    this.tone(620, 740, 0.04, 'sine', 0.045);
  }

  ultimate() {
    this.tone(180, 720, 0.28, 'sawtooth', 0.1, 0);
    this.tone(360, 1080, 0.34, 'triangle', 0.09, 0.08);
    this.tone(110, 45, 0.4, 'sine', 0.12, 0.14);
  }
}

export const sfx = new SoundEngine();
