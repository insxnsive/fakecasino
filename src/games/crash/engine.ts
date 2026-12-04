import { createRng, type Rng } from '../../core/rng';
import { godMode } from '../../core/godmode';
import type { LuckMode } from '../../core/types';

/**
 * AstroCrash engine. Pure math and round timing only: no DOM, no canvas.
 * The outcome (crash point) is always resolved before any animation runs.
 */

export const FLIGHT_RATE = 0.065;
export const BETTING_MS = 7000;
export const CRASHED_MS = 3000;
export const MIN_BET = 1;
export const MAX_BET = 10000;
export const MIN_TARGET = 1.01;
export const MAX_TARGET = 10000;
export const HISTORY_LIMIT = 25;
export const BOT_COUNT = 40;

export type RoundPhase = 'betting' | 'in-flight' | 'crashed';
export type PanelId = 'A' | 'B';
export type PanelState = 'idle' | 'queued' | 'active' | 'half-cashed' | 'cashed-out' | 'crashed';
export type CosmicPhaseId = 'launchpad' | 'stratosphere' | 'deep-space' | 'wormhole';

export interface CosmicPhase {
  id: CosmicPhaseId;
  label: string;
  min: number;
  max: number;
  reachedAt: number;
  accent: string;
}

export const COSMIC_PHASES: readonly CosmicPhase[] = [
  { id: 'launchpad', label: 'LAUNCHPAD', min: 1, max: 2, reachedAt: 0, accent: '#62eeff' },
  { id: 'stratosphere', label: 'STRATOSPHERE', min: 2, max: 10, reachedAt: 10.7, accent: '#ffc94a' },
  { id: 'deep-space', label: 'DEEP SPACE', min: 10, max: 100, reachedAt: 35.4, accent: '#ff38b8' },
  { id: 'wormhole', label: 'WORMHOLE OVERDRIVE', min: 100, max: Infinity, reachedAt: 70.8, accent: '#9c58ff' }
];

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function clampBet(value: number): number {
  if (!Number.isFinite(value)) return MIN_BET;
  return round2(Math.min(MAX_BET, Math.max(MIN_BET, value)));
}

export function multiplierAt(seconds: number): number {
  if (seconds <= 0) return 1;
  return Math.exp(FLIGHT_RATE * seconds);
}

export function displayMultiplier(multiplier: number): number {
  return Math.floor(multiplier * 100) / 100;
}

export function crashTimeMs(crashPoint: number): number {
  if (crashPoint <= 1) return 0;
  return (Math.log(crashPoint) / FLIGHT_RATE) * 1000;
}

export function phaseForMultiplier(multiplier: number): CosmicPhase {
  for (let i = COSMIC_PHASES.length - 1; i >= 0; i -= 1) {
    if (multiplier >= COSMIC_PHASES[i].min) return COSMIC_PHASES[i];
  }
  return COSMIC_PHASES[0];
}

export function formatMultiplier(multiplier: number): string {
  return `${multiplier.toFixed(2)}x`;
}

// ---------------------------------------------------------------- crash point

function rollNormal(rng: Rng): number {
  if (rng.next() < 0.03) return 1;
  const r2 = rng.next();
  return Math.max(1, Math.floor(100 / (1 - r2)) / 100);
}

export function forcedHundredPoint(rng: Rng): number {
  return round2(125 * Math.pow(950 / 125, rng.next()));
}

/** Exact crash-point sampling per ARCH-SPEC 4.1. */
export function rollCrashPoint(rng: Rng, luck: LuckMode, forced100x = false): number {
  if (forced100x) return forcedHundredPoint(rng);
  if (luck === 'streamer') {
    if (rng.next() < 0.35) return round2(10 * Math.pow(50, rng.next()));
    return rollNormal(rng);
  }
  if (luck === 'pain') {
    if (rng.next() < 0.6) return round2(1 + Math.floor(50 * rng.next()) / 100);
    return Math.max(1.5, rollNormal(rng));
  }
  return rollNormal(rng);
}

// ---------------------------------------------------------------- panels

export interface BetPanel {
  id: PanelId;
  state: PanelState;
  bet: number;
  autoTarget: number | null;
  halfTarget: number | null;
  autoBet: boolean;
  /** Total credited to this panel this round. */
  banked: number;
  /** Stake still riding after a 50% cashout. */
  riding: number;
  lastMultiplier: number | null;
}

export type PayoutKind = 'cashout' | 'half' | 'auto' | 'auto-half';

export interface PanelPayout {
  panel: PanelId;
  amount: number;
  multiplier: number;
  kind: PayoutKind;
  /** Panel total credited this round after this payout. */
  total: number;
  /** Panel stake for this round. */
  stake: number;
}

export interface AutoQueue {
  panel: PanelId;
  amount: number;
}

export interface TickResult {
  launched: boolean;
  launchedCrashPoint: number | null;
  crashed: boolean;
  crashedAt: number | null;
  roundEnded: boolean;
  payouts: PanelPayout[];
  autoQueued: AutoQueue[];
}

export interface SettleSummary {
  payouts: PanelPayout[];
  refunds: AutoQueue[];
  paid: number;
  refunded: number;
  lost: number;
}

export interface CrashEngineOptions {
  luck?: () => LuckMode;
  history?: readonly number[];
  rng?: Rng;
}

function emptyTick(): TickResult {
  return {
    launched: false,
    launchedCrashPoint: null,
    crashed: false,
    crashedAt: null,
    roundEnded: false,
    payouts: [],
    autoQueued: []
  };
}

export class CrashEngine {
  readonly rng: Rng;
  private readonly luckFn: () => LuckMode;

  phase: RoundPhase = 'betting';
  round = 0;
  crashPoint = 1;
  roundStartedAt = 0;
  bettingEndsAt = 0;
  launchedAt = 0;
  crashAt = Number.POSITIVE_INFINITY;
  nextRoundAt = 0;
  history: number[] = [];

  readonly panels: Record<PanelId, BetPanel>;

  private pendingForced = false;

  constructor(now: number, options: CrashEngineOptions = {}) {
    this.rng = options.rng ?? createRng('crash');
    this.luckFn = options.luck ?? (() => 'normal');
    if (options.history) this.history = options.history.slice(0, HISTORY_LIMIT);
    this.panels = {
      A: this.emptyPanel('A'),
      B: this.emptyPanel('B')
    };
    this.beginBetting(now);
  }

  private emptyPanel(id: PanelId): BetPanel {
    return {
      id,
      state: 'idle',
      bet: 10,
      autoTarget: null,
      halfTarget: null,
      autoBet: false,
      banked: 0,
      riding: 0,
      lastMultiplier: null
    };
  }

  private rollRoundPoint(): number {
    const forced = this.pendingForced || godMode.consume('crash_100x');
    this.pendingForced = false;
    return rollCrashPoint(this.rng, this.luckFn(), forced);
  }

  beginBetting(now: number): void {
    this.round += 1;
    this.phase = 'betting';
    this.roundStartedAt = now;
    this.bettingEndsAt = now + BETTING_MS;
    this.crashPoint = this.rollRoundPoint();
    this.crashAt = Number.POSITIVE_INFINITY;
    this.nextRoundAt = 0;
  }

  private launch(at: number): void {
    this.phase = 'in-flight';
    this.launchedAt = at;
    this.crashAt = at + crashTimeMs(this.crashPoint);
    for (const panel of [this.panels.A, this.panels.B]) {
      if (panel.state === 'queued') {
        panel.state = 'active';
        panel.riding = panel.bet;
        panel.banked = 0;
        panel.lastMultiplier = null;
      }
    }
  }

  /** Time since launch in seconds, clamped to the crash time. */
  flightSeconds(now: number): number {
    if (this.phase !== 'in-flight') return 0;
    const end = Math.min(now, this.crashAt);
    return Math.max(0, (end - this.launchedAt) / 1000);
  }

  /** Capped multiplier for display; after the crash this equals C. */
  currentMultiplier(now: number): number {
    if (this.phase === 'crashed') return this.crashPoint;
    if (this.phase === 'betting') return 1;
    return Math.min(multiplierAt(this.flightSeconds(now)), this.crashPoint);
  }

  nextRoundIn(now: number): number {
    if (this.phase === 'betting') return Math.max(0, this.bettingEndsAt - now);
    if (this.phase === 'crashed') return Math.max(0, this.nextRoundAt - now);
    return 0;
  }

  tick(now: number): TickResult {
    const result = emptyTick();
    let guard = 0;
    while (guard < 600) {
      guard += 1;

      if (this.phase === 'betting') {
        if (now < this.bettingEndsAt) break;
        this.launch(this.bettingEndsAt);
        result.launched = true;
        result.launchedCrashPoint = this.crashPoint;
        continue;
      }

      if (this.phase === 'in-flight') {
        const capped = Math.min(multiplierAt(this.flightSeconds(now)), this.crashPoint);
        this.settleAutos(capped, result.payouts);
        if (now >= this.crashAt) {
          this.phase = 'crashed';
          this.crashPanels();
          this.pushHistory();
          result.crashed = true;
          result.crashedAt = this.crashPoint;
          this.nextRoundAt = this.crashAt + CRASHED_MS;
          continue;
        }
        break;
      }

      // crashed
      if (now < this.nextRoundAt) break;
      this.finishRound(result.autoQueued, now - this.nextRoundAt < 250);
      result.roundEnded = true;
      this.beginBetting(this.nextRoundAt);
    }
    return result;
  }

  private settleAutos(multiplier: number, payouts: PanelPayout[]): void {
    for (const panel of [this.panels.A, this.panels.B]) {
      if (panel.state === 'active' && panel.halfTarget !== null && panel.halfTarget <= multiplier) {
        const target = panel.halfTarget;
        const amount = round2(panel.bet * 0.5 * target);
        panel.riding = round2(panel.bet * 0.5);
        panel.banked = round2(panel.banked + amount);
        panel.state = 'half-cashed';
        panel.lastMultiplier = target;
        payouts.push({ panel: panel.id, amount, multiplier: target, kind: 'auto-half', total: panel.banked, stake: panel.bet });
      }
      if (
        (panel.state === 'active' || panel.state === 'half-cashed') &&
        panel.autoTarget !== null &&
        panel.autoTarget <= multiplier
      ) {
        const target = panel.autoTarget;
        const amount = round2(panel.riding * target);
        panel.banked = round2(panel.banked + amount);
        panel.lastMultiplier = target;
        panel.state = 'cashed-out';
        panel.riding = 0;
        payouts.push({ panel: panel.id, amount, multiplier: target, kind: 'auto', total: panel.banked, stake: panel.bet });
      }
    }
  }

  private crashPanels(): void {
    for (const panel of [this.panels.A, this.panels.B]) {
      if (panel.state === 'active' || panel.state === 'half-cashed') {
        panel.state = 'crashed';
        panel.riding = 0;
      }
    }
  }

  private pushHistory(): void {
    this.history = [this.crashPoint, ...this.history].slice(0, HISTORY_LIMIT);
  }

  private finishRound(autoQueued: AutoQueue[], live: boolean): void {
    for (const panel of [this.panels.A, this.panels.B]) {
      const ended = panel.state === 'cashed-out' || panel.state === 'crashed';
      if (live && panel.autoBet && panel.bet >= MIN_BET && (ended || panel.state === 'idle')) {
        panel.state = 'queued';
        autoQueued.push({ panel: panel.id, amount: panel.bet });
      } else if (ended) {
        panel.state = 'idle';
      }
      panel.banked = 0;
      panel.riding = 0;
      panel.lastMultiplier = null;
    }
  }

  // -------------------------------------------------------------- commands

  canQueue(panelId: PanelId): boolean {
    return this.panels[panelId].state === 'idle';
  }

  queueBet(panelId: PanelId, amount: number): boolean {
    const panel = this.panels[panelId];
    if (panel.state !== 'idle') return false;
    const bet = clampBet(amount);
    if (!Number.isFinite(bet) || bet < MIN_BET) return false;
    panel.bet = bet;
    panel.state = 'queued';
    panel.banked = 0;
    panel.riding = 0;
    panel.lastMultiplier = null;
    return true;
  }

  cancelQueued(panelId: PanelId): number | null {
    const panel = this.panels[panelId];
    if (panel.state !== 'queued') return null;
    panel.state = 'idle';
    return panel.bet;
  }

  setAutoBet(panelId: PanelId, enabled: boolean): void {
    this.panels[panelId].autoBet = enabled;
  }

  setAutoTargets(panelId: PanelId, auto: number | null, half: number | null): string | null {
    if (auto !== null && (!Number.isFinite(auto) || auto < MIN_TARGET || auto > MAX_TARGET)) {
      return `AUTO CASHOUT must be ${MIN_TARGET.toFixed(2)}x to ${MAX_TARGET.toFixed(2)}x.`;
    }
    if (half !== null && (!Number.isFinite(half) || half < MIN_TARGET || half > MAX_TARGET)) {
      return `50% AUTO target must be ${MIN_TARGET.toFixed(2)}x to ${MAX_TARGET.toFixed(2)}x.`;
    }
    if (auto !== null && half !== null && half >= auto) {
      return '50% target must be below the full AUTO CASHOUT target.';
    }
    const panel = this.panels[panelId];
    panel.autoTarget = auto === null ? null : round2(auto);
    panel.halfTarget = half === null ? null : round2(half);
    return null;
  }

  manualCashout(panelId: PanelId, now: number): PanelPayout | null {
    if (this.phase !== 'in-flight' || now >= this.crashAt) return null;
    const raw = multiplierAt((now - this.launchedAt) / 1000);
    if (raw >= this.crashPoint) return null;
    const panel = this.panels[panelId];
    if (panel.state !== 'active' && panel.state !== 'half-cashed') return null;
    const multiplier = displayMultiplier(raw);
    const amount = round2(panel.riding * multiplier);
    panel.banked = round2(panel.banked + amount);
    panel.lastMultiplier = multiplier;
    panel.state = 'cashed-out';
    panel.riding = 0;
    return { panel: panelId, amount, multiplier, kind: 'cashout', total: panel.banked, stake: panel.bet };
  }

  manualHalfCashout(panelId: PanelId, now: number): PanelPayout | null {
    if (this.phase !== 'in-flight' || now >= this.crashAt) return null;
    const raw = multiplierAt((now - this.launchedAt) / 1000);
    if (raw >= this.crashPoint) return null;
    const panel = this.panels[panelId];
    if (panel.state !== 'active') return null;
    const multiplier = displayMultiplier(raw);
    const amount = round2(panel.bet * 0.5 * multiplier);
    panel.banked = round2(panel.banked + amount);
    panel.riding = round2(panel.bet * 0.5);
    panel.lastMultiplier = multiplier;
    panel.state = 'half-cashed';
    return { panel: panelId, amount, multiplier, kind: 'half', total: panel.banked, stake: panel.bet };
  }

  /** God mode: raise the current crash point or force the next one. */
  forceHundred(now: number): void {
    godMode.consume('crash_100x');
    if (this.phase === 'in-flight') {
      const draw = forcedHundredPoint(this.rng);
      this.crashPoint = Math.max(draw, round2(displayMultiplier(this.currentMultiplier(now)) + 25));
      this.crashAt = this.launchedAt + crashTimeMs(this.crashPoint);
      return;
    }
    if (this.phase === 'betting') {
      this.crashPoint = forcedHundredPoint(this.rng);
      return;
    }
    this.pendingForced = true;
  }

  // -------------------------------------------------------------- unmount

  /**
   * Settle analytically when the view unmounts mid-round.
   * Auto targets at or below C pay at exactly their target. Queued bets refund.
   */
  settleOnUnmount(): SettleSummary {
    const payouts: PanelPayout[] = [];
    const refunds: AutoQueue[] = [];
    const crashPoint = this.crashPoint;

    for (const panel of [this.panels.A, this.panels.B]) {
      if (panel.state === 'queued') {
        refunds.push({ panel: panel.id, amount: panel.bet });
        panel.state = 'idle';
        continue;
      }
      if (panel.state !== 'active' && panel.state !== 'half-cashed') continue;

      if (panel.state === 'active' && panel.halfTarget !== null && panel.halfTarget <= crashPoint) {
        const target = panel.halfTarget;
        const amount = round2(panel.bet * 0.5 * target);
        panel.riding = round2(panel.bet * 0.5);
        panel.banked = round2(panel.banked + amount);
        panel.state = 'half-cashed';
        payouts.push({ panel: panel.id, amount, multiplier: target, kind: 'auto-half', total: panel.banked, stake: panel.bet });
      }

      if (panel.autoTarget !== null && panel.autoTarget <= crashPoint) {
        const target = panel.autoTarget;
        const amount = round2(panel.riding * target);
        panel.banked = round2(panel.banked + amount);
        panel.state = 'cashed-out';
        panel.riding = 0;
        payouts.push({ panel: panel.id, amount, multiplier: target, kind: 'auto', total: panel.banked, stake: panel.bet });
      } else {
        panel.riding = 0;
        panel.state = 'crashed';
      }
    }

    const paid = round2(payouts.reduce((sum, item) => sum + item.amount, 0));
    const refunded = round2(refunds.reduce((sum, item) => sum + item.amount, 0));
    return { payouts, refunds, paid, refunded, lost: 0 };
  }
}

// ---------------------------------------------------------------- bot lobby

export type BotArchetype = 'Scalper' | 'Grinder' | 'Hunter' | 'Moonboy' | 'Diamond';

export interface CrashBot {
  name: string;
  bet: number;
  target: number;
  halfTarget: number | null;
  archetype: BotArchetype;
  joinAt: number;
}

export interface BotPool {
  names: string[];
  regulars: string[];
}

export interface BotView {
  status: 'waiting' | 'riding' | 'half' | 'cashed' | 'busted';
  label: string;
  paid: number;
}

const ADJECTIVES = [
  'Neon', 'Turbo', 'Cosmic', 'Lunar', 'Solar', 'Pixel', 'Rocket', 'Orbit', 'Hyper', 'Nova',
  'Velvet', 'Static', 'Chrome', 'Crimson', 'Midnight', 'Quasar', 'Photon', 'Warp', 'Gravity', 'Echo'
];

const NOUNS = [
  'Comet', 'Nebula', 'Pilot', 'Drifter', 'Ranger', 'Vector', 'Pulse', 'Meteor', 'Voyager', 'Probe',
  'Cruiser', 'Signal'
];

export function roundNice(value: number): number {
  if (value < 10) return Math.max(1, Math.round(value));
  if (value < 100) return Math.max(5, Math.round(value / 5) * 5);
  if (value < 1000) return Math.round(value / 25) * 25;
  return Math.round(value / 100) * 100;
}

export function createBotPool(rng: Rng): BotPool {
  const names: string[] = [];
  const seen = new Set<string>();
  let guard = 0;
  while (names.length < 120 && guard < 5000) {
    guard += 1;
    const base = `${ADJECTIVES[rng.int(ADJECTIVES.length)]}${NOUNS[rng.int(NOUNS.length)]}`;
    const suffix = rng.next() < 0.35 ? String(10 + rng.int(90)) : '';
    const name = `${base}${suffix}`;
    if (seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  while (names.length < 120) names.push(`Pilot${names.length + 1}`);
  const pool = names.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return { names, regulars: pool.slice(0, 8) };
}

function pickArchetype(rng: Rng): BotArchetype {
  const roll = rng.next();
  if (roll < 0.4) return 'Scalper';
  if (roll < 0.7) return 'Grinder';
  if (roll < 0.9) return 'Hunter';
  if (roll < 0.98) return 'Moonboy';
  return 'Diamond';
}

function targetFor(rng: Rng, archetype: BotArchetype): number {
  switch (archetype) {
    case 'Scalper':
      return round2(rng.range(1.1, 1.6));
    case 'Grinder':
      return round2(rng.range(1.6, 3));
    case 'Hunter':
      return round2(rng.logUniform(3, 20));
    case 'Moonboy':
      return round2(rng.logUniform(20, 200));
    default:
      return round2(rng.logUniform(200, 1000));
  }
}

export function createBotRound(rng: Rng, pool: BotPool): CrashBot[] {
  const chosen: string[] = pool.regulars.slice(0, 8);
  const taken = new Set(chosen);
  const rest: string[] = [];
  for (const name of pool.names) {
    if (!taken.has(name)) rest.push(name);
  }
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    const tmp = rest[i];
    rest[i] = rest[j];
    rest[j] = tmp;
  }
  const fillCount = BOT_COUNT - chosen.length;
  for (let i = 0; i < fillCount && i < rest.length; i += 1) {
    chosen.push(rest[i]);
  }

  const bots: CrashBot[] = chosen.map((name) => {
    const archetype = pickArchetype(rng);
    const mean = rng.next() < 0.05 ? 2000 : 40;
    const rawBet = Math.exp(Math.log(mean) + 1.3 * rng.normal());
    const bet = Math.min(25000, Math.max(1, roundNice(rawBet)));
    const target = targetFor(rng, archetype);
    let halfTarget: number | null = null;
    if (rng.next() < 0.25) {
      const half = round2(1 + (target - 1) * rng.range(0.3, 0.6));
      if (half >= 1.05 && half < target) halfTarget = half;
    }
    return {
      name,
      bet,
      target,
      halfTarget,
      archetype,
      joinAt: rng.range(0, 0.85 * BETTING_MS)
    };
  });

  bots.sort((a, b) => b.bet - a.bet);
  return bots;
}

export function botOutcome(bot: CrashBot, joined: boolean, multiplier: number, crashed: boolean): BotView {
  if (!joined) return { status: 'waiting', label: 'JOINING', paid: 0 };
  if (bot.halfTarget !== null && multiplier >= bot.halfTarget) {
    if (multiplier >= bot.target) {
      return {
        status: 'cashed',
        label: 'CASHED',
        paid: round2(bot.bet * 0.5 * bot.halfTarget + bot.bet * 0.5 * bot.target)
      };
    }
    return {
      status: 'half',
      label: 'HALF',
      paid: round2(bot.bet * 0.5 * bot.halfTarget)
    };
  }
  if (multiplier >= bot.target) {
    return { status: 'cashed', label: 'CASHED', paid: round2(bot.bet * bot.target) };
  }
  if (crashed) return { status: 'busted', label: 'BUSTED', paid: 0 };
  return { status: 'riding', label: 'RIDING', paid: 0 };
}

// ---------------------------------------------------------------- chat

export type ChatKind = 'idle' | 'launch' | 'climbing' | 'brag' | 'salt' | 'hype' | 'rain';

export interface ChatVars {
  name: string;
  m: string;
  amt: string;
}

export const CHAT_TEMPLATES: Record<ChatKind, readonly string[]> = {
  idle: [
    '{name} is warming up the thrusters.',
    '{name} says the curve looks sleepy today.',
    'Anyone else waiting for the next launch?',
    '{name} is counting fake credits.',
    'Two consoles, zero self control.',
    '{name} is stretching before the flight.',
    'The planet looks close tonight.',
    '{name} is reading the last 25 hops.',
    'Fake bets only. Real adrenaline.',
    '{name} is sipping a zero gravity drink.',
    'Who is riding both panels this round?',
    'The lobby smells like burnt rocket fuel.'
  ],
  launch: [
    'Liftoff. {name} is strapped in.',
    'Engines lit. Here we go.',
    '{name} says no turning back now.',
    'Launch confirmed. Grid is live.',
    '{name} is holding the armrests.',
    'Another rocket, another story.',
    '{name} is in for the whole ride.',
    'Clear the pad. We are moving.',
    'Flight controls are green.',
    '{name} bet the rent. Fake rent.',
    'Curve is awake. Eyes on the line.',
    '{name} says see you at 2x.'
  ],
  climbing: [
    '{m} and climbing. Hands steady.',
    '{name} is watching the multiplier tick.',
    'Any second now, cash out.',
    '{m} feels heavier than it looks.',
    '{name} says the curve has legs.',
    'Do not get greedy at {m}.',
    'The line is bending upward.',
    '{name} is one deep breath away.',
    'Half now or hold? Classic.',
    '{m} and the console is glowing.',
    '{name} says the rocket is singing.',
    'Eyes on the exit, not the stars.'
  ],
  brag: [
    'Cashed {m}. {name} is insufferable now.',
    '{name} banked {amt} at {m}.',
    'Told you the curve was friendly.',
    '{m} exit. Fake money, real grin.',
    '{name} pressed the button at the right time.',
    'Cashout at {m}. Smooth landing.',
    '{name} is buying the whole lobby a fake drink.',
    'That was a clean {m} exit.',
    'Banked {amt}. No notes.',
    '{name} says the secret is leaving early.',
    '{m} and out. Textbook.',
    'Somebody stop {name} before they get cocky.'
  ],
  salt: [
    '{m}? That was barely a hop.',
    '{name} is staring at the screen.',
    'Instant bust. Cool. Great. Love it.',
    'The rocket tripped on the pad.',
    '{name} says the curve owes an apology.',
    'Three seconds. That is a new record.',
    'Fake money still hurts a little.',
    '{name} is taking a fake breather.',
    'Who unplugged the engine?',
    'That crash was personal.',
    '{name} is rewriting the exit plan.',
    'Next round is the one. Probably.'
  ],
  hype: [
    '{m}. Absolute interstellar nonsense.',
    '{name} is screaming at the planet.',
    'The rocket is past the moon.',
    '{m} and still climbing. Unreal.',
    '{name} says this is the one.',
    'Deep space numbers on the board.',
    'Somebody check the fuel gauge.',
    '{m}. The lobby has lost its mind.',
    '{name} is calling their fake accountant.',
    'Wormhole weather looks excellent.',
    '{m} on the ribbon. Pink and gold.',
    '{name} says do not look down.'
  ],
  rain: [
    'Fake rain. {amt} for whoever grabs it.',
    '{name} is already clicking.',
    'Free fake credits falling from nowhere.',
    '{name} says it is basically a salary.',
    'Rain window is open. Move.',
    'Claim it before the bots do.',
    '{name} caught the chime.',
    'Fake rain, real noise.',
    'The sky is leaking play money.',
    '{name} is dancing in the credits.',
    'Grab the claim button. It is right there.',
    'Two minutes of fake weather.'
  ]
};

const STICKERS = ['prop-planet', 'sym-diamond', 'badge-fever', 'mascot-spaceman', 'prop-explosion'] as const;

export interface ChatMessage {
  text: string;
  kind: ChatKind;
  sticker: string | null;
}

function fillTemplate(template: string, vars: ChatVars): string {
  return template.replace(/\{name\}/g, vars.name).replace(/\{m\}/g, vars.m).replace(/\{amt\}/g, vars.amt);
}

export function makeChatMessage(rng: Rng, kind: ChatKind, vars: ChatVars, withSticker = true): ChatMessage {
  const list = CHAT_TEMPLATES[kind];
  const template = list[rng.int(list.length)];
  const sticker = withSticker && rng.next() < 0.3 ? STICKERS[rng.int(STICKERS.length)] : null;
  return { text: fillTemplate(template, vars), kind, sticker };
}

export function poisson(rng: Rng, lambda: number): number {
  if (lambda <= 0) return 0;
  const limit = Math.exp(-lambda);
  let count = 0;
  let product = 1;
  do {
    count += 1;
    product *= rng.next();
  } while (product > limit && count < 40);
  return count - 1;
}

export function nextChatDelayMs(rng: Rng, lambda: number): number {
  const u = Math.max(1e-9, 1 - rng.next());
  return (-Math.log(u) / Math.max(0.05, lambda)) * 1000;
}

export function crashChatCount(rng: Rng, crashPoint: number): number {
  const lambda = 2 + (crashPoint < 1.2 ? 3 : 0) + (crashPoint >= 10 ? 4 : 0);
  return 3 + poisson(rng, lambda);
}

export function nextRainDelayMs(rng: Rng): number {
  return 120000 + rng.next() * 120000;
}

export function chatLambda(phase: RoundPhase, multiplier: number): number {
  if (phase === 'betting') return 0.6;
  if (phase === 'in-flight') return multiplier >= 10 ? 1.5 : 1;
  return 0.7;
}



