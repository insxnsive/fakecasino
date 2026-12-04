import type { GodModeCommand, LuckMode } from '../../core/types';
import type { Rng } from '../../core/rng';

export type TumbleSymbol = 'L1' | 'L2' | 'L3' | 'L4' | 'H1' | 'H2' | 'H3' | 'H4' | 'SC';
export type RushSymbol = 'W' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6' | 'S7';

export type TumbleCell =
  | { kind: 'symbol'; symbol: TumbleSymbol }
  | { kind: 'orb'; value: number };

export interface CellPos {
  col: number;
  row: number;
}

export interface TumbleStep {
  grid: TumbleCell[][];
  wonCells: Array<CellPos & { symbol: TumbleSymbol }>;
  stepWin: number;
}

export interface TumbleChain {
  steps: TumbleStep[];
  finalGrid: TumbleCell[][];
  /** Cluster pay before the orb multiplier. */
  clusterWin: number;
  orbSum: number;
  orbMultiplier: number;
  scCount: number;
  scatterWin: number;
  /** Cluster win after the orb multiplier, plus scatter pay. */
  win: number;
}

export interface FreeSpinResult {
  index: number;
  chain: TumbleChain;
  globalMultiplierBefore: number;
  globalMultiplierAfter: number;
  win: number;
  retriggered: boolean;
}

export interface TumbleOutcome {
  mode: 'olympus';
  bet: number;
  cost: number;
  luck: LuckMode;
  ante: boolean;
  buyBonus: boolean;
  base: TumbleChain;
  triggerGrid: TumbleCell[][];
  freeSpins: FreeSpinResult[];
  freeSpinsWin: number;
  globalMultiplierFinal: number;
  bonusTriggered: boolean;
  totalWin: number;
  capped: boolean;
  capValue: number;
}

export interface RushLineWin {
  line: number;
  symbol: RushSymbol;
  amount: number;
}

export interface RushOutcome {
  mode: 'rush';
  bet: number;
  cost: number;
  luck: LuckMode;
  cells: RushSymbol[];
  winningLines: number[];
  lineWins: RushLineWin[];
  winBeforeFullBoard: number;
  fullBoard: boolean;
  fullBoardMultiplier: number;
  totalWin: number;
  respin: {
    active: boolean;
    symbol: RushSymbol | null;
    lockedCells: number[];
    stages: RushSymbol[][];
  };
}

export type SlotOutcome = TumbleOutcome | RushOutcome;

export const SLOT_BET_LADDER = [0.2, 0.4, 1, 2, 5, 10, 20, 50, 100] as const;
export const MAX_WIN_MULTIPLIER = 5000;
export const TUMBLE_COLS = 6;
export const TUMBLE_ROWS = 5;

const TUMBLE_SYMBOLS: readonly TumbleSymbol[] = ['L1', 'L2', 'L3', 'L4', 'H1', 'H2', 'H3', 'H4', 'SC'];

const BASE_WEIGHTS: readonly number[] = [22, 20, 18, 16, 12, 9, 7, 5, 1.55];

/** Pay for 8-9, 10-11 and 12+ matching symbols, in multiples of the bet. */
const TUMBLE_PAY: Record<Exclude<TumbleSymbol, 'SC'>, readonly [number, number, number]> = {
  L1: [0.1, 0.33, 0.85],
  L2: [0.19, 0.38, 1.7],
  L3: [0.24, 0.43, 2.1],
  L4: [0.33, 0.52, 3.3],
  H1: [0.43, 0.62, 4.3],
  H2: [0.62, 1.0, 5.2],
  H3: [0.85, 2.1, 6.2],
  H4: [3.3, 8.5, 21.0]
};

const ORB_VALUES: readonly number[] = [2, 3, 5, 10, 25, 50, 100, 250, 500];
const ORB_WEIGHTS: readonly number[] = [400, 250, 150, 90, 45, 25, 12, 5, 2];

const FREE_SPIN_COUNT = 15;
const FREE_SPIN_RETRIGGER = 5;
const MAX_CHAIN_STEPS = 60;
const MAX_FREE_SPINS = 60;

const RUSH_SYMBOLS: readonly RushSymbol[] = ['W', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'];
const RUSH_WEIGHTS: readonly number[] = [3, 4, 6, 8, 10, 12, 14, 16];
const RUSH_PAY: Record<RushSymbol, number> = {
  W: 100,
  S1: 40,
  S2: 20,
  S3: 10,
  S4: 6,
  S5: 4,
  S6: 2.5,
  S7: 1.2
};
export const RUSH_LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 4, 8],
  [6, 4, 2]
];
const RESULT_SYMBOLS: readonly RushSymbol[] = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'];
const RESULT_WEIGHTS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

function pOrbFor(luck: LuckMode, freeSpins: boolean): number {
  const base = freeSpins ? 0.016 : 0.0035;
  if (luck === 'streamer') return base * 2.5;
  if (luck === 'pain') return base * 0.5;
  return base;
}

function pRespinFor(luck: LuckMode): number {
  if (luck === 'streamer') return 0.1;
  if (luck === 'pain') return 0.03;
  return 0.0645;
}

function symbolWeights(luck: LuckMode, ante: boolean): number[] {
  const weights = BASE_WEIGHTS.slice();
  if (luck === 'streamer') {
    for (let i = 4; i <= 7; i++) weights[i] *= 1.6;
    weights[8] *= 2;
  } else if (luck === 'pain') {
    weights[8] *= 0.6;
  }
  if (ante) weights[8] *= 1.25;
  return weights;
}

function drawCell(rng: Rng, weights: readonly number[], pOrb: number): TumbleCell {
  if (rng.next() < pOrb) {
    return { kind: 'orb', value: rng.pickWeighted(ORB_VALUES, ORB_WEIGHTS) };
  }
  return { kind: 'symbol', symbol: rng.pickWeighted(TUMBLE_SYMBOLS, weights) };
}

function fillGrid(rng: Rng, weights: readonly number[], pOrb: number): TumbleCell[][] {
  const grid: TumbleCell[][] = [];
  for (let col = 0; col < TUMBLE_COLS; col++) {
    const column: TumbleCell[] = [];
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      column.push(drawCell(rng, weights, pOrb));
    }
    grid.push(column);
  }
  return grid;
}

function copyGrid(grid: TumbleCell[][]): TumbleCell[][] {
  return grid.map((column) => column.map((cell) => ({ ...cell })));
}

function scatterPay(count: number): number {
  if (count >= 6) return 100;
  if (count === 5) return 5;
  if (count === 4) return 3;
  return 0;
}

function payTier(count: number): 0 | 1 | 2 {
  if (count >= 12) return 2;
  if (count >= 10) return 1;
  return 0;
}

function countSymbols(grid: TumbleCell[][]): Map<Exclude<TumbleSymbol, 'SC'>, CellPos[]> {
  const found = new Map<Exclude<TumbleSymbol, 'SC'>, CellPos[]>();
  for (let col = 0; col < TUMBLE_COLS; col++) {
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      const cell = grid[col][row];
      if (cell.kind !== 'symbol' || cell.symbol === 'SC') continue;
      const symbol: Exclude<TumbleSymbol, 'SC'> = cell.symbol;
      const list = found.get(symbol);
      if (list) list.push({ col, row });
      else found.set(symbol, [{ col, row }]);
    }
  }
  return found;
}

function sumOrbs(grid: TumbleCell[][]): number {
  let total = 0;
  for (let col = 0; col < TUMBLE_COLS; col++) {
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      const cell = grid[col][row];
      if (cell.kind === 'orb') total += cell.value;
    }
  }
  return total;
}

function countScatters(grid: TumbleCell[][]): number {
  let total = 0;
  for (let col = 0; col < TUMBLE_COLS; col++) {
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      const cell = grid[col][row];
      if (cell.kind === 'symbol' && cell.symbol === 'SC') total += 1;
    }
  }
  return total;
}

/** Remove winners, let survivors fall, fill the top of each column. */
function collapse(grid: TumbleCell[][], removed: Set<string>, rng: Rng, weights: readonly number[], pOrb: number): void {
  for (let col = 0; col < TUMBLE_COLS; col++) {
    const survivors: TumbleCell[] = [];
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      if (!removed.has(`${col}:${row}`)) survivors.push(grid[col][row]);
    }
    const fresh: TumbleCell[] = [];
    for (let i = survivors.length; i < TUMBLE_ROWS; i++) {
      fresh.push(drawCell(rng, weights, pOrb));
    }
    grid[col] = [...fresh, ...survivors];
  }
}

/**
 * Runs the tumble cascade on the supplied grid. Mutates the grid copy it is
 * given, returns every presented step and the chain totals.
 */
function runChain(
  startGrid: TumbleCell[][],
  bet: number,
  rng: Rng,
  weights: readonly number[],
  pOrb: number
): TumbleChain {
  const grid = copyGrid(startGrid);
  const steps: TumbleStep[] = [];
  let clusterWin = 0;

  for (let guard = 0; guard < MAX_CHAIN_STEPS; guard++) {
    const counts = countSymbols(grid);
    const winners: Array<{ symbol: Exclude<TumbleSymbol, 'SC'>; cells: CellPos[] }> = [];
    for (const [symbol, cells] of counts) {
      if (cells.length >= 8) winners.push({ symbol, cells });
    }
    if (winners.length === 0) break;

    let stepWin = 0;
    const wonCells: Array<CellPos & { symbol: Exclude<TumbleSymbol, 'SC'> }> = [];
    const removed = new Set<string>();
    for (const winner of winners) {
      const tier = payTier(winner.cells.length);
      stepWin += TUMBLE_PAY[winner.symbol][tier] * bet;
      for (const pos of winner.cells) {
        wonCells.push({ ...pos, symbol: winner.symbol });
        removed.add(`${pos.col}:${pos.row}`);
      }
    }
    clusterWin += stepWin;
    steps.push({ grid: copyGrid(grid), wonCells, stepWin });
    collapse(grid, removed, rng, weights, pOrb);
  }

  const orbSum = sumOrbs(grid);
  const scCount = countScatters(grid);
  const orbMultiplier = clusterWin > 0 && orbSum > 0 ? orbSum : 1;
  const scatterWin = scatterPay(scCount) * bet;
  const win = clusterWin * orbMultiplier + scatterWin;

  return {
    steps,
    finalGrid: grid,
    clusterWin,
    orbSum,
    orbMultiplier,
    scCount,
    scatterWin,
    win
  };
}

function overwriteScatters(grid: TumbleCell[][], rng: Rng, target: number): void {
  const candidates: CellPos[] = [];
  let scatters = 0;
  for (let col = 0; col < TUMBLE_COLS; col++) {
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      const cell = grid[col][row];
      if (cell.kind === 'symbol' && cell.symbol === 'SC') scatters += 1;
      else if (cell.kind === 'symbol') candidates.push({ col, row });
    }
  }
  let needed = target - scatters;
  while (needed > 0 && candidates.length > 0) {
    const idx = rng.int(candidates.length);
    const pos = candidates.splice(idx, 1)[0];
    grid[pos.col][pos.row] = { kind: 'symbol', symbol: 'SC' };
    needed -= 1;
  }
}

function plantForcedOrb(grid: TumbleCell[][], rng: Rng): void {
  const cells: CellPos[] = [];
  for (let col = 0; col < TUMBLE_COLS; col++) {
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      cells.push({ col, row });
    }
  }
  for (let i = 0; i < 8; i++) {
    const idx = rng.int(cells.length);
    const pos = cells.splice(idx, 1)[0];
    grid[pos.col][pos.row] = { kind: 'symbol', symbol: 'H4' };
  }
  if (cells.length > 0) {
    const pos = cells.splice(rng.int(cells.length), 1)[0];
    grid[pos.col][pos.row] = { kind: 'orb', value: 500 };
  }
}

/**
 * Resolves one paid Olympus spin plus the whole free-spin bonus when it
 * triggers. Pure: no DOM, no timers, no wallet access.
 */
export function resolveTumbleSpin(
  rng: Rng,
  bet: number,
  ante: boolean,
  buyBonus: boolean,
  luck: LuckMode,
  godMode: GodModeCommand | null = null
): TumbleOutcome {
  const weights = symbolWeights(luck, ante);
  const pOrb = pOrbFor(luck, false);
  const cost = buyBonus ? bet * 100 : ante ? bet * 1.25 : bet;

  let grid = fillGrid(rng, weights, pOrb);
  let bonusTriggered = false;
  let base: TumbleChain;
  let triggerGrid: TumbleCell[][];

  if (buyBonus) {
    overwriteScatters(grid, rng, 4);
    const scCount = countScatters(grid);
    const scatterWin = scatterPay(scCount) * bet;
    base = {
      steps: [],
      finalGrid: grid,
      clusterWin: 0,
      orbSum: sumOrbs(grid),
      orbMultiplier: 1,
      scCount,
      scatterWin,
      win: scatterWin
    };
    triggerGrid = copyGrid(grid);
    bonusTriggered = true;
  } else {
    if (godMode === 'slot_freespins') {
      overwriteScatters(grid, rng, 4);
    } else if (godMode === 'slot_500x_orb') {
      plantForcedOrb(grid, rng);
    }
    base = runChain(grid, bet, rng, weights, pOrb);
    triggerGrid = copyGrid(base.finalGrid);
    bonusTriggered = base.scCount >= 4;
  }

  let globalMultiplier = 0;
  const freeSpins: FreeSpinResult[] = [];
  let freeSpinsWin = 0;

  if (bonusTriggered) {
    const fsWeights = symbolWeights(luck, false);
    const fsOrb = pOrbFor(luck, true);
    let remaining = FREE_SPIN_COUNT;
    let spinIndex = 0;
    if (godMode === 'slot_500x_orb') globalMultiplier += 500;

    while (remaining > 0 && spinIndex < MAX_FREE_SPINS) {
      remaining -= 1;
      spinIndex += 1;
      const chain = runChain(fillGrid(rng, fsWeights, fsOrb), bet, rng, fsWeights, fsOrb);
      const before = globalMultiplier;
      let spinWin = chain.clusterWin;
      if (spinWin > 0 && chain.orbSum > 0) {
        globalMultiplier += chain.orbSum;
        spinWin *= globalMultiplier;
      }
      spinWin += chain.scatterWin;
      const retriggered = chain.scCount >= 3;
      if (retriggered) remaining += FREE_SPIN_RETRIGGER;
      freeSpinsWin += spinWin;
      freeSpins.push({
        index: spinIndex,
        chain,
        globalMultiplierBefore: before,
        globalMultiplierAfter: globalMultiplier,
        win: spinWin,
        retriggered
      });
    }
  }

  const capValue = MAX_WIN_MULTIPLIER * bet;
  const rawTotal = base.win + freeSpinsWin;
  const totalWin = Math.min(rawTotal, capValue);

  return {
    mode: 'olympus',
    bet,
    cost,
    luck,
    ante,
    buyBonus,
    base,
    triggerGrid,
    freeSpins,
    freeSpinsWin,
    globalMultiplierFinal: globalMultiplier,
    bonusTriggered,
    totalWin,
    capped: rawTotal > capValue,
    capValue
  };
}

function drawRushSymbol(rng: Rng): RushSymbol {
  return rng.pickWeighted(RUSH_SYMBOLS, RUSH_WEIGHTS);
}

function drawRespinCell(rng: Rng, target: RushSymbol, forceLock: boolean): RushSymbol {
  if (forceLock) {
    return rng.next() < 0.5 ? target : 'W';
  }
  const u = rng.next();
  if (u < 0.22) return target;
  if (u < 0.28) return 'W';
  const symbols: RushSymbol[] = [];
  const weights: number[] = [];
  for (let i = 0; i < RUSH_SYMBOLS.length; i++) {
    const symbol = RUSH_SYMBOLS[i];
    if (symbol === 'W' || symbol === target) continue;
    symbols.push(symbol);
    weights.push(RUSH_WEIGHTS[i]);
  }
  return rng.pickWeighted(symbols, weights);
}

function evaluateRush(cells: readonly RushSymbol[], bet: number): {
  winningLines: number[];
  lineWins: RushLineWin[];
  winBeforeFullBoard: number;
  winningCells: Set<number>;
} {
  const winningLines: number[] = [];
  const lineWins: RushLineWin[] = [];
  const winningCells = new Set<number>();
  let win = 0;

  for (let line = 0; line < RUSH_LINES.length; line++) {
    const indexes = RUSH_LINES[line];
    const nonWild = indexes.map((i) => cells[i]).filter((s) => s !== 'W');
    let paySymbol: RushSymbol | null = null;
    if (nonWild.length === 0) paySymbol = 'W';
    else if (nonWild.every((s) => s === nonWild[0])) paySymbol = nonWild[0];
    if (!paySymbol) continue;
    const amount = (RUSH_PAY[paySymbol] * bet) / 5;
    win += amount;
    winningLines.push(line);
    lineWins.push({ line, symbol: paySymbol, amount });
    for (const i of indexes) winningCells.add(i);
  }

  return { winningLines, lineWins, winBeforeFullBoard: win, winningCells };
}

/**
 * Resolves one 3x3 Fortune Rush Turbo spin, including the Tiger Respin
 * feature when it triggers. Pure: no DOM, no wallet, no timers.
 */
export function resolveRushSpin(
  rng: Rng,
  bet: number,
  luck: LuckMode,
  godMode: GodModeCommand | null = null
): RushOutcome {
  const forced = godMode === 'slot_freespins' || godMode === 'slot_500x_orb';
  const triggered = forced || rng.next() < pRespinFor(luck);

  const cells: RushSymbol[] = [];
  for (let i = 0; i < 9; i++) cells.push(drawRushSymbol(rng));
  const stages: RushSymbol[][] = [];
  const lockedCells: number[] = [];
  let respinSymbol: RushSymbol | null = null;

  if (triggered) {
    respinSymbol = forced ? 'S1' : rng.pickWeighted(RESULT_SYMBOLS, RESULT_WEIGHTS);
    const locked = new Array<boolean>(9).fill(false);
    let firstDraw = true;

    for (let guard = 0; guard < 24; guard++) {
      for (let i = 0; i < 9; i++) {
        if (!locked[i]) cells[i] = drawRespinCell(rng, respinSymbol, forced);
      }
      let newLocks = 0;
      for (let i = 0; i < 9; i++) {
        if (!locked[i] && (cells[i] === respinSymbol || cells[i] === 'W')) {
          locked[i] = true;
          newLocks += 1;
        }
      }
      if (firstDraw && newLocks === 0) continue;
      firstDraw = false;
      stages.push([...cells]);
      if (newLocks === 0) break;
      if (locked.every((v) => v)) break;
    }

    for (let i = 0; i < 9; i++) if (locked[i]) lockedCells.push(i);
  }

  const evaluation = evaluateRush(cells, bet);
  const fullBoard = evaluation.winBeforeFullBoard > 0 && evaluation.winningCells.size === 9;
  const totalWin = fullBoard ? evaluation.winBeforeFullBoard * 10 : evaluation.winBeforeFullBoard;

  return {
    mode: 'rush',
    bet,
    cost: bet,
    luck,
    cells,
    winningLines: evaluation.winningLines,
    lineWins: evaluation.lineWins,
    winBeforeFullBoard: evaluation.winBeforeFullBoard,
    fullBoard,
    fullBoardMultiplier: fullBoard ? 10 : 1,
    totalWin,
    respin: {
      active: triggered,
      symbol: respinSymbol,
      lockedCells,
      stages
    }
  };
}

/** Path of the asset for each symbol, kept with the engine so view stays dumb. */
export const TUMBLE_SYMBOL_ASSET: Record<TumbleSymbol, string> = {
  L1: 'sym-diamond',
  L2: 'sym-emerald',
  L3: 'sym-amethyst',
  L4: 'sym-envelope',
  H1: 'sym-goldhex',
  H2: 'sym-wild',
  H3: 'sym-hourglass',
  H4: 'sym-crown',
  SC: 'sym-scatter'
};

export const TUMBLE_SYMBOL_LABEL: Record<TumbleSymbol, string> = {
  L1: 'Sapphire Gem',
  L2: 'Emerald Gem',
  L3: 'Amethyst Gem',
  L4: 'Ruby Sigil',
  H1: 'Golden Chalice',
  H2: 'Signet Ring',
  H3: 'Hourglass',
  H4: 'Crown',
  SC: 'Scatter'
};

export const RUSH_SYMBOL_ASSET: Record<RushSymbol, string> = {
  W: 'sym-wild',
  S1: 'sym-goldhex',
  S2: 'sym-emerald',
  S3: 'sym-hourglass',
  S4: 'sym-envelope',
  S5: 'sym-crown',
  S6: 'sym-amethyst',
  S7: 'sym-diamond'
};

export const RUSH_SYMBOL_LABEL: Record<RushSymbol, string> = {
  W: 'Golden Wild',
  S1: 'Gold Ingot',
  S2: 'Jade Charm',
  S3: 'Firecracker Bundle',
  S4: 'Red Envelope',
  S5: 'Lucky Coin Bag',
  S6: 'Mandarin Orange',
  S7: 'Paper Lantern'
};
