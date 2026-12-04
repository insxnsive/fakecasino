export type GameId = 'slots' | 'plinko' | 'crash';

export type LuckMode = 'normal' | 'streamer' | 'pain';

export type WinTier = 'none' | 'nice' | 'big' | 'mega' | 'giga';

export type GodModeCommand =
  | 'slot_freespins'
  | 'slot_500x_orb'
  | 'plinko_1000x'
  | 'crash_100x';

export type VipRank =
  | 'Bronze Tourist'
  | 'Silver Grinder'
  | 'Gold High-Roller'
  | 'Diamond Degenerate'
  | 'Omega Whale';

export interface WalletHistoryEntry {
  id: string;
  timestamp: number;
  game: GameId | 'bailout';
  type: 'bet' | 'win' | 'bailout';
  amount: number;
  multiplier?: number;
  label?: string;
}

export interface WalletState {
  balance: number;
  totalWagered: number;
  totalWon: number;
  netPnL: number;
  debtToShark: number;
  bailoutCount: number;
  vipPoints: number;
  vipRank: VipRank;
  luckMode: LuckMode;
  history: WalletHistoryEntry[];
}

export interface GameModule {
  id: GameId;
  title: string;
  mount(container: HTMLElement): void;
  unmount(): void;
  triggerGodMode?(cmd: GodModeCommand): void;
}
