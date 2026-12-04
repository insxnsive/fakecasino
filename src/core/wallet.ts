import type { GameId, LuckMode, VipRank, WalletHistoryEntry, WalletState, WinTier } from './types';

const STORAGE_KEY = 'fakecasino_wallet_v1';
const INITIAL_BALANCE = 10000;
const MAX_HISTORY = 100;

export type WalletListener = (state: WalletState) => void;

export function calculateVipRank(vipPoints: number): VipRank {
  if (vipPoints >= 100000) return 'Omega Whale';
  if (vipPoints >= 25000) return 'Diamond Degenerate';
  if (vipPoints >= 5000) return 'Gold High-Roller';
  if (vipPoints >= 1000) return 'Silver Grinder';
  return 'Bronze Tourist';
}

export function getWinTier(multiplier: number): WinTier {
  if (multiplier >= 200) return 'giga';
  if (multiplier >= 50) return 'mega';
  if (multiplier >= 15) return 'big';
  if (multiplier >= 5) return 'nice';
  return 'none';
}

function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

function defaultState(): WalletState {
  return {
    balance: INITIAL_BALANCE,
    totalWagered: 0,
    totalWon: 0,
    netPnL: 0,
    debtToShark: 0,
    bailoutCount: 0,
    vipPoints: 0,
    vipRank: 'Bronze Tourist',
    luckMode: 'normal',
    history: []
  };
}

class WalletStore {
  private state: WalletState;
  private listeners = new Set<WalletListener>();

  constructor() {
    this.state = this.load();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY && e.newValue) {
          try {
            const parsed = JSON.parse(e.newValue) as WalletState;
            this.state = { ...defaultState(), ...parsed };
            this.emit();
          } catch {
            // ignore malformed storage sync
          }
        }
      });
    }
  }

  private load(): WalletState {
    if (typeof localStorage === 'undefined') return defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw) as Partial<WalletState>;
      const merged: WalletState = {
        ...defaultState(),
        ...parsed,
        history: Array.isArray(parsed.history) ? parsed.history : []
      };
      merged.vipRank = calculateVipRank(merged.vipPoints);
      return merged;
    } catch {
      return defaultState();
    }
  }

  private save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore quota errors
    }
  }

  private emit(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private pushHistory(entry: Omit<WalletHistoryEntry, 'id' | 'timestamp'>): void {
    const item: WalletHistoryEntry = {
      ...entry,
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now()
    };
    this.state.history = [item, ...this.state.history].slice(0, MAX_HISTORY);
  }

  public getState(): WalletState {
    return {
      ...this.state,
      history: [...this.state.history]
    };
  }

  public subscribe(listener: WalletListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public placeBet(amount: number, game: GameId): boolean {
    const wager = roundCents(amount);
    if (!Number.isFinite(wager) || wager <= 0) return false;
    if (this.state.balance < wager) return false;

    this.state.balance = roundCents(this.state.balance - wager);
    this.state.totalWagered = roundCents(this.state.totalWagered + wager);
    this.state.netPnL = roundCents(this.state.totalWon - this.state.totalWagered);
    this.state.vipPoints = Math.floor(this.state.vipPoints + Math.max(1, wager * 0.5));
    this.state.vipRank = calculateVipRank(this.state.vipPoints);

    this.pushHistory({
      game,
      type: 'bet',
      amount: wager
    });

    this.save();
    this.emit();
    return true;
  }

  public refundBet(amount: number, game: GameId): void {
    const refund = roundCents(amount);
    if (!Number.isFinite(refund) || refund <= 0) return;
    this.state.balance = roundCents(this.state.balance + refund);
    this.state.totalWagered = roundCents(Math.max(0, this.state.totalWagered - refund));
    this.state.netPnL = roundCents(this.state.totalWon - this.state.totalWagered);
    this.pushHistory({ game, type: 'bet', amount: -refund, label: 'refund' });
    this.save();
    this.emit();
  }

  public addWin(amount: number, multiplier: number, game: GameId): void {
    const payout = roundCents(amount);
    if (!Number.isFinite(payout) || payout <= 0) return;

    this.state.balance = roundCents(this.state.balance + payout);
    this.state.totalWon = roundCents(this.state.totalWon + payout);
    this.state.netPnL = roundCents(this.state.totalWon - this.state.totalWagered);
    this.state.vipPoints = Math.floor(this.state.vipPoints + Math.max(1, payout * 0.25));
    this.state.vipRank = calculateVipRank(this.state.vipPoints);

    this.pushHistory({
      game,
      type: 'win',
      amount: payout,
      multiplier: roundCents(multiplier)
    });

    this.save();
    this.emit();
  }

  public takeLoanSharkBailout(amount: number, label = 'Midnight Loan Shark Bailout'): void {
    const bailout = roundCents(amount);
    if (!Number.isFinite(bailout) || bailout <= 0) return;

    this.state.balance = roundCents(this.state.balance + bailout);
    this.state.debtToShark = roundCents(this.state.debtToShark + bailout);
    this.state.bailoutCount += 1;

    this.pushHistory({
      game: 'bailout',
      type: 'bailout',
      amount: bailout,
      label
    });

    this.save();
    this.emit();
  }

  public setLuckMode(mode: LuckMode): void {
    if (this.state.luckMode === mode) return;
    this.state.luckMode = mode;
    this.save();
    this.emit();
  }

  public reset(): void {
    this.state = defaultState();
    this.save();
    this.emit();
  }
}

export const wallet = new WalletStore();
