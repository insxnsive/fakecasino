import './style.css';
import { assets } from './core/assets';
import { sound } from './core/sound';
import type { GameId, GameModule, LuckMode } from './core/types';
import { wallet } from './core/wallet';
import { crashGame } from './games/crash';
import { plinkoGame } from './games/plinko';
import { slotsGame } from './games/slots';

const GAMES: Record<GameId, GameModule> = {
  slots: slotsGame,
  plinko: plinkoGame,
  crash: crashGame
};

let activeGameId: GameId = 'slots';

function bootstrap(): void {
  const app = document.getElementById('app');
  if (!app) return;

  void assets.loadManifest();

  app.innerHTML = `
    <div class="fc-shell">
      <header class="fc-topbar">
        <div class="fc-brand">FAKECASINO // FORTUNE OVERDRIVE</div>
        <div class="fc-wallet-bar">
          <div class="fc-balance-pill" id="fc-balance">F$10,000.00</div>
          <div class="fc-vip-pill" id="fc-vip">Bronze Tourist</div>
          <select id="fc-luck" class="fc-btn fc-btn-ghost" aria-label="Luck Mode">
            <option value="normal">Normal (96% RTP)</option>
            <option value="streamer">Streamer Luck</option>
            <option value="pain">House Wins</option>
          </select>
          <button type="button" id="fc-mute" class="fc-btn fc-btn-ghost">SFX: ON</button>
        </div>
      </header>
      <nav class="fc-tabs" id="fc-tabs">
        <button type="button" class="fc-tab is-active" data-game="slots">Gates of Fortune</button>
        <button type="button" class="fc-tab" data-game="plinko">Neon Pachinko Fever</button>
        <button type="button" class="fc-tab" data-game="crash">AstroCrash</button>
      </nav>
      <main class="fc-stage" id="fc-stage"></main>
    </div>
  `;

  const balanceEl = document.getElementById('fc-balance') as HTMLElement;
  const vipEl = document.getElementById('fc-vip') as HTMLElement;
  const luckEl = document.getElementById('fc-luck') as HTMLSelectElement;
  const muteEl = document.getElementById('fc-mute') as HTMLButtonElement;
  const tabsEl = document.getElementById('fc-tabs') as HTMLElement;
  const stageEl = document.getElementById('fc-stage') as HTMLElement;

  wallet.subscribe((state) => {
    balanceEl.textContent = `F$${state.balance.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
    vipEl.textContent = state.vipRank;
    luckEl.value = state.luckMode;
  });

  luckEl.addEventListener('change', () => {
    wallet.setLuckMode(luckEl.value as LuckMode);
  });

  muteEl.addEventListener('click', () => {
    sound.unlock();
    const next = !sound.isMuted();
    sound.setMuted(next);
    muteEl.textContent = next ? 'SFX: OFF' : 'SFX: ON';
  });

  const switchGame = (nextId: GameId) => {
    GAMES[activeGameId].unmount();
    activeGameId = nextId;
    tabsEl.querySelectorAll('.fc-tab').forEach((btn) => {
      const id = btn.getAttribute('data-game');
      btn.classList.toggle('is-active', id === nextId);
    });
    GAMES[nextId].mount(stageEl);
  };

  tabsEl.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-game]');
    if (!target) return;
    const id = target.getAttribute('data-game') as GameId | null;
    if (id && GAMES[id] && id !== activeGameId) {
      sound.unlock();
      switchGame(id);
    }
  });

  GAMES[activeGameId].mount(stageEl);
}

bootstrap();
