import { assets } from '../../core/assets';
import { sound } from '../../core/sound';
import type { GameModule, GodModeCommand } from '../../core/types';
import { vfx } from '../../core/vfx';
import { wallet } from '../../core/wallet';

let host: HTMLElement | null = null;

export const slotsGame: GameModule = {
  id: 'slots',
  title: 'Gates of Fortune',

  mount(container: HTMLElement): void {
    host = container;
    const gemUrl = assets.getUrl('gem-ruby');
    container.innerHTML = `
      <section class="fc-stub-panel">
        <div class="fc-stub-header">
          <img src="${gemUrl}" alt="Gates of Fortune" class="fc-stub-icon" />
          <div>
            <h2>Gates of Fortune</h2>
            <p>6x5 Olympus Tumble + 3x3 Fortune Rush Turbo Cabinet (Wave 1 Scaffold)</p>
          </div>
        </div>
        <div class="fc-stub-actions">
          <button type="button" class="fc-btn fc-btn-gold" data-action="test-spin">Test Spin (F$100)</button>
        </div>
      </section>
    `;

    const btn = container.querySelector('[data-action="test-spin"]');
    btn?.addEventListener('click', () => {
      sound.unlock();
      if (!wallet.placeBet(100, 'slots')) return;
      sound.play('reel-spin-whoosh');
      wallet.addWin(250, 2.5, 'slots');
      vfx.floatingText(container, '+F$250.00', { color: '#ffd000', size: 28 });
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
    if (cmd === 'slot_freespins' || cmd === 'slot_500x_orb') {
      vfx.showWinTakeover('mega', 5000, 50);
    }
  }
};
