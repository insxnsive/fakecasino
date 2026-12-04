import type { GameModule, GodModeCommand } from '../../core/types';
import { SlotsView } from './view';

const view = new SlotsView();

export const slotsGame: GameModule = {
  id: 'slots',
  title: 'Gates of Fortune',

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
