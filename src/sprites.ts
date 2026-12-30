// Pre-rendered procedural high-DPI sci-fi sprite atlas for crisp 60fps canvas rendering

import { HeroId } from './types';

type SpriteKey =
  | `hero_${HeroId}`
  | 'enemy_swarmer'
  | 'enemy_sprinter'
  | 'enemy_charger'
  | 'enemy_splitter'
  | 'enemy_shooter'
  | 'enemy_elite'
  | 'enemy_boss';

class SpriteAtlas {
  private cache: Map<SpriteKey, HTMLCanvasElement> = new Map();

  private createCanvas(size: number, draw: (ctx: CanvasRenderingContext2D, r: number) => void): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.translate(size / 2, size / 2);
    draw(ctx, size * 0.4);
    return c;
  }

  get(key: SpriteKey): HTMLCanvasElement {
    const cached = this.cache.get(key);
    if (cached) return cached;

    let canvas: HTMLCanvasElement;
    switch (key) {
      case 'hero_nova':
        canvas = this.createCanvas(96, (ctx, r) => {
          // Winged cyber interceptor (pointing right +X)
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 14;
          // Thruster glow
          ctx.fillStyle = '#6366f1';
          ctx.beginPath();
          ctx.arc(-r * 0.65, 0, r * 0.35, 0, Math.PI * 2);
          ctx.fill();
          // Swept wings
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
          // Armor trim
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2;
          ctx.stroke();
          // Glowing cockpit visor
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(r * 0.22, 0, r * 0.32, r * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'hero_valkyrie':
        canvas = this.createCanvas(96, (ctx, r) => {
          // Sleek twin-blade phantom mech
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
          // Crimson visor slit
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
          // Heavy hexagonal juggernaut with golden pauldrons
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
          // Twin shoulder cannons
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(r * 0.2, -r * 0.65, r * 0.55, r * 0.24);
          ctx.fillRect(r * 0.2, r * 0.41, r * 0.55, r * 0.24);
          // Core reactor
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
        });
        break;

      case 'enemy_swarmer':
        canvas = this.createCanvas(64, (ctx, r) => {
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
        canvas = this.createCanvas(64, (ctx, r) => {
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
        canvas = this.createCanvas(80, (ctx, r) => {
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
        canvas = this.createCanvas(80, (ctx, r) => {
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
        canvas = this.createCanvas(72, (ctx, r) => {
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
        canvas = this.createCanvas(104, (ctx, r) => {
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 14;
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
        canvas = this.createCanvas(156, (ctx, r) => {
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 22;
          // Outer armored octagon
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

          // 4 turret nodes
          ctx.fillStyle = '#fbbf24';
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2 + Math.PI / 4;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.14, 0, Math.PI * 2);
            ctx.fill();
          }

          // Glowing eye core
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
    }

    this.cache.set(key, canvas);
    return canvas;
  }
}

export const sprites = new SpriteAtlas();
