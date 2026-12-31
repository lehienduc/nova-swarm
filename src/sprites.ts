// Pre-rendered procedural high-DPI sci-fi sprite atlas
// Includes pre-baked hit-flash, cryo-slow, blade, gem, coin, chest, and glow sprites
// so the 60-120fps render loop NEVER calls ctx.filter or ctx.shadowBlur!

import { HeroId } from './types';

export type SpriteKey =
  | `hero_${HeroId}`
  | 'enemy_swarmer'
  | 'enemy_sprinter'
  | 'enemy_charger'
  | 'enemy_splitter'
  | 'enemy_shooter'
  | 'enemy_elite'
  | 'enemy_boss'
  | 'blade_normal'
  | 'blade_evo'
  | 'xp_s'
  | 'xp_m'
  | 'gold_coin'
  | 'chest'
  | 'glow_cyan'
  | 'glow_gold'
  | 'glow_pink'
  | 'glow_red'
  | 'glow_purple'
  | 'planet_ringed'
  | 'planet_crimson'
  | 'planet_ice'
  | 'planet_void'
  | 'nebula_cyan'
  | 'nebula_purple'
  | 'nebula_amber'
  | 'asteroid_1'
  | 'asteroid_2';

export type SpriteVariant = 'normal' | 'flash' | 'slow';

class SpriteAtlas {
  private cache: Map<string, HTMLCanvasElement> = new Map();

  private createCanvas(size: number, draw: (ctx: CanvasRenderingContext2D, r: number) => void): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.translate(size / 2, size / 2);
    draw(ctx, size * 0.4);
    return c;
  }

  private createTinted(source: HTMLCanvasElement, tintColor: string, alpha: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = source.width;
    c.height = source.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(source, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = tintColor;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  private createGlowOrb(color: string, innerColor = '#ffffff'): HTMLCanvasElement {
    return this.createCanvas(48, (ctx, r) => {
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.15);
      grad.addColorStop(0, innerColor);
      grad.addColorStop(0.35, color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  get(key: SpriteKey, variant: SpriteVariant = 'normal'): HTMLCanvasElement {
    const cacheKey = variant === 'normal' ? key : `${key}__${variant}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    if (variant !== 'normal') {
      const base = this.get(key, 'normal');
      const tinted =
        variant === 'flash'
          ? this.createTinted(base, '#ffffff', 0.88)
          : this.createTinted(base, '#67e8f9', 0.62);
      this.cache.set(cacheKey, tinted);
      return tinted;
    }

    let canvas: HTMLCanvasElement;
    switch (key) {
      case 'hero_nova':
        canvas = this.createCanvas(96, (ctx, r) => {
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 14;
          ctx.fillStyle = '#6366f1';
          ctx.beginPath();
          ctx.arc(-r * 0.65, 0, r * 0.35, 0, Math.PI * 2);
          ctx.fill();
          const grad = ctx.createLinearGradient(-r, 0, r, 0);
          grad.addColorStop(0, '#1e3a8a');
          grad.addColorStop(0.5, '#0ea5e9');
          grad.addColorStop(1, '#bae6fd');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(r * 0.95, 0);
          ctx.lineTo(-r * 0.2, -r * 0.85);
          ctx.lineTo(-r * 0.72, -r * 0.55);
          ctx.lineTo(-r * 0.45, 0);
          ctx.lineTo(-r * 0.72, r * 0.55);
          ctx.lineTo(-r * 0.2, r * 0.85);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(r * 0.22, 0, r * 0.32, r * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'hero_valkyrie':
        canvas = this.createCanvas(96, (ctx, r) => {
          ctx.shadowColor = '#c084fc';
          ctx.shadowBlur = 14;
          const grad = ctx.createLinearGradient(-r, 0, r, 0);
          grad.addColorStop(0, '#4c1d95');
          grad.addColorStop(0.6, '#c084fc');
          grad.addColorStop(1, '#fda4af');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(r, 0);
          ctx.lineTo(r * 0.1, -r * 0.95);
          ctx.lineTo(-r * 0.5, -r * 0.3);
          ctx.lineTo(-r * 0.85, -r * 0.45);
          ctx.lineTo(-r * 0.55, 0);
          ctx.lineTo(-r * 0.85, r * 0.45);
          ctx.lineTo(-r * 0.5, r * 0.3);
          ctx.lineTo(r * 0.1, r * 0.95);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#f5d0fe';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.moveTo(r * 0.55, 0);
          ctx.lineTo(r * 0.05, -r * 0.22);
          ctx.lineTo(r * 0.18, 0);
          ctx.lineTo(r * 0.05, r * 0.22);
          ctx.closePath();
          ctx.fill();
        });
        break;

      case 'hero_titan':
        canvas = this.createCanvas(96, (ctx, r) => {
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 14;
          const grad = ctx.createLinearGradient(-r, -r, r, r);
          grad.addColorStop(0, '#78350f');
          grad.addColorStop(0.5, '#f59e0b');
          grad.addColorStop(1, '#fef08a');
          ctx.fillStyle = grad;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = Math.cos(a) * r * 0.88;
            const py = Math.sin(a) * r * 0.88;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(r * 0.2, -r * 0.65, r * 0.55, r * 0.24);
          ctx.fillRect(r * 0.2, r * 0.41, r * 0.55, r * 0.24);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'enemy_swarmer':
        canvas = this.createCanvas(56, (ctx, r) => {
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(r * 0.9, 0);
          ctx.lineTo(-r * 0.5, -r * 0.72);
          ctx.lineTo(-r * 0.2, 0);
          ctx.lineTo(-r * 0.5, r * 0.72);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffe4e6';
          ctx.beginPath();
          ctx.arc(r * 0.2, 0, r * 0.2, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'enemy_sprinter':
        canvas = this.createCanvas(56, (ctx, r) => {
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.moveTo(r, 0);
          ctx.lineTo(-r * 0.75, -r * 0.48);
          ctx.lineTo(-r * 0.45, 0);
          ctx.lineTo(-r * 0.75, r * 0.48);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(r * 0.25, 0, r * 0.16, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'enemy_charger':
        canvas = this.createCanvas(72, (ctx, r) => {
          ctx.fillStyle = '#d946ef';
          ctx.beginPath();
          ctx.moveTo(r, -r * 0.2);
          ctx.lineTo(r * 0.5, -r * 0.75);
          ctx.lineTo(-r * 0.75, -r * 0.55);
          ctx.lineTo(-r * 0.5, 0);
          ctx.lineTo(-r * 0.75, r * 0.55);
          ctx.lineTo(r * 0.5, r * 0.75);
          ctx.lineTo(r, r * 0.2);
          ctx.lineTo(r * 0.4, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#f5d0fe';
          ctx.lineWidth = 2;
          ctx.stroke();
        });
        break;

      case 'enemy_splitter':
        canvas = this.createCanvas(72, (ctx, r) => {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(-r * 0.22, -r * 0.22, r * 0.52, 0, Math.PI * 2);
          ctx.arc(r * 0.22, r * 0.22, r * 0.52, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#bbf7d0';
          ctx.beginPath();
          ctx.arc(-r * 0.22, -r * 0.22, r * 0.2, 0, Math.PI * 2);
          ctx.arc(r * 0.22, r * 0.22, r * 0.2, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'enemy_shooter':
        canvas = this.createCanvas(64, (ctx, r) => {
          ctx.fillStyle = '#0284c7';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(0, -r * 0.22, r * 0.95, r * 0.44);
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'enemy_elite':
        canvas = this.createCanvas(96, (ctx, r) => {
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = Math.cos(a) * r * 0.88;
            const py = Math.sin(a) * r * 0.88;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#7f1d1d';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'enemy_boss':
        canvas = this.createCanvas(144, (ctx, r) => {
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 18;
          const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
          grad.addColorStop(0, '#fca5a5');
          grad.addColorStop(0.5, '#dc2626');
          grad.addColorStop(1, '#450a0a');
          ctx.fillStyle = grad;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const rad = i % 2 === 0 ? r * 0.96 : r * 0.78;
            const px = Math.cos(a) * rad;
            const py = Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fecaca';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2 + Math.PI / 4;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.14, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'blade_normal':
        canvas = this.createCanvas(48, (ctx, r) => {
          ctx.shadowColor = '#a855f7';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#c084fc';
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.85);
          ctx.lineTo(r * 0.52, 0);
          ctx.lineTo(0, r * 0.85);
          ctx.lineTo(-r * 0.52, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#f5d0fe';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'blade_evo':
        canvas = this.createCanvas(56, (ctx, r) => {
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 14;
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.9);
          ctx.lineTo(r * 0.58, 0);
          ctx.lineTo(0, r * 0.9);
          ctx.lineTo(-r * 0.58, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'xp_s':
        canvas = this.createCanvas(20, (ctx, r) => {
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.78, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.78, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#dcfce7';
          ctx.beginPath();
          ctx.arc(0, -r * 0.15, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'xp_m':
        canvas = this.createCanvas(24, (ctx, r) => {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.8, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.8, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.arc(0, -r * 0.15, r * 0.3, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'gold_coin':
        canvas = this.createCanvas(20, (ctx, r) => {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
        break;

      case 'chest':
        canvas = this.createCanvas(48, (ctx, r) => {
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(-r * 0.7, -r * 0.55, r * 1.4, r * 1.1);
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(-r * 0.7, -r * 0.55, r * 1.4, r * 1.1);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(-r * 0.15, -r * 0.15, r * 0.3, r * 0.3);
        });
        break;

      case 'glow_cyan':
        canvas = this.createGlowOrb('#38bdf8');
        break;
      case 'glow_gold':
        canvas = this.createGlowOrb('#fbbf24');
        break;
      case 'glow_pink':
        canvas = this.createGlowOrb('#fb7185');
        break;
      case 'glow_red':
        canvas = this.createGlowOrb('#f43f5e');
        break;
      case 'glow_purple':
        canvas = this.createGlowOrb('#c084fc');
        break;

      case 'planet_ringed':
        canvas = this.createCanvas(260, (ctx, r) => {
          // Outer atmospheric halo
          const halo = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 0.95);
          halo.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
          halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
          ctx.fill();

          // Back ring half
          ctx.save();
          ctx.rotate(-0.32);
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 1.15, r * 0.28, 0, Math.PI, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Planet sphere
          const pg = ctx.createRadialGradient(-r * 0.22, -r * 0.22, r * 0.08, 0, 0, r * 0.62);
          pg.addColorStop(0, '#bae6fd');
          pg.addColorStop(0.45, '#0284c7');
          pg.addColorStop(0.85, '#1e1b4b');
          pg.addColorStop(1, '#090d1a');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
          ctx.fill();

          // Cloud bands clipped inside sphere
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
          ctx.fillRect(-r, -r * 0.28, r * 2, r * 0.14);
          ctx.fillRect(-r, r * 0.06, r * 2, r * 0.12);
          ctx.restore();

          // Front ring half
          ctx.save();
          ctx.rotate(-0.32);
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 1.15, r * 0.28, 0, 0, Math.PI);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.96, r * 0.22, 0, 0, Math.PI);
          ctx.stroke();
          ctx.restore();
        });
        break;

      case 'planet_crimson':
        canvas = this.createCanvas(200, (ctx, r) => {
          const halo = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.05);
          halo.addColorStop(0, 'rgba(249, 115, 22, 0.3)');
          halo.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
          ctx.fill();

          const pg = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 0.72);
          pg.addColorStop(0, '#fdba74');
          pg.addColorStop(0.4, '#ea580c');
          pg.addColorStop(0.78, '#7f1d1d');
          pg.addColorStop(1, '#1c0a0a');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
          ctx.fill();

          // Craters
          ctx.fillStyle = 'rgba(15, 5, 5, 0.3)';
          ctx.beginPath();
          ctx.arc(-r * 0.18, -r * 0.1, r * 0.15, 0, Math.PI * 2);
          ctx.arc(r * 0.2, r * 0.18, r * 0.11, 0, Math.PI * 2);
          ctx.arc(r * 0.1, -r * 0.26, r * 0.08, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'planet_ice':
        canvas = this.createCanvas(180, (ctx, r) => {
          const halo = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.05);
          halo.addColorStop(0, 'rgba(45, 212, 191, 0.28)');
          halo.addColorStop(1, 'rgba(45, 212, 191, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
          ctx.fill();

          const pg = ctx.createRadialGradient(-r * 0.22, -r * 0.25, r * 0.08, 0, 0, r * 0.7);
          pg.addColorStop(0, '#ccfbf1');
          pg.addColorStop(0.45, '#14b8a6');
          pg.addColorStop(0.82, '#0f172a');
          pg.addColorStop(1, '#060c18');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'planet_void':
        canvas = this.createCanvas(220, (ctx, r) => {
          const acc = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.05);
          acc.addColorStop(0, 'rgba(251, 191, 36, 0.85)');
          acc.addColorStop(0.35, 'rgba(192, 132, 252, 0.42)');
          acc.addColorStop(0.75, 'rgba(99, 102, 241, 0.14)');
          acc.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = acc;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
          ctx.fill();

          // Dark event horizon core
          ctx.fillStyle = '#03050a';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        });
        break;

      case 'nebula_cyan':
        canvas = this.createCanvas(320, (ctx, r) => {
          const g = ctx.createRadialGradient(-r * 0.15, -r * 0.1, 10, 0, 0, r * 1.1);
          g.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
          g.addColorStop(0.5, 'rgba(99, 102, 241, 0.09)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.1, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'nebula_purple':
        canvas = this.createCanvas(320, (ctx, r) => {
          const g = ctx.createRadialGradient(r * 0.1, -r * 0.1, 10, 0, 0, r * 1.1);
          g.addColorStop(0, 'rgba(192, 132, 252, 0.18)');
          g.addColorStop(0.5, 'rgba(236, 72, 153, 0.08)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.1, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'nebula_amber':
        canvas = this.createCanvas(320, (ctx, r) => {
          const g = ctx.createRadialGradient(0, r * 0.1, 10, 0, 0, r * 1.1);
          g.addColorStop(0, 'rgba(249, 115, 22, 0.16)');
          g.addColorStop(0.5, 'rgba(239, 68, 68, 0.07)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.1, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'asteroid_1':
        canvas = this.createCanvas(64, (ctx, r) => {
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.moveTo(r * 0.8, -r * 0.2);
          ctx.lineTo(r * 0.3, -r * 0.8);
          ctx.lineTo(-r * 0.6, -r * 0.5);
          ctx.lineTo(-r * 0.8, r * 0.3);
          ctx.lineTo(-r * 0.1, r * 0.75);
          ctx.lineTo(r * 0.7, r * 0.45);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
        break;

      case 'asteroid_2':
        canvas = this.createCanvas(52, (ctx, r) => {
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.moveTo(r * 0.75, 0);
          ctx.lineTo(r * 0.2, -r * 0.75);
          ctx.lineTo(-r * 0.7, -r * 0.3);
          ctx.lineTo(-r * 0.5, r * 0.65);
          ctx.lineTo(r * 0.45, r * 0.6);
          ctx.closePath();
          ctx.fill();
        });
        break;
    }

    this.cache.set(cacheKey, canvas);
    return canvas;
  }
}

export const sprites = new SpriteAtlas();
