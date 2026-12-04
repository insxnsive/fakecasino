import { assets } from '../../core/assets';
import { godMode } from '../../core/godmode';
import { createRng } from '../../core/rng';
import { sound } from '../../core/sound';
import type { GodModeCommand } from '../../core/types';
import { prefersReducedMotion, vfx } from '../../core/vfx';
import { getWinTier, wallet } from '../../core/wallet';
import type { WinTier } from '../../core/types';
import {
  CrashEngine,
  MAX_BET,
  MIN_BET,
  botOutcome,
  chatLambda,
  crashChatCount,
  createBotPool,
  createBotRound,
  displayMultiplier,
  formatMultiplier,
  makeChatMessage,
  nextChatDelayMs,
  nextRainDelayMs,
  phaseForMultiplier
} from './engine';
import type {
  AutoQueue,
  BotPool,
  ChatKind,
  CrashBot,
  PanelId,
  PanelPayout
} from './engine';

const crashRng = createRng('crash');
const botRng = createRng('crash-bots');
const chatRng = createRng('crash-chat');
const botPool: BotPool = createBotPool(botRng);

let historyCache: number[] = [];
let pendingSummary: string | null = null;

const RAIN_AMOUNT = 500;
const RAIN_MS = 12000;
const CHAT_LIMIT = 60;

const MATH_LINES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

function money(value: number): string {
  return `F$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function clampAmount(value: number): number {
  if (!Number.isFinite(value)) return MIN_BET;
  return Math.round(Math.min(MAX_BET, Math.max(MIN_BET, value)) * 100) / 100;
}

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

interface PanelRefs {
  root: HTMLElement;
  state: HTMLElement;
  betInput: HTMLInputElement;
  chips: HTMLButtonElement[];
  autoToggle: HTMLInputElement;
  autoInput: HTMLInputElement;
  halfToggle: HTMLInputElement;
  halfInput: HTMLInputElement;
  autoBet: HTMLInputElement;
  error: HTMLElement;
  primary: HTMLButtonElement;
  cancel: HTMLButtonElement;
  cashout: HTMLButtonElement;
  halfCashout: HTMLButtonElement;
  potential: HTMLElement;
}

interface BotRowRefs {
  state: HTMLElement;
}

interface ChatEntry {
  kind: ChatKind;
  at: number;
}

interface Explosion {
  x: number;
  y: number;
  at: number;
  sparks: Array<{ angle: number; speed: number; size: number }>;
}

const TIER_RANK: Record<WinTier, number> = { none: 0, nice: 1, big: 2, mega: 3, giga: 4 };

export class CrashView {
  private host: HTMLElement | null = null;
  private ctrl: AbortController | null = null;
  private ro: ResizeObserver | null = null;
  private raf = 0;
  private timers = new Set<number>();

  private engine: CrashEngine | null = null;
  private reduced = false;

  private wrapEl: HTMLElement | null = null;
  private stageEl: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private staticCanvas: HTMLCanvasElement | null = null;
  private w = 0;
  private h = 0;

  private historyEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private multEl: HTMLElement | null = null;
  private phaseEl: HTMLElement | null = null;
  private subEl: HTMLElement | null = null;
  private riggedEl: HTMLElement | null = null;
  private armedEl: HTMLElement | null = null;
  private toastEl: HTMLElement | null = null;
  private liveEl: HTMLElement | null = null;

  private botListEl: HTMLElement | null = null;
  private botSummaryEl: HTMLElement | null = null;
  private chatEl: HTMLElement | null = null;
  private rainEl: HTMLElement | null = null;
  private rainCountEl: HTMLElement | null = null;
  private rainBtn: HTMLButtonElement | null = null;

  private panels: Record<PanelId, PanelRefs | null> = { A: null, B: null };
  private tierShown: Record<PanelId, WinTier> = { A: 'none', B: 'none' };

  private bots: CrashBot[] = [];
  private botRows: BotRowRefs[] = [];
  private botRenderedAt = 0;

  private nextChatAt = 0;
  private chatQueue: ChatEntry[] = [];
  private lastChatText = '';

  private rain = { active: false, endsAt: 0, claimed: false, nextAt: 0 };
  private rainTickAt = 0;

  private panelSyncAt = 0;
  private hudCache = '';
  private panelCache: Record<PanelId, string> = { A: '', B: '' };

  private sprites: {
    spaceman: HTMLImageElement | null;
    planet: HTMLImageElement | null;
    explosion: HTMLImageElement | null;
  } = { spaceman: null, planet: null, explosion: null };

  private lastAstro: { x: number; y: number } | null = null;
  private trail: Array<{ x: number; y: number; t: number }> = [];
  private lastTrailAt = 0;
  private explosion: Explosion | null = null;
  private lastPhaseId = 'launchpad';
  private prevAccent = '#62eeff';
  private currentAccent = '#62eeff';
  private phaseChangedAt = 0;

  private subscribed: Array<() => void> = [];

  // ---------------------------------------------------------------- lifecycle

  mount(container: HTMLElement): void {
    if (this.host) this.unmount();
    this.host = container;
    this.ctrl = new AbortController();
    this.reduced = prefersReducedMotion();
    this.injectStyles();
    container.innerHTML = this.markup();

    this.wrapEl = container.querySelector('[data-wrap]') as HTMLElement;
    this.stageEl = container.querySelector('[data-stage]') as HTMLElement;
    this.canvas = container.querySelector('[data-canvas]') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d');
    this.historyEl = container.querySelector('[data-history]') as HTMLElement;
    this.statusEl = container.querySelector('[data-status]') as HTMLElement;
    this.multEl = container.querySelector('[data-mult]') as HTMLElement;
    this.phaseEl = container.querySelector('[data-phase]') as HTMLElement;
    this.subEl = container.querySelector('[data-sub]') as HTMLElement;
    this.riggedEl = container.querySelector('[data-rigged]') as HTMLElement;
    this.armedEl = container.querySelector('[data-armed]') as HTMLElement;
    this.toastEl = container.querySelector('[data-toast]') as HTMLElement;
    this.liveEl = container.querySelector('[data-live]') as HTMLElement;
    this.botListEl = container.querySelector('[data-bots]') as HTMLElement;
    this.botSummaryEl = container.querySelector('[data-bot-summary]') as HTMLElement;
    this.chatEl = container.querySelector('[data-chat]') as HTMLElement;
    this.rainEl = container.querySelector('[data-rain]') as HTMLElement;
    this.rainCountEl = container.querySelector('[data-rain-count]') as HTMLElement;
    this.rainBtn = container.querySelector('[data-rain-claim]') as HTMLButtonElement;

    this.panels.A = this.cachePanel(container, 'A');
    this.panels.B = this.cachePanel(container, 'B');

    const now = performance.now();
    this.engine = new CrashEngine(now, {
      luck: () => wallet.getState().luckMode,
      history: historyCache,
      rng: crashRng
    });
    this.hudCache = '';
    this.panelCache = { A: '', B: '' };
    this.panelSyncAt = 0;
    this.botRenderedAt = 0;
    this.lastPhaseId = 'launchpad';
    this.prevAccent = '#62eeff';
    this.currentAccent = '#62eeff';
    this.phaseChangedAt = now;
    this.tierShown = { A: 'none', B: 'none' };

    this.bind(container, now);
    this.bots = createBotRound(botRng, botPool);
    this.renderBotList();
    this.renderHistory();
    this.syncArmed();
    this.syncRigged();
    this.seedChat(now);
    this.rain = { active: false, endsAt: 0, claimed: false, nextAt: now + nextRainDelayMs(chatRng) };

    this.ro = new ResizeObserver(() => this.resize());
    if (this.wrapEl) this.ro.observe(this.wrapEl);
    this.resize();

    void this.loadSprites();
    this.showStartupToast();
    this.raf = requestAnimationFrame(this.loop);
  }

  unmount(): void {
    this.settleOnUnmount();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ctrl?.abort();
    this.ctrl = null;
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers.clear();
    this.ro?.disconnect();
    this.ro = null;
    this.subscribed.forEach((off) => off());
    this.subscribed = [];
    sound.stop('crash-flight-riser');
    sound.stop('coin-fountain-loop');

    if (this.engine) historyCache = this.engine.history.slice(0, 25);
    this.engine = null;
    if (this.host) this.host.innerHTML = '';
    this.host = null;
    this.wrapEl = null;
    this.stageEl = null;
    this.canvas = null;
    this.ctx = null;
    this.staticCanvas = null;
    this.w = 0;
    this.h = 0;
    this.historyEl = null;
    this.statusEl = null;
    this.multEl = null;
    this.phaseEl = null;
    this.subEl = null;
    this.riggedEl = null;
    this.armedEl = null;
    this.toastEl = null;
    this.liveEl = null;
    this.botListEl = null;
    this.botSummaryEl = null;
    this.chatEl = null;
    this.rainEl = null;
    this.rainCountEl = null;
    this.rainBtn = null;
    this.panels = { A: null, B: null };
    this.bots = [];
    this.botRows = [];
    this.trail = [];
    this.explosion = null;
    this.chatQueue = [];
    this.lastAstro = null;
    const style = document.querySelector('style[data-crash-styles]');
    if (style) style.remove();
  }

  triggerGodMode(cmd: GodModeCommand): void {
    if (cmd !== 'crash_100x' || !this.engine) return;
    this.engine.forceHundred(performance.now());
    this.syncArmed();
    this.showToast('RIGGED: crash point forced to 100x territory.');
  }

  private later(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  // ---------------------------------------------------------------- styles

  private injectStyles(): void {
    document.querySelector('style[data-crash-styles]')?.remove();
    const style = document.createElement('style');
    style.setAttribute('data-crash-styles', '');
    style.textContent = CRASH_STYLES;
    document.head.appendChild(style);
  }

  // ---------------------------------------------------------------- markup

  private panelMarkup(id: PanelId): string {
    return `
      <article class="fc-crash__panel" data-panel="${id}" aria-labelledby="fc-crash-panel-${id}">
        <header class="fc-crash__panelHead">
          <h3 id="fc-crash-panel-${id}">BET ${id}</h3>
          <span class="fc-crash__panelState" data-panel-state>IDLE</span>
        </header>
        <label class="fc-crash__field">
          <span>BET AMOUNT (F$)</span>
          <input type="number" inputmode="decimal" min="${MIN_BET}" max="${MAX_BET}" step="1" value="10" data-bet-input />
        </label>
        <div class="fc-crash__chips" role="group" aria-label="Bet A ${id} quick amounts">
          <button type="button" data-chip="10">+10</button>
          <button type="button" data-chip="50">+50</button>
          <button type="button" data-chip="double">2X</button>
          <button type="button" data-chip="max">MAX</button>
        </div>
        <div class="fc-crash__autos">
          <label class="fc-crash__check">
            <input type="checkbox" data-auto-toggle />
            <span>AUTO CASHOUT</span>
            <input type="number" inputmode="decimal" min="1.01" max="10000" step="0.01" value="2.00" data-auto-input disabled />
            <span class="fc-crash__x">x</span>
          </label>
          <label class="fc-crash__check">
            <input type="checkbox" data-half-toggle />
            <span>50% AUTO CASHOUT</span>
            <input type="number" inputmode="decimal" min="1.01" max="10000" step="0.01" value="1.50" data-half-input disabled />
            <span class="fc-crash__x">x</span>
          </label>
          <p class="fc-crash__error" data-panel-error role="status"></p>
        </div>
        <label class="fc-crash__check fc-crash__check--wide">
          <input type="checkbox" data-autobet />
          <span>AUTO BET</span>
        </label>
        <div class="fc-crash__actions">
          <button type="button" class="fc-crash__primary" data-bet>BET F$10.00</button>
          <button type="button" class="fc-crash__cancel" data-cancel hidden>CANCEL BET</button>
          <button type="button" class="fc-crash__cashout" data-cashout hidden>CASHOUT</button>
          <button type="button" class="fc-crash__half" data-half hidden>CASHOUT 50%</button>
        </div>
        <p class="fc-crash__potential" data-potential>POTENTIAL F$0.00</p>
      </article>
    `;
  }

  private markup(): string {
    const historyPills = Array.from({ length: 25 }, () => '<span class="fc-crash__pill is-empty">--</span>').join('');
    return `
      <section class="fc-crash" aria-labelledby="fc-crash-title">
        <header class="fc-crash__head">
          <div class="fc-crash__heading">
            <h2 id="fc-crash-title">ASTROCRASH</h2>
            <p>SIMULATED SPACEMAN FLIGHT. PLAY MONEY ONLY.</p>
          </div>
          <div class="fc-crash__badges">
            <span class="fc-crash__chip">PLAY MONEY ONLY</span>
            <span class="fc-crash__chip fc-crash__chip--gold">HISTORY 25</span>
            <span class="fc-crash__chip fc-crash__chip--armed" data-armed hidden>ARMED</span>
            <span class="fc-crash__chip fc-crash__chip--rigged" data-rigged hidden>RIGGED</span>
          </div>
        </header>

        <div class="fc-crash__ribbon" data-history aria-label="Last 25 simulated crash multipliers, newest first">
          ${historyPills}
        </div>

        <div class="fc-crash__tabs" role="group" aria-label="Simulated feeds">
          <button type="button" data-feed="players" aria-pressed="false">SIMULATED PLAYERS</button>
          <button type="button" data-feed="chat" aria-pressed="false">SIMULATED CHAT</button>
        </div>

        <div class="fc-crash__grid">
          <aside class="fc-crash__rail fc-crash__rail--players" data-rail="players" aria-label="Simulated players">
            <header class="fc-crash__railHead">
              <div>
                <span class="fc-crash__railKicker">SIMULATED PLAYERS 40</span>
                <span class="fc-crash__railMeta" data-bot-summary>POOL F$0.00 / PAID F$0.00</span>
              </div>
              <button type="button" class="fc-crash__railClose" data-close-rail aria-label="Close simulated players">CLOSE</button>
            </header>
            <div class="fc-crash__bots" data-bots></div>
          </aside>

          <div class="fc-crash__stage" data-stage>
            <div class="fc-crash__wrap" data-wrap>
              <canvas data-canvas aria-hidden="true"></canvas>
              <div class="fc-crash__hud">
                <span class="fc-crash__status" data-status>WAITING</span>
                <div class="fc-crash__mult hud-number gold-number" data-mult><span>1.00x</span></div>
                <span class="fc-crash__phase" data-phase>LAUNCHPAD</span>
                <span class="fc-crash__sub" data-sub>BETS OPEN</span>
              </div>
              <div class="fc-crash__toast" data-toast role="status"></div>
              <span class="fc-crash__sr" data-live aria-live="polite"></span>
            </div>

            <div class="fc-crash__consoles">
              ${this.panelMarkup('A')}
              ${this.panelMarkup('B')}
            </div>
          </div>

          <aside class="fc-crash__rail fc-crash__rail--chat" data-rail="chat" aria-label="Simulated chat">
            <header class="fc-crash__railHead">
              <div>
                <span class="fc-crash__railKicker">SIMULATED CHAT</span>
                <span class="fc-crash__railMeta">LOCAL FICTION</span>
              </div>
              <button type="button" class="fc-crash__railClose" data-close-rail aria-label="Close simulated chat">CLOSE</button>
            </header>
            <div class="fc-crash__rain" data-rain hidden>
              <div class="fc-crash__rainTop">
                <b>FAKE RAIN</b>
                <span data-rain-count>12s</span>
              </div>
              <button type="button" class="fc-crash__rainBtn" data-rain-claim>CLAIM F$500</button>
            </div>
            <div class="fc-crash__chat" data-chat></div>
          </aside>
        </div>
      </section>
    `;
  }

  private cachePanel(container: HTMLElement, id: PanelId): PanelRefs {
    const root = container.querySelector(`[data-panel="${id}"]`) as HTMLElement;
    return {
      root,
      state: root.querySelector('[data-panel-state]') as HTMLElement,
      betInput: root.querySelector('[data-bet-input]') as HTMLInputElement,
      chips: Array.from(root.querySelectorAll<HTMLButtonElement>('[data-chip]')),
      autoToggle: root.querySelector('[data-auto-toggle]') as HTMLInputElement,
      autoInput: root.querySelector('[data-auto-input]') as HTMLInputElement,
      halfToggle: root.querySelector('[data-half-toggle]') as HTMLInputElement,
      halfInput: root.querySelector('[data-half-input]') as HTMLInputElement,
      autoBet: root.querySelector('[data-autobet]') as HTMLInputElement,
      error: root.querySelector('[data-panel-error]') as HTMLElement,
      primary: root.querySelector('[data-bet]') as HTMLButtonElement,
      cancel: root.querySelector('[data-cancel]') as HTMLButtonElement,
      cashout: root.querySelector('[data-cashout]') as HTMLButtonElement,
      halfCashout: root.querySelector('[data-half]') as HTMLButtonElement,
      potential: root.querySelector('[data-potential]') as HTMLElement
    };
  }

  private bind(container: HTMLElement, now: number): void {
    const { signal } = this.ctrl as AbortController;

    for (const id of ['A', 'B'] as const) {
      const refs = this.panels[id];
      if (!refs) continue;

      refs.primary.addEventListener('click', () => this.placeBet(id), { signal });
      refs.cancel.addEventListener('click', () => this.cancelBet(id), { signal });
      refs.cashout.addEventListener('click', () => this.cashOut(id), { signal });
      refs.halfCashout.addEventListener('click', () => this.halfOut(id), { signal });

      refs.betInput.addEventListener(
        'change',
        () => {
          refs.betInput.value = clampAmount(Number(refs.betInput.value)).toFixed(2);
        },
        { signal }
      );

      for (const chip of refs.chips) {
        chip.addEventListener(
          'click',
          () => {
            sound.unlock();
            const kind = chip.getAttribute('data-chip');
            const current = clampAmount(Number(refs.betInput.value));
            let next = current;
            if (kind === '10') next = current + 10;
            else if (kind === '50') next = current + 50;
            else if (kind === 'double') next = current * 2;
            else if (kind === 'max') next = Math.min(MAX_BET, Math.floor(wallet.getState().balance));
            refs.betInput.value = clampAmount(next).toFixed(2);
          },
          { signal }
        );
      }

      refs.autoToggle.addEventListener('change', () => this.applyTargets(id), { signal });
      refs.halfToggle.addEventListener('change', () => this.applyTargets(id), { signal });
      refs.autoInput.addEventListener('change', () => this.applyTargets(id), { signal });
      refs.halfInput.addEventListener('change', () => this.applyTargets(id), { signal });

      refs.autoBet.addEventListener(
        'change',
        () => {
          if (!this.engine) return;
          this.engine.setAutoBet(id, refs.autoBet.checked);
          if (refs.autoBet.checked && this.engine.canQueue(id)) this.placeBet(id);
        },
        { signal }
      );
    }

    this.rainBtn?.addEventListener('click', () => this.claimRain(), { signal });

    container.querySelectorAll<HTMLButtonElement>('[data-feed]').forEach((btn) => {
      btn.addEventListener(
        'click',
        () => {
          const feed = btn.getAttribute('data-feed');
          if (!feed) return;
          const rail = container.querySelector(`[data-rail="${feed}"]`) as HTMLElement | null;
          if (!rail) return;
          const open = rail.classList.contains('is-open');
          container.querySelectorAll<HTMLElement>('[data-rail]').forEach((el) => el.classList.remove('is-open'));
          container.querySelectorAll<HTMLButtonElement>('[data-feed]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
          if (!open) {
            rail.classList.add('is-open');
            btn.setAttribute('aria-pressed', 'true');
          }
        },
        { signal }
      );
    });

    container.querySelectorAll<HTMLButtonElement>('[data-close-rail]').forEach((btn) => {
      btn.addEventListener(
        'click',
        () => {
          container.querySelectorAll<HTMLElement>('[data-rail]').forEach((el) => el.classList.remove('is-open'));
          container.querySelectorAll<HTMLButtonElement>('[data-feed]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
        },
        { signal }
      );
    });

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return;
        container.querySelectorAll<HTMLElement>('[data-rail]').forEach((el) => el.classList.remove('is-open'));
        container.querySelectorAll<HTMLButtonElement>('[data-feed]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
      },
      { signal }
    );

    this.subscribed.push(
      wallet.subscribe(() => this.syncRigged()),
      godMode.subscribe(() => {
        this.syncArmed();
        this.syncRigged();
      })
    );

    this.rain.nextAt = now + nextRainDelayMs(chatRng);
  }

  // ---------------------------------------------------------------- commands

  private placeBet(id: PanelId): void {
    const engine = this.engine;
    const refs = this.panels[id];
    if (!engine || !refs) return;
    const panel = engine.panels[id];
    if (panel.state !== 'idle') return;
    const amount = clampAmount(Number(refs.betInput.value));
    refs.betInput.value = amount.toFixed(2);
    if (amount < MIN_BET || amount > MAX_BET) {
      this.showToast(`BET must be ${money(MIN_BET)} to ${money(MAX_BET)}.`);
      return;
    }
    sound.unlock();
    if (!wallet.placeBet(amount, 'crash')) {
      this.showToast('Not enough fake balance for that bet.');
      return;
    }
    if (!engine.queueBet(id, amount)) {
      wallet.refundBet(amount, 'crash');
      this.showToast('That bet could not be queued.');
      return;
    }
    this.showToast(`BET ${id} queued for ${engine.phase === 'betting' ? 'this' : 'the next'} round.`, 2200);
  }

  private cancelBet(id: PanelId): void {
    if (!this.engine) return;
    const refund = this.engine.cancelQueued(id);
    if (refund === null) return;
    wallet.refundBet(refund, 'crash');
    this.showToast(`BET ${id} cancelled. ${money(refund)} refunded.`, 2600);
  }

  private cashOut(id: PanelId): void {
    if (!this.engine) return;
    const payout = this.engine.manualCashout(id, performance.now());
    if (!payout) {
      this.showToast('Too late. The rocket already crashed.');
      return;
    }
    this.handlePayout(payout);
  }

  private halfOut(id: PanelId): void {
    if (!this.engine) return;
    const payout = this.engine.manualHalfCashout(id, performance.now());
    if (!payout) {
      this.showToast('50% cashout is not available right now.');
      return;
    }
    this.handlePayout(payout);
  }

  private applyTargets(id: PanelId): void {
    const engine = this.engine;
    const refs = this.panels[id];
    if (!engine || !refs) return;
    const autoOn = refs.autoToggle.checked;
    const halfOn = refs.halfToggle.checked;
    const auto = autoOn ? Number(refs.autoInput.value) : null;
    const half = halfOn ? Number(refs.halfInput.value) : null;
    const error = engine.setAutoTargets(id, auto, half);
    if (!error) {
      refs.error.textContent = '';
    } else {
      // Drop the 50% target first; keep a valid full target if there is one.
      if (halfOn) refs.halfToggle.checked = false;
      const retry = engine.setAutoTargets(id, autoOn ? auto : null, null);
      if (retry) {
        refs.autoToggle.checked = false;
        engine.setAutoTargets(id, null, null);
      }
      refs.error.textContent = error;
    }
    refs.autoInput.disabled = !refs.autoToggle.checked;
    refs.halfInput.disabled = !refs.halfToggle.checked;
  }

  // ---------------------------------------------------------------- events

  private handleTick(now: number): void {
    const engine = this.engine;
    if (!engine) return;
    const result = engine.tick(now);

    if (result.launched) this.onLaunch(now);
    for (const payout of result.payouts) this.handlePayout(payout);
    if (result.crashed) this.onCrash(now, result.crashedAt ?? engine.crashPoint);
    for (const queued of result.autoQueued) this.handleAutoQueue(queued);
    if (result.roundEnded) this.onRoundEnd(now);
  }

  private onLaunch(now: number): void {
    sound.play('rocket-launch', { volume: 0.8 });
    sound.play('crash-flight-riser', { loop: true, volume: 0.32 });
    this.trail = [];
    this.lastAstro = null;
    this.explosion = null;
    this.scheduleChat(now, 2, ['launch', 'hype'], 1400);
    this.announce('Flight started.');
  }

  private onCrash(now: number, crashPoint: number): void {
    sound.stop('crash-flight-riser');
    sound.play('crash-explosion-boom', { volume: 0.85 });
    if (this.lastAstro && !this.reduced) {
      const sparks: Explosion['sparks'] = [];
      for (let i = 0; i < 18; i += 1) {
        sparks.push({
          angle: chatRng.range(0, Math.PI * 2),
          speed: chatRng.range(60, 220),
          size: chatRng.range(1.5, 4)
        });
      }
      this.explosion = { x: this.lastAstro.x, y: this.lastAstro.y, at: now, sparks };
    }
    if (!this.reduced && this.stageEl) vfx.shake(this.stageEl, 'light');
    this.renderHistory();
    const kind: ChatKind = crashPoint >= 10 ? 'hype' : crashPoint < 1.2 ? 'salt' : 'idle';
    this.scheduleChat(now, crashChatCount(chatRng, crashPoint), [kind, kind, 'salt'], 2000);
    if (crashPoint >= 50) this.rain.nextAt = Math.min(this.rain.nextAt, now + 5000);
    this.announce(`Crashed at ${formatMultiplier(crashPoint)}.`);
    this.syncRigged();
  }

  private handlePayout(payout: PanelPayout): void {
    wallet.addWin(payout.amount, payout.multiplier, 'crash');
    sound.play('cashout-cha-ching', { volume: 0.75 });
    this.flashCashout();
    const label = payout.kind === 'half' || payout.kind === 'auto-half' ? 'HALF' : 'CASHED';
    vfx.floatingText(this.wrapEl ?? (this.host as HTMLElement), `${label} ${formatMultiplier(payout.multiplier)}  +${money(payout.amount)}`, {
      color: '#8dffb2',
      size: 25,
      y: (this.wrapEl?.clientHeight ?? 240) * 0.24
    });
    this.announce(`BET ${payout.panel} ${label.toLowerCase()} at ${formatMultiplier(payout.multiplier)} for ${money(payout.amount)}.`);
    this.maybeTakeover(payout);
  }

  private flashCashout(): void {
    const wrap = this.wrapEl;
    if (!wrap) return;
    wrap.classList.add('is-cashed');
    this.later(() => wrap.classList.remove('is-cashed'), 620);
  }

  private maybeTakeover(payout: PanelPayout): void {
    if (payout.stake <= 0) return;
    const ratio = payout.total / payout.stake;
    const tier = getWinTier(ratio);
    if (tier === 'none') return;
    if (TIER_RANK[tier] <= TIER_RANK[this.tierShown[payout.panel]]) return;
    this.tierShown[payout.panel] = tier;
    vfx.showWinTakeover(tier, payout.total, ratio);
  }

  private handleAutoQueue(queued: AutoQueue): void {
    if (!this.engine) return;
    if (!wallet.placeBet(queued.amount, 'crash')) {
      this.engine.cancelQueued(queued.panel);
      this.engine.setAutoBet(queued.panel, false);
      const refs = this.panels[queued.panel];
      if (refs) refs.autoBet.checked = false;
      this.showToast(`AUTO BET ${queued.panel} paused: fake balance too low.`, 3600);
    }
  }

  private onRoundEnd(now: number): void {
    this.tierShown = { A: 'none', B: 'none' };
    this.bots = createBotRound(botRng, botPool);
    this.renderBotList();
    this.chatQueue = [];
    this.nextChatAt = now + nextChatDelayMs(chatRng, 0.6);
    this.renderHistory();
  }

  // ---------------------------------------------------------------- feeds

  private seedChat(now: number): void {
    for (let i = 0; i < 4; i += 1) this.pushChat('idle', now);
    this.nextChatAt = now + nextChatDelayMs(chatRng, 0.6);
  }

  private scheduleChat(now: number, count: number, kinds: ChatKind[], spreadMs: number): void {
    for (let i = 0; i < count; i += 1) {
      this.chatQueue.push({
        kind: kinds[chatRng.int(kinds.length)],
        at: now + chatRng.range(0, spreadMs)
      });
    }
    this.chatQueue.sort((a, b) => a.at - b.at);
  }

  private pushChat(kind: ChatKind, now: number): void {
    const el = this.chatEl;
    if (!el) return;
    const engine = this.engine;
    const multiplier = engine ? displayMultiplier(engine.currentMultiplier(now)) : 1;
    const name = botPool.names[chatRng.int(botPool.names.length)];
    let message = makeChatMessage(chatRng, kind, {
      name,
      m: formatMultiplier(multiplier),
      amt: money(RAIN_AMOUNT)
    });
    let tries = 0;
    while (message.text === this.lastChatText && tries < 4) {
      tries += 1;
      message = makeChatMessage(chatRng, kind, {
        name,
        m: formatMultiplier(multiplier),
        amt: money(RAIN_AMOUNT)
      });
    }
    this.lastChatText = message.text;
    const row = document.createElement('div');
    row.className = `fc-crash__msg is-${kind}`;
    const sticker = message.sticker
      ? `<img class="fc-crash__sticker" src="${assets.getUrl(message.sticker)}" alt="" aria-hidden="true" data-fallback="${message.sticker}" />`
      : '';
    row.innerHTML = `${sticker}<div><span class="fc-crash__msgName">${esc(name)}</span><span class="fc-crash__msgText">${esc(message.text)}</span></div>`;
    const stickerImg = row.querySelector('img[data-fallback]') as HTMLImageElement | null;
    if (stickerImg) {
      stickerImg.addEventListener(
        'error',
        () => {
          const id = stickerImg.getAttribute('data-fallback');
          if (id) stickerImg.src = assets.getFallbackUrl(id);
        },
        { once: true }
      );
    }
    el.appendChild(row);
    while (el.childElementCount > CHAT_LIMIT) {
      el.firstElementChild?.remove();
    }
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distance < 80) el.scrollTop = el.scrollHeight;
  }

  private updateChat(now: number): void {
    const engine = this.engine;
    if (!engine || !this.chatEl) return;

    while (this.chatQueue.length > 0 && this.chatQueue[0].at <= now) {
      const entry = this.chatQueue.shift();
      if (entry) this.pushChat(entry.kind, now);
    }

    if (now >= this.nextChatAt) {
      const multiplier = displayMultiplier(engine.currentMultiplier(now));
      let kind: ChatKind = 'idle';
      if (engine.phase === 'in-flight') kind = multiplier >= 10 ? 'hype' : 'climbing';
      else if (engine.phase === 'betting') kind = chatRng.next() < 0.2 ? 'launch' : 'idle';
      this.pushChat(kind, now);
      this.nextChatAt = now + nextChatDelayMs(chatRng, chatLambda(engine.phase, multiplier));
    }
  }

  private updateBots(now: number): void {
    const engine = this.engine;
    if (!engine || now - this.botRenderedAt < 100) return;
    this.botRenderedAt = now;
    const multiplier = displayMultiplier(engine.currentMultiplier(now));
    const crashed = engine.phase === 'crashed';
    let pool = 0;
    let paid = 0;
    let joinedCount = 0;

    for (let i = 0; i < this.bots.length; i += 1) {
      const bot = this.bots[i];
      const row = this.botRows[i];
      if (!row) continue;
      const joined = engine.phase !== 'betting' || now >= engine.roundStartedAt + bot.joinAt;
      if (joined) {
        joinedCount += 1;
        pool += bot.bet;
      }
      const view = botOutcome(bot, joined, multiplier, crashed);
      paid += view.paid;
      row.state.textContent = view.label;
      row.state.className = `fc-crash__botState is-${view.status}`;
    }

    if (this.botSummaryEl) {
      this.botSummaryEl.textContent = `POOL ${money(pool)} / PAID ${money(paid)} / ${joinedCount} JOINED`;
    }
  }

  private updateRain(now: number): void {
    if (!this.rainEl || !this.rainBtn) return;
    if (this.rain.active) {
      const remaining = this.rain.endsAt - now;
      if (remaining <= 0) {
        this.rain.active = false;
        this.rainEl.hidden = true;
        this.rain.nextAt = now + nextRainDelayMs(chatRng);
        return;
      }
      if (now - this.rainTickAt >= 200 && this.rainCountEl) {
        this.rainTickAt = now;
        this.rainCountEl.textContent = `${Math.max(0, Math.ceil(remaining / 1000))}s`;
      }
      return;
    }
    if (now >= this.rain.nextAt) this.startRain(now);
  }

  private startRain(now: number): void {
    this.rain = { active: true, endsAt: now + RAIN_MS, claimed: false, nextAt: now + RAIN_MS };
    if (this.rainEl) this.rainEl.hidden = false;
    if (this.rainBtn) {
      this.rainBtn.disabled = false;
      this.rainBtn.textContent = `CLAIM ${money(RAIN_AMOUNT)}`;
    }
    if (this.rainCountEl) this.rainCountEl.textContent = `${Math.round(RAIN_MS / 1000)}s`;
    this.scheduleChat(now, 1 + chatRng.int(2), ['rain'], 5000);
    this.announce('Fake rain is open. Claim play money now.');
  }

  private claimRain(): void {
    if (!this.rain.active || this.rain.claimed) return;
    this.rain.claimed = true;
    wallet.addWin(RAIN_AMOUNT, 0, 'crash');
    sound.play('fake-rain-chime', { volume: 0.8 });
    vfx.floatingText(this.wrapEl ?? (this.host as HTMLElement), `FAKE RAIN +${money(RAIN_AMOUNT)}`, {
      color: '#ff38b8',
      size: 26
    });
    if (this.rainBtn) {
      this.rainBtn.disabled = true;
      this.rainBtn.textContent = 'CLAIMED';
    }
    this.announce(`Fake rain claimed. ${money(RAIN_AMOUNT)} added.`);
  }

  // ---------------------------------------------------------------- sync ui

  private syncRigged(): void {
    if (!this.riggedEl) return;
    const state = wallet.getState();
    this.riggedEl.hidden = state.luckMode === 'normal' && !godMode.anyArmed();
  }

  private syncArmed(): void {
    if (!this.armedEl) return;
    this.armedEl.hidden = !godMode.anyArmed();
  }

  private statusLabel(state: string): string {
    switch (state) {
      case 'queued':
        return 'QUEUED';
      case 'active':
        return 'IN FLIGHT';
      case 'half-cashed':
        return 'HALF CASHED';
      case 'cashed-out':
        return 'CASHED OUT';
      case 'crashed':
        return 'CRASHED';
      default:
        return 'IDLE';
    }
  }

  private syncPanels(now: number): void {
    const engine = this.engine;
    if (!engine) return;
    if (now - this.panelSyncAt < 100) return;
    this.panelSyncAt = now;
    const multiplier = displayMultiplier(engine.currentMultiplier(now));
    const balance = wallet.getState().balance;

    for (const id of ['A', 'B'] as const) {
      const refs = this.panels[id];
      if (!refs) continue;
      const panel = engine.panels[id];
      const locked = panel.state !== 'idle';
      const potential =
        panel.state === 'active'
          ? panel.bet * multiplier
          : panel.state === 'half-cashed'
            ? panel.banked + panel.riding * multiplier
            : 0;

      const signature = [
        panel.state,
        panel.bet,
        multiplier,
        balance,
        potential,
        panel.autoTarget,
        panel.halfTarget,
        panel.autoBet,
        refs.betInput.value
      ].join('|');
      if (this.panelCache[id] === signature) continue;
      this.panelCache[id] = signature;

      refs.state.textContent = this.statusLabel(panel.state);
      refs.state.className = `fc-crash__panelState is-${panel.state}`;
      refs.betInput.disabled = locked;
      refs.chips.forEach((chip) => {
        chip.disabled = locked;
      });
      refs.autoToggle.disabled = panel.state === 'active' || panel.state === 'half-cashed';
      refs.halfToggle.disabled = panel.state === 'active' || panel.state === 'half-cashed';
      refs.autoInput.disabled = !refs.autoToggle.checked || refs.autoToggle.disabled;
      refs.halfInput.disabled = !refs.halfToggle.checked || refs.halfToggle.disabled;
      refs.autoBet.checked = panel.autoBet;

      refs.primary.hidden = panel.state !== 'idle';
      refs.cancel.hidden = panel.state !== 'queued';
      refs.cashout.hidden = panel.state !== 'active' && panel.state !== 'half-cashed';
      refs.halfCashout.hidden = panel.state !== 'active';

      refs.primary.textContent = `BET ${money(clampAmount(Number(refs.betInput.value)))}`;
      refs.primary.disabled = panel.state === 'idle' && clampAmount(Number(refs.betInput.value)) > balance;
      refs.cashout.textContent = `CASHOUT ${money(panel.riding * multiplier)}`;
      refs.halfCashout.textContent = `CASHOUT 50% ${money(panel.bet * 0.5 * multiplier)}`;

      if (panel.state === 'active') {
        refs.potential.textContent = `POTENTIAL ${money(potential)}`;
      } else if (panel.state === 'half-cashed') {
        refs.potential.textContent = `BANKED ${money(panel.banked)} + RIDING ${money(potential - panel.banked)}`;
      } else if (panel.state === 'cashed-out') {
        refs.potential.textContent = `PAID ${money(panel.banked)}`;
      } else if (panel.state === 'crashed' && panel.banked > 0) {
        refs.potential.textContent = `PAID ${money(panel.banked)} / REMAINDER LOST`;
      } else if (panel.state === 'crashed') {
        refs.potential.textContent = `LOST ${money(panel.bet)}`;
      } else if (panel.state === 'queued') {
        refs.potential.textContent = `QUEUED ${money(panel.bet)}`;
      } else {
        refs.potential.textContent = 'POTENTIAL F$0.00';
      }
    }
  }

  private syncHud(now: number): void {
    const engine = this.engine;
    if (!engine || !this.statusEl || !this.multEl || !this.phaseEl || !this.subEl) return;

    let status = 'WAITING';
    let multiplier = 1;
    let sub = 'BETS OPEN';
    if (engine.phase === 'betting') {
      multiplier = 1;
      sub = `BETS CLOSE IN ${(Math.max(0, engine.bettingEndsAt - now) / 1000).toFixed(1)}s`;
    } else if (engine.phase === 'in-flight') {
      status = 'IN FLIGHT';
      multiplier = displayMultiplier(engine.currentMultiplier(now));
      sub = 'CASH OUT BEFORE THE CURVE ENDS';
    } else {
      status = 'CRASHED AT';
      multiplier = engine.crashPoint;
      sub = `NEXT ROUND IN ${(Math.max(0, engine.nextRoundAt - now) / 1000).toFixed(1)}s`;
    }

    const phase = phaseForMultiplier(multiplier);
    const signature = `${status}|${multiplier.toFixed(2)}|${phase.id}|${sub}`;
    if (signature !== this.hudCache) {
      this.hudCache = signature;
      this.statusEl.textContent = status;
      const span = this.multEl.querySelector('span');
      if (span) span.textContent = formatMultiplier(multiplier);
      const textLength = formatMultiplier(multiplier).length;
      this.multEl.classList.toggle('is-long', textLength > 9);
      this.multEl.classList.toggle('is-huge', textLength > 12);
      this.phaseEl.textContent = phase.label;
      this.phaseEl.style.setProperty('--crash-accent', phase.accent);
      this.subEl.textContent = sub;
    }

    if (phase.id !== this.lastPhaseId) {
      this.prevAccent = this.currentAccent;
      this.currentAccent = phase.accent;
      this.lastPhaseId = phase.id;
      this.phaseChangedAt = now;
    }
  }

  private renderHistory(): void {
    const engine = this.engine;
    const el = this.historyEl;
    if (!engine || !el) return;
    const items = engine.history.slice(0, 25);
    const pills: string[] = [];
    for (let i = 0; i < 25; i += 1) {
      const value = items[i];
      if (value === undefined) {
        pills.push('<span class="fc-crash__pill is-empty">--</span>');
        continue;
      }
      const tone = value < 2 ? 'is-low' : value < 10 ? 'is-mid' : 'is-high';
      pills.push(`<span class="fc-crash__pill ${tone}">${formatMultiplier(value)}</span>`);
    }
    el.innerHTML = pills.join('');
  }

  private renderBotList(): void {
    const el = this.botListEl;
    if (!el) return;
    el.innerHTML = '';
    this.botRows = [];
    const frag = document.createDocumentFragment();
    for (const bot of this.bots) {
      const row = document.createElement('div');
      row.className = 'fc-crash__bot';
      row.innerHTML = `
        <span class="fc-crash__botName">${esc(bot.name)}</span>
        <span class="fc-crash__botBet">${money(bot.bet)}</span>
        <span class="fc-crash__botTarget">${formatMultiplier(bot.target)}</span>
        <span class="fc-crash__botState is-waiting">JOINING</span>
      `;
      frag.appendChild(row);
      this.botRows.push({ state: row.lastElementChild as HTMLElement });
    }
    el.appendChild(frag);
    this.botRenderedAt = 0;
    this.updateBots(performance.now());
  }

  // ---------------------------------------------------------------- toast

  private showToast(text: string, ms = 3200): void {
    const el = this.toastEl;
    if (!el) return;
    el.textContent = text;
    el.classList.add('is-visible');
    this.later(() => {
      if (el.textContent === text) el.classList.remove('is-visible');
    }, ms);
  }

  private showStartupToast(): void {
    if (pendingSummary) {
      const text = pendingSummary;
      pendingSummary = null;
      this.showToast(text, 5200);
    }
  }

  private announce(text: string): void {
    if (this.liveEl) this.liveEl.textContent = text;
  }

  // ---------------------------------------------------------------- settle

  private settleOnUnmount(): void {
    const engine = this.engine;
    if (!engine) return;
    const summary = engine.settleOnUnmount();
    for (const payout of summary.payouts) {
      wallet.addWin(payout.amount, payout.multiplier, 'crash');
      this.announce(`Settled BET ${payout.panel} at ${formatMultiplier(payout.multiplier)} for ${money(payout.amount)}.`);
    }
    for (const refund of summary.refunds) {
      wallet.refundBet(refund.amount, 'crash');
    }
    if (summary.paid > 0 || summary.refunded > 0) {
      pendingSummary = `Last flight settled: ${money(summary.paid)} paid, ${money(summary.refunded)} refunded.`;
    }
    sound.stop('crash-flight-riser');
  }

  // ---------------------------------------------------------------- sprites

  private async loadSprites(): Promise<void> {
    const [spaceman, planet, explosion] = await Promise.all([
      assets.getImage('mascot-spaceman'),
      assets.getImage('prop-planet'),
      assets.getImage('prop-explosion')
    ]);
    if (!this.host) return;
    this.sprites = { spaceman, planet, explosion };
  }

  // ---------------------------------------------------------------- loop

  private loop = (now: number): void => {
    if (!this.engine || !this.host) return;
    this.raf = requestAnimationFrame(this.loop);
    this.reduced = prefersReducedMotion();
    this.handleTick(now);
    this.updateChat(now);
    this.updateBots(now);
    this.updateRain(now);
    this.syncHud(now);
    this.syncPanels(now);
    this.render(now);
  };

  // ---------------------------------------------------------------- canvas

  private resize(): void {
    if (!this.wrapEl || !this.canvas) return;
    const rect = this.wrapEl.getBoundingClientRect();
    const width = Math.max(280, Math.floor(rect.width));
    const height = Math.max(260, Math.floor(rect.height));
    if (width === this.w && height === this.h) return;
    this.w = width;
    this.h = height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.buildStatic(dpr);
  }

  private buildStatic(dpr: number): void {
    const w = this.w;
    const h = this.h;
    const layer = document.createElement('canvas');
    layer.width = Math.floor(w * dpr);
    layer.height = Math.floor(h * dpr);
    const ctx = layer.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#08060f');
    base.addColorStop(0.55, '#150a2b');
    base.addColorStop(1, '#090512');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.76, h * 0.32, 4, w * 0.76, h * 0.32, Math.max(w, h) * 0.55);
    glow.addColorStop(0, 'rgba(156, 88, 255, 0.24)');
    glow.addColorStop(0.45, 'rgba(120, 50, 180, 0.09)');
    glow.addColorStop(1, 'rgba(8, 6, 15, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const starRng = createRng('crash-stars');
    for (let i = 0; i < 180; i += 1) {
      const x = starRng.next() * w;
      const y = starRng.next() * h;
      const r = starRng.range(0.4, 1.7);
      const a = starRng.range(0.18, 0.85);
      ctx.fillStyle = `rgba(255, 249, 238, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const vignette = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    this.staticCanvas = layer;
  }

  private render(now: number): void {
    const ctx = this.ctx;
    const engine = this.engine;
    if (!ctx || !engine || this.w === 0) return;
    const w = this.w;
    const h = this.h;

    ctx.clearRect(0, 0, w, h);
    if (this.staticCanvas) ctx.drawImage(this.staticCanvas, 0, 0, w, h);

    this.drawRays(ctx, now);
    this.drawTint(ctx, now);
    this.drawPlanet(ctx);

    const padL = 44;
    const padR = 20;
    const padT = 26;
    const padB = 30;
    const plotW = Math.max(40, w - padL - padR);
    const plotH = Math.max(40, h - padT - padB);

    let tNow = 0;
    let mNow = 1;
    if (engine.phase === 'in-flight') {
      tNow = Math.max(0, (Math.min(now, engine.crashAt) - engine.launchedAt) / 1000);
      mNow = Math.min(Math.exp(0.065 * tNow), engine.crashPoint);
    } else if (engine.phase === 'crashed') {
      tNow = engine.crashPoint <= 1 ? 0 : Math.log(engine.crashPoint) / 0.065;
      mNow = engine.crashPoint;
    }
    const tMax = Math.max(10, tNow * 1.15);
    const mMax = Math.max(2, mNow * 1.3);
    const yMaxLog = Math.log10(mMax);
    const xOf = (t: number): number => padL + (t / tMax) * plotW;
    const yOf = (m: number): number => padT + (1 - Math.log10(Math.max(1, m)) / yMaxLog) * plotH;

    ctx.font = '600 10px Inter, ui-sans-serif, system-ui, sans-serif';
    ctx.lineWidth = 1;

    for (const m of MATH_LINES) {
      if (m > mMax * 1.02 || m < 1) continue;
      const y = yOf(m);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(211, 203, 219, 0.55)';
      ctx.fillText(formatMultiplier(m), 6, y + 3);
    }

    const xStep = tMax > 60 ? 20 : 10;
    for (let t = 0; t <= tMax; t += xStep) {
      const x = xOf(t);
      if (x > w - padR + 1) break;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, h - padB);
      ctx.stroke();
      ctx.fillStyle = 'rgba(211, 203, 219, 0.45)';
      ctx.fillText(`${t}s`, x + 3, h - 10);
    }

    if (engine.phase === 'betting') {
      const y = yOf(1);
      ctx.strokeStyle = 'rgba(98, 238, 255, 0.4)';
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.setLineDash([]);
      const pulse = this.reduced ? 0.5 : 0.35 + 0.2 * Math.sin(now / 320);
      ctx.fillStyle = `rgba(98, 238, 255, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(xOf(0.6), y, 5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Flight curve: one downsampled path, filled gradient below.
    const step = Math.max(0.035, (tMax / plotW) * 4);
    const points: Array<{ x: number; y: number }> = [];
    for (let t = 0; t <= tNow + 0.001; t += step) {
      points.push({ x: xOf(t), y: yOf(Math.exp(0.065 * t)) });
    }
    const endX = xOf(tNow);
    const endY = yOf(mNow);
    if (points.length === 0 || points[points.length - 1].x < endX) points.push({ x: endX, y: endY });

    const baseY = h - padB;
    const fill = ctx.createLinearGradient(0, padT, 0, baseY);
    fill.addColorStop(0, 'rgba(255, 73, 59, 0.34)');
    fill.addColorStop(1, 'rgba(255, 73, 59, 0.015)');
    ctx.beginPath();
    ctx.moveTo(points[0].x, baseY);
    for (const point of points) ctx.lineTo(point.x, point.y);
    ctx.lineTo(points[points.length - 1].x, baseY);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 73, 59, 0.24)';
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = '#ff493b';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 226, 160, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const astroX = endX;
    const astroY = endY;
    if (engine.phase === 'in-flight') {
      this.lastAstro = { x: astroX, y: astroY };
      this.pushTrail(now, astroX, astroY);
    }

    if (!this.reduced) this.drawTrail(ctx);
    this.drawAstronaut(ctx, now, astroX, astroY, engine.phase === 'crashed');
    if (this.explosion) this.drawExplosion(ctx, now);
  }

  private drawRays(ctx: CanvasRenderingContext2D, now: number): void {
    const w = this.w;
    const h = this.h;
    const cx = w * 0.5;
    const cy = h * 0.72;
    const radius = Math.max(w, h) * 1.1;
    const rotation = this.reduced ? 0 : (now / 1000) * 0.02;
    const phase = phaseForMultiplier(this.engine ? this.engine.currentMultiplier(now) : 1);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    for (let i = 0; i < 18; i += 1) {
      if (i % 2 === 1) continue;
      const a0 = (i / 18) * Math.PI * 2;
      const a1 = ((i + 1) / 18) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, a0, a1);
      ctx.closePath();
      ctx.fillStyle = `${phase.accent}0d`;
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTint(ctx: CanvasRenderingContext2D, now: number): void {
    const engine = this.engine;
    if (!engine) return;
    const phase = phaseForMultiplier(engine.currentMultiplier(now));
    if (phase.id !== this.lastPhaseId) {
      this.prevAccent = this.currentAccent;
      this.currentAccent = phase.accent;
      this.lastPhaseId = phase.id;
      this.phaseChangedAt = now;
    }
    const p = Math.min(1, Math.max(0, (now - this.phaseChangedAt) / 600));
    this.paintTint(ctx, this.prevAccent, 0.16 * (1 - p));
    this.paintTint(ctx, this.currentAccent, 0.16 * p);
  }

  private paintTint(ctx: CanvasRenderingContext2D, accent: string, alpha: number): void {
    if (alpha <= 0.002) return;
    const radius = Math.max(this.w, this.h) * 0.7;
    const grad = ctx.createRadialGradient(this.w * 0.5, this.h * 0.35, 0, this.w * 0.5, this.h * 0.35, radius);
    const hex = Math.round(alpha * 255)
      .toString(16)
      .padStart(2, '0');
    grad.addColorStop(0, `${accent}${hex}`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  private drawPlanet(ctx: CanvasRenderingContext2D): void {
    const w = this.w;
    const h = this.h;
    const px = w * 0.78;
    const py = h * 0.33;
    const pr = Math.min(w, h) * 0.14;

    const disc = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.4, pr * 0.15, px, py, pr);
    disc.addColorStop(0, 'rgba(255, 138, 216, 0.95)');
    disc.addColorStop(0.45, 'rgba(156, 88, 255, 0.9)');
    disc.addColorStop(1, 'rgba(55, 18, 92, 0.95)');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(74, 20, 86, 0.35)';
    const craters = [
      [-0.3, -0.2, 0.16],
      [0.25, 0.15, 0.2],
      [-0.05, 0.45, 0.12],
      [0.4, -0.35, 0.1]
    ];
    for (const [cx, cy, cr] of craters) {
      ctx.beginPath();
      ctx.arc(px + cx * pr, py + cy * pr, cr * pr, 0, Math.PI * 2);
      ctx.fill();
    }

    const halo = ctx.createRadialGradient(px, py, pr * 0.85, px, py, pr * 1.6);
    halo.addColorStop(0, 'rgba(255, 138, 216, 0.22)');
    halo.addColorStop(1, 'rgba(255, 138, 216, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, pr * 1.6, 0, Math.PI * 2);
    ctx.fill();

    const image = this.sprites.planet;
    if (image && !this.isFallback(image)) {
      ctx.globalAlpha = 0.9;
      ctx.drawImage(image, px - pr, py - pr, pr * 2, pr * 2);
      ctx.globalAlpha = 1;
    }
  }

  private isFallback(image: HTMLImageElement): boolean {
    return image.src.startsWith('data:');
  }

  private pushTrail(now: number, x: number, y: number): void {
    if (this.reduced) return;
    if (now - this.lastTrailAt < 42) return;
    this.lastTrailAt = now;
    this.trail.push({ x, y, t: now });
    while (this.trail.length > 26) this.trail.shift();
  }

  private drawTrail(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.trail.length; i += 1) {
      const point = this.trail[i];
      const alpha = (i / this.trail.length) * 0.6;
      ctx.fillStyle = `rgba(255, 201, 74, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 1.4 + (i / this.trail.length) * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawAstronaut(
    ctx: CanvasRenderingContext2D,
    now: number,
    x: number,
    y: number,
    frozen: boolean
  ): void {
    const image = this.sprites.spaceman;
    if (!image) return;
    const size = Math.min(78, Math.max(38, this.w * 0.065));
    const bob = this.reduced || frozen ? 0 : Math.sin(now / 280) * 3;
    const tilt = this.reduced ? 0 : Math.sin(now / 500) * 0.04;
    const glow = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, size * 0.85);
    glow.addColorStop(0, 'rgba(255, 201, 74, 0.36)');
    glow.addColorStop(1, 'rgba(255, 201, 74, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y + bob, size * 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(-0.14 + tilt);
    ctx.globalAlpha = frozen ? 0.35 : 1;
    ctx.drawImage(image, -size / 2, -size / 2, size, size);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawExplosion(ctx: CanvasRenderingContext2D, now: number): void {
    if (!this.explosion) return;
    const age = now - this.explosion.at;
    if (age > 720 || age < 0) {
      this.explosion = null;
      return;
    }
    const p = Math.min(1, age / 720);
    const { x, y } = this.explosion;
    const image = this.sprites.explosion;

    if (image && !this.isFallback(image)) {
      const size = 60 + p * 150;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
      ctx.restore();
    }

    ctx.strokeStyle = `rgba(255, 201, 74, ${(1 - p).toFixed(2)})`;
    ctx.lineWidth = 3 - p * 2;
    ctx.beginPath();
    ctx.arc(x, y, 12 + p * 120, 0, Math.PI * 2);
    ctx.stroke();

    for (const spark of this.explosion.sparks) {
      const travel = (spark.speed * age) / 1000;
      const sx = x + Math.cos(spark.angle) * travel;
      const sy = y + Math.sin(spark.angle) * travel;
      ctx.fillStyle = `rgba(255, 118, 80, ${(1 - p).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, spark.size * (1 - p * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const CRASH_STYLES = `
.fc-crash {
  display: flex;
  flex-direction: column;
  gap: var(--space-3, 0.75rem);
  color: var(--text, #fff9ee);
  font-family: var(--font-body, Inter, ui-sans-serif, system-ui, sans-serif);
}
.fc-crash__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3, 0.75rem);
  flex-wrap: wrap;
}
.fc-crash__heading h2 {
  margin: 0;
  font-size: clamp(1.3rem, 2.2vw, 1.9rem);
  font-weight: 900;
  letter-spacing: 0.06em;
  color: var(--imperial-gold, #ffc94a);
  text-shadow: var(--text-shadow-gold, 0 2px 8px rgba(0,0,0,0.7));
}
.fc-crash__heading p {
  margin: 2px 0 0;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--text-dim, #b7adbf);
}
.fc-crash__badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fc-crash__chip {
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle, #625a6c);
  background: rgba(17, 16, 22, 0.75);
  font-size: 0.64rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: var(--text-muted, #d3cbdb);
  white-space: nowrap;
}
.fc-crash__chip--gold {
  border-color: var(--border-gold, #e9a72c);
  color: var(--imperial-gold, #ffc94a);
}
.fc-crash__chip--armed {
  border-color: var(--electric-cyan, #62eeff);
  color: var(--electric-cyan, #62eeff);
  box-shadow: 0 0 10px rgba(98, 238, 255, 0.35);
}
.fc-crash__chip--rigged {
  border-color: var(--danger, #ff6a6d);
  color: var(--danger, #ff6a6d);
  box-shadow: 0 0 10px rgba(255, 106, 109, 0.35);
}
.fc-crash__ribbon {
  display: flex;
  gap: 5px;
  overflow-x: auto;
  padding: 6px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(12, 11, 16, 0.72);
  scrollbar-width: thin;
}
.fc-crash__ribbon::-webkit-scrollbar {
  height: 6px;
}
.fc-crash__ribbon::-webkit-scrollbar-thumb {
  background: rgba(255, 201, 74, 0.35);
  border-radius: 999px;
}
.fc-crash__ribbon::-webkit-scrollbar-track {
  background: transparent;
}
.fc-crash__pill {
  flex: 0 0 auto;
  min-width: 56px;
  padding: 4px 8px;
  border-radius: 999px;
  text-align: center;
  font-size: 0.7rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  border: 1px solid transparent;
}
.fc-crash__pill.is-empty {
  color: #6f677a;
  background: rgba(255, 255, 255, 0.04);
}
.fc-crash__pill.is-low {
  color: #9fd8ff;
  background: rgba(64, 132, 214, 0.16);
  border-color: rgba(99, 172, 255, 0.45);
}
.fc-crash__pill.is-mid {
  color: #e0c2ff;
  background: rgba(126, 66, 190, 0.2);
  border-color: rgba(168, 108, 235, 0.55);
}
.fc-crash__pill.is-high {
  color: #ffe08a;
  background: rgba(255, 56, 184, 0.18);
  border-color: rgba(255, 201, 74, 0.75);
  box-shadow: 0 0 10px rgba(255, 56, 184, 0.28);
}
.fc-crash__grid {
  display: grid;
  grid-template-columns: 200px minmax(480px, 1fr) 220px;
  gap: 12px;
  align-items: stretch;
}
.fc-crash__rail {
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: 560px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: linear-gradient(180deg, rgba(40, 38, 50, 0.55), rgba(12, 11, 16, 0.92));
  overflow: hidden;
}
.fc-crash__railHead {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  background: rgba(12, 11, 16, 0.6);
}
.fc-crash__railKicker {
  display: block;
  font-size: 0.62rem;
  font-weight: 900;
  letter-spacing: 0.12em;
  color: var(--imperial-gold, #ffc94a);
}
.fc-crash__railMeta {
  display: block;
  margin-top: 2px;
  font-size: 0.58rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-dim, #b7adbf);
}
.fc-crash__railClose {
  display: none;
  min-height: 32px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.06);
  color: var(--text, #fff9ee);
  font-size: 0.62rem;
  font-weight: 800;
}
.fc-crash__bots {
  flex: 1;
  overflow-y: auto;
  padding: 4px 6px 8px;
  scrollbar-width: thin;
}
.fc-crash__bot {
  display: grid;
  grid-template-columns: 1fr auto;
  grid-template-areas: "name bet" "target state";
  gap: 1px 6px;
  padding: 4px 4px;
  border-radius: 8px;
  font-size: 0.62rem;
  font-variant-numeric: tabular-nums;
}
.fc-crash__bot:nth-child(odd) {
  background: rgba(255, 255, 255, 0.025);
}
.fc-crash__botName {
  grid-area: name;
  font-weight: 800;
  color: var(--text, #fff9ee);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fc-crash__botBet {
  grid-area: bet;
  color: var(--imperial-gold, #ffc94a);
  font-weight: 800;
  text-align: right;
}
.fc-crash__botTarget {
  grid-area: target;
  color: var(--text-dim, #b7adbf);
  font-size: 0.58rem;
}
.fc-crash__botState {
  grid-area: state;
  text-align: right;
  font-weight: 800;
  font-size: 0.58rem;
  letter-spacing: 0.02em;
}
.fc-crash__botState.is-waiting { color: #8d8498; }
.fc-crash__botState.is-riding { color: #9fd8ff; }
.fc-crash__botState.is-half { color: var(--imperial-gold, #ffc94a); }
.fc-crash__botState.is-cashed { color: var(--success, #8dffb2); }
.fc-crash__botState.is-busted { color: var(--danger, #ff6a6d); }
.fc-crash__stage {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.fc-crash__wrap {
  position: relative;
  min-height: 360px;
  height: clamp(360px, 48vh, 560px);
  border-radius: 18px;
  border: 1px solid rgba(255, 201, 74, 0.38);
  background: #08060f;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.04), 0 12px 28px rgba(0, 0, 0, 0.45);
  overflow: hidden;
}
.fc-crash__wrap canvas {
  position: absolute;
  inset: 0;
  display: block;
}
.fc-crash__wrap.is-cashed {
  box-shadow: inset 0 0 0 2px rgba(141, 255, 178, 0.8), 0 0 26px rgba(141, 255, 178, 0.28);
  transition: box-shadow 160ms ease;
}
.fc-crash__hud {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  pointer-events: none;
  text-align: center;
  background: radial-gradient(ellipse at center, rgba(5, 4, 10, 0.72) 0%, rgba(5, 4, 10, 0.18) 45%, rgba(5, 4, 10, 0) 68%);
}
.fc-crash__status {
  font-size: 0.72rem;
  font-weight: 900;
  letter-spacing: 0.22em;
  color: var(--text-muted, #d3cbdb);
}
.fc-crash__status::after {
  content: "";
}
.fc-crash__mult {
  font-size: clamp(3rem, 7vw, 6.4rem);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}
.fc-crash__mult span {
  display: inline-block;
}
.fc-crash__mult.is-long {
  font-size: clamp(2.2rem, 5.2vw, 4.4rem);
}
.fc-crash__mult.is-huge {
  font-size: clamp(1.4rem, 3.4vw, 2.6rem);
}
.fc-crash__phase {
  margin-top: 2px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--crash-accent, #62eeff);
  color: var(--crash-accent, #62eeff);
  background: rgba(8, 6, 15, 0.66);
  font-size: 0.64rem;
  font-weight: 900;
  letter-spacing: 0.16em;
  box-shadow: 0 0 12px color-mix(in srgb, var(--crash-accent, #62eeff) 35%, transparent);
}
.fc-crash__sub {
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--text-dim, #b7adbf);
}
.fc-crash__toast {
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translate(-50%, 8px);
  max-width: min(92%, 520px);
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 201, 74, 0.45);
  background: rgba(12, 11, 16, 0.94);
  color: var(--text, #fff9ee);
  font-size: 0.72rem;
  font-weight: 700;
  text-align: center;
  opacity: 0;
  transition: opacity 160ms ease, transform 160ms ease;
  pointer-events: none;
}
.fc-crash__toast.is-visible {
  opacity: 1;
  transform: translate(-50%, 0);
}
.fc-crash__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.fc-crash__consoles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.fc-crash__panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: linear-gradient(160deg, rgba(50, 17, 67, 0.5), rgba(12, 11, 16, 0.94));
}
.fc-crash__panelHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.fc-crash__panelHead h3 {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 900;
  letter-spacing: 0.14em;
  color: var(--imperial-gold, #ffc94a);
}
.fc-crash__panelState {
  padding: 3px 7px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  font-size: 0.56rem;
  font-weight: 900;
  letter-spacing: 0.08em;
  color: var(--text-dim, #b7adbf);
  white-space: nowrap;
}
.fc-crash__panelState.is-queued { color: #9fd8ff; border-color: rgba(99, 172, 255, 0.5); }
.fc-crash__panelState.is-active { color: var(--electric-cyan, #62eeff); border-color: rgba(98, 238, 255, 0.55); }
.fc-crash__panelState.is-half-cashed { color: var(--imperial-gold, #ffc94a); border-color: rgba(255, 201, 74, 0.6); }
.fc-crash__panelState.is-cashed-out { color: var(--success, #8dffb2); border-color: rgba(141, 255, 178, 0.55); }
.fc-crash__panelState.is-crashed { color: var(--danger, #ff6a6d); border-color: rgba(255, 106, 109, 0.55); }
.fc-crash__field {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.fc-crash__field span {
  font-size: 0.56rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: var(--text-dim, #b7adbf);
}
.fc-crash__field input {
  width: 100%;
  min-height: 38px;
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, #625a6c);
  background: var(--surface-input, #111016);
  color: var(--text, #fff9ee);
  font: 800 0.9rem/1.2 var(--font-hud, Inter, ui-sans-serif, system-ui, sans-serif);
  font-variant-numeric: tabular-nums;
}
.fc-crash__field input:focus-visible,
.fc-crash__check input:focus-visible {
  outline: 3px solid var(--focus, #8af5ff);
  outline-offset: 2px;
}
.fc-crash__chips {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 5px;
}
.fc-crash__chips button {
  min-height: 30px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: var(--text, #fff9ee);
  font: 800 0.64rem/1 var(--font-body, Inter, sans-serif);
  cursor: pointer;
}
.fc-crash__chips button:hover:not(:disabled) {
  background: rgba(255, 201, 74, 0.16);
  border-color: rgba(255, 201, 74, 0.5);
}
.fc-crash__chips button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.fc-crash__autos {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.fc-crash__check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.58rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--text-muted, #d3cbdb);
}
.fc-crash__check input[type="checkbox"] {
  width: 15px;
  height: 15px;
  accent-color: var(--jackpot-emerald, #37e779);
}
.fc-crash__check input[type="number"] {
  width: 66px;
  min-height: 30px;
  padding: 3px 6px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle, #625a6c);
  background: var(--surface-input, #111016);
  color: var(--text, #fff9ee);
  font: 800 0.7rem/1 var(--font-hud, Inter, sans-serif);
  font-variant-numeric: tabular-nums;
}
.fc-crash__check input[type="number"]:disabled {
  opacity: 0.5;
}
.fc-crash__x {
  font-size: 0.62rem;
  color: var(--text-dim, #b7adbf);
}
.fc-crash__check--wide {
  margin-top: -2px;
}
.fc-crash__error {
  min-height: 12px;
  margin: 0;
  font-size: 0.58rem;
  font-weight: 700;
  color: var(--danger, #ff6a6d);
}
.fc-crash__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.fc-crash__actions button {
  flex: 1 1 auto;
  min-height: 44px;
  min-width: 84px;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid transparent;
  font: 900 0.7rem/1.1 var(--font-body, Inter, sans-serif);
  letter-spacing: 0.05em;
  cursor: pointer;
}
.fc-crash__primary {
  color: var(--text-on-bright, #16100b);
  background: var(--gradient-emerald, linear-gradient(180deg, #8bffb5, #079647));
  border-color: #9dffbd;
  box-shadow: var(--shadow-arcade-button, 0 4px 0 #075227);
}
.fc-crash__primary:active:not(:disabled) {
  transform: translateY(2px);
}
.fc-crash__primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.fc-crash__cancel {
  color: var(--text, #fff9ee);
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.24);
}
.fc-crash__cashout {
  color: var(--text-on-bright, #16100b);
  background: var(--gradient-gold, linear-gradient(180deg, #fff4ad, #ffc94a 40%, #d9790b));
  border-color: #fff0a0;
  box-shadow: 0 4px 0 #7a3a08;
}
.fc-crash__half {
  color: var(--imperial-gold, #ffc94a);
  background: rgba(255, 201, 74, 0.08);
  border-color: rgba(255, 201, 74, 0.55);
}
.fc-crash__cashout:active:not(:disabled),
.fc-crash__half:active:not(:disabled),
.fc-crash__cancel:active:not(:disabled) {
  transform: translateY(2px);
}
.fc-crash__potential {
  margin: 0;
  min-height: 13px;
  font-size: 0.6rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: var(--text-dim, #b7adbf);
  font-variant-numeric: tabular-nums;
}
.fc-crash__rain {
  margin: 6px;
  padding: 8px;
  border-radius: 10px;
  border: 1px solid rgba(255, 56, 184, 0.6);
  background: linear-gradient(160deg, rgba(90, 8, 76, 0.85), rgba(30, 4, 40, 0.92));
  box-shadow: 0 0 14px rgba(255, 56, 184, 0.24);
}
.fc-crash__rainTop {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 5px;
  font-size: 0.62rem;
  font-weight: 900;
  letter-spacing: 0.12em;
  color: #ffd6f2;
}
.fc-crash__rainTop b {
  color: var(--plinko-magenta, #ff38b8);
}
.fc-crash__rainBtn {
  width: 100%;
  min-height: 44px;
  border-radius: 9px;
  border: 1px solid #ffd6f2;
  background: var(--gradient-gold, linear-gradient(180deg, #fff4ad, #ffc94a 40%, #d9790b));
  color: var(--text-on-bright, #16100b);
  font: 900 0.72rem/1 var(--font-body, Inter, sans-serif);
  letter-spacing: 0.06em;
  cursor: pointer;
}
.fc-crash__rainBtn:disabled {
  opacity: 0.6;
  cursor: default;
}
.fc-crash__chat {
  flex: 1;
  overflow-y: auto;
  padding: 4px 8px 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  scrollbar-width: thin;
}
.fc-crash__msg {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  padding: 3px 4px;
  border-radius: 7px;
  font-size: 0.64rem;
  line-height: 1.3;
}
.fc-crash__msg:nth-child(odd) {
  background: rgba(255, 255, 255, 0.025);
}
.fc-crash__sticker {
  width: 18px;
  height: 18px;
  flex: 0 0 auto;
  border-radius: 4px;
  object-fit: contain;
}
.fc-crash__msgName {
  display: block;
  font-weight: 900;
  color: var(--text-muted, #d3cbdb);
  font-size: 0.58rem;
}
.fc-crash__msgText {
  display: block;
  color: var(--text, #fff9ee);
}
.fc-crash__msg.is-brag .fc-crash__msgText { color: var(--success, #8dffb2); }
.fc-crash__msg.is-salt .fc-crash__msgText { color: #ffb3b5; }
.fc-crash__msg.is-hype .fc-crash__msgText { color: var(--imperial-gold, #ffc94a); }
.fc-crash__msg.is-rain .fc-crash__msgText { color: #ff9ada; }
.fc-crash__tabs {
  display: none;
  gap: 6px;
}
.fc-crash__tabs button {
  flex: 1;
  min-height: 40px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: var(--text, #fff9ee);
  font: 800 0.62rem/1 var(--font-body, Inter, sans-serif);
  letter-spacing: 0.08em;
}
.fc-crash__tabs button[aria-pressed="true"] {
  border-color: var(--electric-cyan, #62eeff);
  color: var(--electric-cyan, #62eeff);
}
@media (max-width: 1279px) {
  .fc-crash__grid {
    grid-template-columns: 1fr;
  }
  .fc-crash__tabs {
    display: flex;
  }
  .fc-crash__rail {
    display: none;
    position: fixed;
    top: 108px;
    bottom: 16px;
    width: min(340px, 88vw);
    max-height: none;
    z-index: 35;
    background: rgba(12, 11, 16, 0.98);
    box-shadow: 0 18px 50px rgba(0, 0, 0, 0.65);
  }
  .fc-crash__rail--players {
    left: 12px;
    border-color: rgba(255, 201, 74, 0.5);
  }
  .fc-crash__rail--chat {
    right: 12px;
    border-color: rgba(255, 56, 184, 0.5);
  }
  .fc-crash__rail.is-open {
    display: flex;
  }
  .fc-crash__railClose {
    display: inline-flex;
    align-items: center;
  }
}
@media (max-width: 767px) {
  .fc-crash__consoles {
    grid-template-columns: 1fr;
  }
  .fc-crash__wrap {
    height: 320px;
    min-height: 300px;
  }
  .fc-crash__mult {
    font-size: clamp(2.6rem, 13vw, 4rem);
  }
  .fc-crash__heading p {
    font-size: 0.62rem;
  }
  .fc-crash__check {
    flex-wrap: wrap;
  }
}
@media (prefers-reduced-motion: reduce) {
  .fc-crash__toast {
    transition: none;
  }
}
`;



