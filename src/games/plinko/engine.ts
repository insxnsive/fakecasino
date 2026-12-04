import { godMode } from '../../core/godmode';
import type { Rng } from '../../core/rng';
import type { LuckMode } from '../../core/types';

export type PlinkoRows = 8 | 12 | 16;
export type PlinkoRisk = 'low' | 'medium' | 'high';
export type PlinkoEdge = 'left' | 'right';

export interface PlinkoConfig {
  rows: PlinkoRows;
  risk: PlinkoRisk;
  stake: number;
}

export interface PlinkoContact {
  row: number;
  col: number;
  timeSec: number;
  x: number;
  y: number;
}

export interface FeverState {
  active: boolean;
  endsAtSec: number;
  paidBoostBalls: number;
  freeShower?: boolean;
}

export interface PlinkoBallPath {
  rows: PlinkoRows;
  risk: PlinkoRisk;
  stake: number;
  dropTimeSec: number;
  dirs: Array<'L' | 'R'>;
  bucketIndex: number;
  baseMultiplier: number;
  effectiveMultiplier: number;
  payout: number;
  contacts: PlinkoContact[];
  atGate: boolean;
  gateColumn: number;
  triggeredFever: boolean;
  clankedGate: boolean;
  settleTimeSec: number;
  spawnX: number;
}

export const ROW_OPTIONS: readonly PlinkoRows[] = [8, 12, 16];
export const RISK_OPTIONS: readonly PlinkoRisk[] = ['low', 'medium', 'high'];

/** Exact multiplier tables from ARCH-SPEC section 3.2, buckets left to right. */
export const PLINKO_TABLES: Record<PlinkoRows, Record<PlinkoRisk, readonly number[]>> = {
  8: {
    low: [6.5, 2, 1.1, 0.9, 0.5, 0.9, 1.1, 2, 6.5],
    medium: [14, 3, 1.2, 0.7, 0.3, 0.7, 1.2, 3, 14],
    high: [28, 3.8, 1.4, 0.3, 0.2, 0.3, 1.4, 3.8, 28]
  },
  12: {
    low: [10, 3, 1.5, 1.3, 1, 1, 0.5, 1, 1, 1.3, 1.5, 3, 10],
    medium: [32, 10, 3.5, 2, 1, 0.6, 0.3, 0.6, 1, 2, 3.5, 10, 32],
    high: [160, 24, 8, 1.7, 0.7, 0.2, 0.2, 0.2, 0.7, 1.7, 8, 24, 160]
  },
  16: {
    low: [16, 9, 2, 1.4, 1.3, 1.1, 1, 1, 0.5, 1, 1, 1.1, 1.3, 1.4, 2, 9, 16],
    medium: [100, 40, 10, 5, 3, 1.4, 0.9, 0.5, 0.3, 0.5, 0.9, 1.4, 3, 5, 10, 40, 100],
    high: [1000, 120, 25, 7, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 7, 25, 120, 1000]
  }
};

/** Base RTP per table, used by the self-tuning luck modes. */
export const PLINKO_BASE_RTP: Record<PlinkoRows, Record<PlinkoRisk, number>> = {
  8: { low: 0.9469, medium: 0.9477, high: 0.9484 },
  12: { low: 0.9517, medium: 0.9433, high: 0.9508 },
  16: { low: 0.9467, medium: 0.9513, high: 0.947 }
};

export const HOP_SEC = 0.16;
export const SETTLE_SEC = 0.12;
const GRAVITY_FACTOR = 4.76;
const LAUNCH_FACTOR = 1.38;
const MAX_BOOSTED_PAID_BALLS = 40;
export const FEVER_DURATION_SEC = 15;

export function tableFor(rows: PlinkoRows, risk: PlinkoRisk): readonly number[] {
  return PLINKO_TABLES[rows][risk];
}

export interface BoardGeometry {
  rows: PlinkoRows;
  dx: number;
  dy: number;
  top: number;
  gravity: number;
  vy0: number;
  t0: number;
  pegRadius: number;
  ballRadius: number;
}

const GEO_CACHE = new Map<PlinkoRows, BoardGeometry>();

export function boardGeometry(rows: PlinkoRows): BoardGeometry {
  const cached = GEO_CACHE.get(rows);
  if (cached) return cached;
  const dx = 1 / (rows + 3);
  const dy = 0.9 * dx;
  const top = 1.5 * dy;
  const gravity = (GRAVITY_FACTOR * dy) / (HOP_SEC * HOP_SEC);
  const vy0 = (-LAUNCH_FACTOR * dy) / HOP_SEC;
  const t0 = Math.sqrt((3 * dy) / gravity);
  const geo: BoardGeometry = {
    rows,
    dx,
    dy,
    top,
    gravity,
    vy0,
    t0,
    pegRadius: 0.11 * dx,
    ballRadius: 0.16 * dx
  };
  GEO_CACHE.set(rows, geo);
  return geo;
}

export function pegX(rows: PlinkoRows, row: number, i: number): number {
  const { dx } = boardGeometry(rows);
  return 0.5 + (i - (row + 2) / 2) * dx;
}

export function pegY(rows: PlinkoRows, row: number): number {
  const { dy, top } = boardGeometry(rows);
  return top + row * dy;
}

export function bucketX(rows: PlinkoRows, index: number): number {
  const { dx } = boardGeometry(rows);
  return 0.5 + (index - rows / 2) * dx;
}

export function bucketTopY(rows: PlinkoRows): number {
  const { dy } = boardGeometry(rows);
  return pegY(rows, rows - 1) + dy;
}

export function gateRow(rows: PlinkoRows): number {
  return Math.round(0.75 * rows);
}

/** Continuous gate sweep position in peg units, 4 second period. */
export function gateSweep(rows: PlinkoRows, timeSec: number): number {
  const g = gateRow(rows);
  return (g / 2) * (1 + Math.sin((2 * Math.PI * timeSec) / 4));
}

export function gateColumnAt(rows: PlinkoRows, timeSec: number): number {
  return Math.round(gateSweep(rows, timeSec));
}

export function gateX(rows: PlinkoRows, timeSec: number): number {
  const { dx } = boardGeometry(rows);
  const g = gateRow(rows);
  return 0.5 + (gateSweep(rows, timeSec) - g / 2) * dx;
}

export function gateY(rows: PlinkoRows): number {
  const { dy } = boardGeometry(rows);
  return pegY(rows, gateRow(rows)) - dy / 2;
}

/** Probability a ball that reaches the gate is allowed through. */
export function gatePassChance(rows: PlinkoRows, luck: LuckMode): number {
  const base = rows === 8 ? 0.00417 : rows === 12 ? 0.00653 : 0.00893;
  if (luck === 'streamer') return Math.min(1, base * 8);
  if (luck === 'pain') return base * 0.35;
  return base;
}

/** Fraction of drops that pass the gate column, for the 1 in 2000 headline. */
export const GATE_ALIGN_CHANCE: Record<PlinkoRows, number> = {
  8: 0.1198,
  12: 0.0765,
  16: 0.056
};

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function average(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total / values.length;
}

function edgeIndices(rows: PlinkoRows): number[] {
  return [0, 1, 2, rows - 2, rows - 1, rows];
}

function centerIndices(rows: PlinkoRows): number[] {
  return [rows / 2 - 1, rows / 2, rows / 2 + 1];
}

/** Picks the bucket index for a drop, honouring luck mixture and forced edges. */
function sampleBucketIndex(rng: Rng, rows: PlinkoRows, risk: PlinkoRisk, luck: LuckMode, forcedEdge: PlinkoEdge | null): number {
  if (forcedEdge) return forcedEdge === 'left' ? 0 : rows;

  const table = tableFor(rows, risk);
  const rtpBase = PLINKO_BASE_RTP[rows][risk];

  if (luck === 'streamer') {
    const edgeMean = average(edgeIndices(rows).map((i) => table[i]));
    const eps = clamp01((1.5 - rtpBase) / Math.max(1e-6, edgeMean - rtpBase));
    if (rng.next() < eps) {
      const edges = edgeIndices(rows);
      return edges[rng.int(edges.length)];
    }
  } else if (luck === 'pain') {
    const centerMean = average(centerIndices(rows).map((i) => table[i]));
    const eps = clamp01((rtpBase - 0.7) / Math.max(1e-6, rtpBase - centerMean));
    if (rng.next() < eps) {
      const centers = centerIndices(rows);
      return centers[rng.int(centers.length)];
    }
  }

  let rights = 0;
  for (let i = 0; i < rows; i++) {
    if (rng.next() < 0.5) rights++;
  }
  return rights;
}

/** Uniform random arrangement of exactly k rights among n moves. */
function arrangePath(rng: Rng, n: number, k: number): Array<'L' | 'R'> {
  const dirs: Array<'L' | 'R'> = [];
  let rightsLeft = k;
  for (let s = 0; s < n; s++) {
    const p = rightsLeft / (n - s);
    if (rng.next() < p) {
      dirs.push('R');
      rightsLeft--;
    } else {
      dirs.push('L');
    }
  }
  return dirs;
}

function countRights(dirs: Array<'L' | 'R'>, upto: number): number {
  let rights = 0;
  for (let i = 0; i < upto; i++) if (dirs[i] === 'R') rights++;
  return rights;
}

/** Deterministic per-hop cosmetic wobble weight in [-1, 1]. */
export function hopWobble(ball: Pick<PlinkoBallPath, 'dirs' | 'bucketIndex' | 'rows'>, hop: number): number {
  let h = (ball.bucketIndex + 1) * 2654435761;
  h = Math.imul(h ^ (hop + 1), 2246822519) >>> 0;
  for (let i = 0; i < ball.dirs.length; i++) {
    h = (Math.imul(h ^ (ball.dirs[i] === 'R' ? 3 : 7), 3266489917) + i) >>> 0;
  }
  return ((h >>> 8) / 16777216) * 2 - 1;
}

export function resolveBallDrop(
  rng: Rng,
  config: PlinkoConfig,
  dropTimeSec: number,
  luck: LuckMode = 'normal',
  forcedEdge: PlinkoEdge | null = null,
  feverState: FeverState = { active: false, endsAtSec: 0, paidBoostBalls: 0 }
): PlinkoBallPath {
  const { rows, risk, stake } = config;
  const geo = boardGeometry(rows);

  let forced = forcedEdge;
  if (!forced && godMode.consume('plinko_1000x')) {
    forced = rng.next() < 0.5 ? 'left' : 'right';
  }

  const bucketIndex = sampleBucketIndex(rng, rows, risk, luck, forced);
  const dirs = arrangePath(rng, rows, bucketIndex);

  const baseMultiplier = tableFor(rows, risk)[bucketIndex];
  const boosted = feverState.active && (feverState.freeShower === true || feverState.paidBoostBalls < MAX_BOOSTED_PAID_BALLS);
  const effectiveMultiplier = baseMultiplier * (boosted ? 2 : 1);
  const payout = stake * effectiveMultiplier;

  const contacts: PlinkoContact[] = [];
  for (let row = 0; row < rows; row++) {
    const rights = countRights(dirs, row);
    const col = rights + 1;
    contacts.push({
      row,
      col,
      timeSec: dropTimeSec + geo.t0 + row * HOP_SEC,
      x: pegX(rows, row, col),
      y: pegY(rows, row)
    });
  }

  const g = gateRow(rows);
  const gateTime = dropTimeSec + geo.t0 + (g - 0.5) * HOP_SEC;
  const gateColumn = gateColumnAt(rows, gateTime);
  const atGate = countRights(dirs, g) === gateColumn;
  let triggeredFever = false;
  let clankedGate = false;
  if (atGate) {
    if (!feverState.active && rng.next() < gatePassChance(rows, luck)) {
      triggeredFever = true;
    } else {
      clankedGate = true;
    }
  }

  return {
    rows,
    risk,
    stake,
    dropTimeSec,
    dirs,
    bucketIndex,
    baseMultiplier,
    effectiveMultiplier,
    payout,
    contacts,
    atGate,
    gateColumn,
    triggeredFever,
    clankedGate,
    settleTimeSec: dropTimeSec + geo.t0 + (rows + 1) * HOP_SEC,
    spawnX: 0.5 + rng.range(-0.02, 0.02) * geo.dx
  };
}

export interface BallPosition {
  x: number;
  y: number;
  settled: boolean;
  contactIndex: number;
}

/**
 * Analytic position of a resolved ball at nowSec. Pure function of the path,
 * so a dropped frame never changes where the ball is or where it lands.
 */
export function sampleBallPosition(
  ball: Pick<PlinkoBallPath, 'rows' | 'dropTimeSec' | 'dirs' | 'bucketIndex' | 'spawnX'>,
  nowSec: number,
  reducedMotion = false
): BallPosition {
  const { rows, dropTimeSec, dirs } = ball;
  const geo = boardGeometry(rows);
  const tau = nowSec - dropTimeSec;

  if (tau <= geo.t0) {
    const t = Math.max(0, tau);
    const fall = Math.min(1, t / geo.t0);
    return {
      x: ball.spawnX + (0.5 - ball.spawnX) * fall,
      y: geo.top - 1.5 * geo.dy + 0.5 * geo.gravity * t * t,
      settled: false,
      contactIndex: -1
    };
  }

  const hop = (tau - geo.t0) / HOP_SEC;
  const hopIndex = Math.min(rows, Math.floor(hop));

  if (hopIndex >= rows) {
    const bucketMouthY = bucketTopY(rows);
    return {
      x: bucketX(rows, ball.bucketIndex),
      y: bucketMouthY + Math.min(geo.dy * 0.45, ((tau - geo.t0 - rows * HOP_SEC) / SETTLE_SEC) * geo.dy * 0.45),
      settled: tau >= dropTimeSec + geo.t0 + (rows + 1) * HOP_SEC,
      contactIndex: rows - 1
    };
  }

  const local = (tau - geo.t0) - hopIndex * HOP_SEC;
  const tauLocal = Math.max(0, Math.min(HOP_SEC, local));
  const startRow = hopIndex;
  const rightsBefore = countRights(dirs, startRow);
  const x0 = 0.5 + (rightsBefore - startRow / 2) * geo.dx;
  const x1 = x0 + (dirs[startRow] === 'R' ? geo.dx / 2 : -geo.dx / 2);
  const t = tauLocal / HOP_SEC;

  let x = x0 + (x1 - x0) * t;
  if (!reducedMotion) {
    x += 0.06 * geo.dx * Math.sin(Math.PI * t) * hopWobble({ dirs, bucketIndex: ball.bucketIndex, rows }, startRow);
  }

  const y0 = pegY(rows, startRow);
  const y = y0 + geo.vy0 * tauLocal + 0.5 * geo.gravity * tauLocal * tauLocal;

  return { x, y, settled: false, contactIndex: startRow };
}

/** True when a ball's settle time has been reached. */
export function isBallSettled(ball: Pick<PlinkoBallPath, 'settleTimeSec'>, nowSec: number): boolean {
  return nowSec >= ball.settleTimeSec;
}

/** Index of the peg contact just passed, or -1 before row 0. */
export function lastContactIndex(rows: PlinkoRows, dropTimeSec: number, nowSec: number): number {
  const geo = boardGeometry(rows);
  if (nowSec < dropTimeSec + geo.t0) return -1;
  return Math.min(rows - 1, Math.floor((nowSec - dropTimeSec - geo.t0) / HOP_SEC));
}
