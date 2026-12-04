import type { GameModule, GodModeCommand } from '../../core/types';
import { mountPlinko, triggerPlinkoGodMode, unmountPlinko } from './view';

export const plinkoGame: GameModule = {
  id: 'plinko',
  title: 'Neon Pachinko Fever',

  mount(container: HTMLElement): void {
    mountPlinko(container);
  },

  unmount(): void {
    unmountPlinko();
  },

  triggerGodMode(cmd: GodModeCommand): void {
    triggerPlinkoGodMode(cmd);
  }
};

export default plinkoGame;
