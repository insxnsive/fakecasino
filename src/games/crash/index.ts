import { assets } from '../../core/assets';
import { sound } from '../../core/sound';
import type { GameModule, GodModeCommand } from '../../core/types';
import { vfx } from '../../core/vfx';
import { wallet } from '../../core/wallet';

let host: HTMLElement | null = null;

export const crashGame: GameModule = {
  id: 'crash',
  title: 'AstroCrash',

  mount(container: HTMLElement): void {
    host = container;
    const astroUrl = assets.getUrl('mascot-spaceman');
    container.innerHTML = `
      <section class="fc-stub-panel">
        <div class="fc-stub-header">
          <img src="${astroUrl}" alt="AstroCrash" class="fc-stub-icon" />
          <div>
            <h2>AstroCrash</h2>
            <p>Spaceman + Aviator Exponential Curve &amp; 50% Cashout (Wave 1 Scaffold)</p>
          </div>
        </div>
        <div class="fc-stub-actions">
          <button type="button" class="fc-btn fc-btn-cyan" data-action="test-launch">Test Launch (F$100)</button>
        </div>
      </section>
    `;

    const btn = container.querySelector('[data-action="test-launch"]');
    btn?.addEventListener('click', () => {
      sound.unlock();
      if (!wallet.placeBet(100, 'crash')) return;
      sound.play('rocket-launch');
      setTimeout(() => sound.play('cashout-cha-ching'), 240);
      wallet.addWin(220, 2.2, 'crash');
      vfx.floatingText(container, 'CASHED 2.20x', { color: '#00f5ff', size: 28 });
    });
  },

  unmount(): void {
    if (host) {
      host.innerHTML = '';
      host = null;
    }
  },

  triggerGodMode(cmd: GodModeCommand): void {
    if (!host) return;
    if (cmd === 'crash_100x') {
      vfx.showWinTakeover('mega', 10000, 100);
    }
  }
};
