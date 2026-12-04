import type { GameModule, GodModeCommand } from '../../core/types';
import { CrashView } from './view';

const view = new CrashView();

export const crashGame: GameModule = {
  id: 'crash',
  title: 'AstroCrash',

  mount(container: HTMLElement): void {
    view.mount(container);
  },

  unmount(): void {
    view.unmount();
  },

  triggerGodMode(cmd: GodModeCommand): void {
    view.triggerGodMode(cmd);
  }
};
