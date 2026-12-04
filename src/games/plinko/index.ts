import { assets } from '../../core/assets';
import { sound } from '../../core/sound';
import type { GameModule, GodModeCommand } from '../../core/types';
import { vfx } from '../../core/vfx';
import { wallet } from '../../core/wallet';

let host: HTMLElement | null = null;

export const plinkoGame: GameModule = {
  id: 'plinko',
  title: 'Neon Pachinko Fever',

  mount(container: HTMLElement): void {
    host = container;
    const ballUrl = assets.getUrl('plinko-ball');
    container.innerHTML = `
      <section class="fc-stub-panel">
        <div class="fc-stub-header">
          <img src="${ballUrl}" alt="Neon Pachinko Fever" class="fc-stub-icon" />
          <div>
            <h2>Neon Pachinko Fever</h2>
            <p>Multi-Ball 2D Physics Pyramid + Rainbow Fever Chucker (Wave 1 Scaffold)</p>
          </div>
        </div>
        <div class="fc-stub-actions">
          <button type="button" class="fc-btn fc-btn-neon" data-action="test-drop">Test Drop (F$50)</button>
        </div>
      </section>
    `;

    const btn = container.querySelector('[data-action="test-drop"]');
    btn?.addEventListener('click', () => {
      sound.unlock();
      if (!wallet.placeBet(50, 'plinko')) return;
      sound.play('ball-drop');
      setTimeout(() => sound.play('peg-plink-base', { playbackRate: 1.25 }), 120);
      wallet.addWin(150, 3, 'plinko');
      vfx.floatingText(container, '3.00x!', { color: '#ff2ef5', size: 28 });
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
    if (cmd === 'plinko_1000x') {
      vfx.showWinTakeover('giga', 50000, 1000);
    }
  }
};
