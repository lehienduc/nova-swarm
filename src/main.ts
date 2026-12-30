import { GameEngine } from './engine';
import { leaderboard } from './leaderboard';
import { platformSDK } from './sdk';
import { SaveManager } from './storage';
import { GameUI } from './ui';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

platformSDK.init().catch(() => {});
leaderboard.fetchTop(25).catch(() => {});

const save = new SaveManager();
let ui!: GameUI;

const engine = new GameEngine(canvas, {
  onHudUpdate: (hud) => ui?.onHudUpdate(hud),
  onLevelUp: (choices) => ui?.onLevelUp(choices),
  onChestOpen: (rewards, bonusGold) => ui?.onChestOpen(rewards, bonusGold),
  onRevivePrompt: (revivesLeft) => ui?.onRevivePrompt(revivesLeft),
  onRunEnd: (summary) => ui?.onRunEnd(summary),
});

ui = new GameUI(uiRoot, save, engine);
