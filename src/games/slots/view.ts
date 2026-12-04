import gsap from 'gsap';
import { assets } from '../../core/assets';
import { createRng } from '../../core/rng';
import { godMode } from '../../core/godmode';
import { sound } from '../../core/sound';
import type { GodModeCommand, LuckMode } from '../../core/types';
import { prefersReducedMotion, vfx } from '../../core/vfx';
import { getWinTier, wallet } from '../../core/wallet';
import {
  RUSH_LINES,
  RUSH_SYMBOL_ASSET,
  RUSH_SYMBOL_LABEL,
  SLOT_BET_LADDER,
  TUMBLE_COLS,
  TUMBLE_ROWS,
  TUMBLE_SYMBOL_ASSET,
  TUMBLE_SYMBOL_LABEL,
  resolveRushSpin,
  resolveTumbleSpin
} from './engine';
import type { RushOutcome, TumbleCell, TumbleOutcome } from './engine';

type Mode = 'olympus' | 'rush';

const slotsRng = createRng('slots');

function money(value: number): string {
  return `F$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function cellMarkup(cell: TumbleCell): string {
  if (cell.kind === 'orb') {
    return `
      <span class="fc-cell__bolt" aria-hidden="true"></span>
      <b class="fc-cell__orb">${cell.value}x</b>
    `;
  }
  const assetId = TUMBLE_SYMBOL_ASSET[cell.symbol];
  const label = TUMBLE_SYMBOL_LABEL[cell.symbol];
  return `
    <img class="fc-cell__img" src="${assets.getUrl(assetId)}" alt="${label}" data-fallback="${assetId}" draggable="false" />
  `;
}

export class SlotsView {
  private host: HTMLElement | null = null;
  private ctrl: AbortController | null = null;
  private timers = new Set<number>();
  private token = 0;

  private mode: Mode = 'olympus';
  private betIndex = 2; // F$1.00
  private ante = false;
  private buy = false;
  private turbo = false;
  private autoRemaining = 0;
  private spinning = false;
  private unsettled = 0;
  private unsettledBet = 0;
  private unsettledStake = 0;
  private godModeUnsub: (() => void) | null = null;

  private stageEl: HTMLElement | null = null;
  private gridEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private spinBtn: HTMLButtonElement | null = null;
  private betSelect: HTMLSelectElement | null = null;
  private anteBtn: HTMLButtonElement | null = null;
  private buyBtn: HTMLButtonElement | null = null;
  private turboBtn: HTMLButtonElement | null = null;
  private autoStop: HTMLButtonElement | null = null;
  private auto10: HTMLButtonElement | null = null;
  private auto50: HTMLButtonElement | null = null;
  private armedEl: HTMLElement | null = null;

  private cellMap = new Map<string, HTMLElement>();
  private winEl: HTMLElement | null = null;
  private scatterEl: HTMLElement | null = null;
  private crestEl: HTMLElement | null = null;
  private gmultEl: HTMLElement | null = null;
  private fsBanner: HTMLElement | null = null;
  private fsLeftEl: HTMLElement | null = null;
  private spotlightEl: HTMLElement | null = null;
  private boltEl: HTMLElement | null = null;
  private fullBoardEl: HTMLElement | null = null;

  get isBusy(): boolean {
    return this.spinning;
  }

  mount(container: HTMLElement): void {
    if (this.host) this.unmount();
    this.host = container;
    this.ctrl = new AbortController();
    const { signal } = this.ctrl;

    container.innerHTML = this.shellMarkup();
    this.stageEl = container.querySelector('[data-stage]') as HTMLElement;
    this.statusEl = container.querySelector('[data-status]') as HTMLElement;
    this.spinBtn = container.querySelector('[data-spin]') as HTMLButtonElement;
    this.betSelect = container.querySelector('[data-bet]') as HTMLSelectElement;
    this.anteBtn = container.querySelector('[data-ante]') as HTMLButtonElement;
    this.buyBtn = container.querySelector('[data-buy]') as HTMLButtonElement;
    this.turboBtn = container.querySelector('[data-turbo]') as HTMLButtonElement;
    this.auto10 = container.querySelector('[data-auto="10"]') as HTMLButtonElement;
    this.auto50 = container.querySelector('[data-auto="50"]') as HTMLButtonElement;
    this.autoStop = container.querySelector('[data-auto="stop"]') as HTMLButtonElement;
    this.armedEl = container.querySelector('[data-armed]') as HTMLElement;

    this.betSelect.value = String(this.betIndex);
    this.buildStage();

    container.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener(
        'click',
        () => {
          const mode = btn.getAttribute('data-mode') as Mode | null;
          if (!mode || mode === this.mode || this.spinning) return;
          this.mode = mode;
          this.autoRemaining = 0;
          this.syncModeUi();
          this.buildStage();
          this.setStatus(mode === 'olympus' ? 'Olympus Tumble selected. Press SPIN.' : 'Fortune Rush Turbo selected. Press SPIN.');
        },
        { signal }
      );
    });

    this.spinBtn.addEventListener('click', () => void this.spin(), { signal });

    this.betSelect.addEventListener(
      'change',
      () => {
        const next = Number(this.betSelect?.value ?? '2');
        if (Number.isInteger(next) && next >= 0 && next < SLOT_BET_LADDER.length) {
          this.betIndex = next;
          this.refreshCostUi();
        }
      },
      { signal }
    );

    this.anteBtn.addEventListener(
      'click',
      () => {
        if (this.spinning) return;
        this.ante = !this.ante;
        if (this.ante) this.buy = false;
        this.syncToggleUi();
        this.refreshCostUi();
      },
      { signal }
    );

    this.buyBtn.addEventListener(
      'click',
      () => {
        if (this.spinning) return;
        this.buy = !this.buy;
        if (this.buy) this.ante = false;
        this.syncToggleUi();
        this.refreshCostUi();
      },
      { signal }
    );

    this.turboBtn.addEventListener(
      'click',
      () => {
        this.turbo = !this.turbo;
        this.syncToggleUi();
      },
      { signal }
    );

    this.auto10.addEventListener('click', () => this.startAuto(10), { signal });
    this.auto50.addEventListener('click', () => this.startAuto(50), { signal });
    this.autoStop.addEventListener(
      'click',
      () => {
        this.autoRemaining = 0;
        this.setStatus('Auto spin stopped.');
        this.syncAutoUi();
      },
      { signal }
    );

    this.godModeUnsub = godMode.subscribe(() => this.syncArmed());
    this.syncModeUi();
    this.syncToggleUi();
    this.syncAutoUi();
    this.refreshCostUi();
    this.syncArmed();
  }

  unmount(): void {
    this.settlePending();
    this.godModeUnsub?.();
    this.godModeUnsub = null;
    this.token += 1;
    this.ctrl?.abort();
    this.ctrl = null;
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers.clear();
    sound.stop('slot-bonus-loop');
    sound.stop('coin-fountain-loop');
    this.spinning = false;
    this.autoRemaining = 0;
    this.cellMap.clear();
    if (this.host) this.host.innerHTML = '';
    this.host = null;
    this.stageEl = null;
    this.gridEl = null;
    this.statusEl = null;
    this.spinBtn = null;
    this.betSelect = null;
    this.anteBtn = null;
    this.buyBtn = null;
    this.turboBtn = null;
    this.auto10 = null;
    this.auto50 = null;
    this.autoStop = null;
    this.armedEl = null;
    this.winEl = null;
    this.scatterEl = null;
    this.crestEl = null;
    this.gmultEl = null;
    this.fsBanner = null;
    this.fsLeftEl = null;
    this.spotlightEl = null;
    this.boltEl = null;
    this.fullBoardEl = null;
  }

  triggerGodMode(cmd: GodModeCommand): void {
    if (cmd !== 'slot_freespins' && cmd !== 'slot_500x_orb') return;
    if (this.buy) {
      this.buy = false;
      this.syncToggleUi();
      this.refreshCostUi();
    }
    this.syncArmed();
    if (!this.spinning) void this.spin();
  }

  // ---------------------------------------------------------------- markup

  private shellMarkup(): string {
    const options = SLOT_BET_LADDER.map(
      (value, index) => `<option value="${index}">${money(value)}</option>`
    ).join('');

    return `
      <section class="fc-slots" aria-labelledby="fc-slots-title">
        <header class="fc-slots__head">
          <div class="fc-slots__heading">
            <h2 id="fc-slots-title" class="fc-slots__title">GATES OF FORTUNE</h2>
            <p class="fc-slots__sub">SIMULATED PLAY MONEY CABINET</p>
          </div>
          <div class="fc-mode-switch" role="group" aria-label="Slot mode">
            <button type="button" class="fc-mode is-active" data-mode="olympus" aria-pressed="true">6x5 OLYMPUS TUMBLE</button>
            <button type="button" class="fc-mode" data-mode="rush" aria-pressed="false">3x3 FORTUNE RUSH TURBO</button>
          </div>
          <div class="fc-slot-badges">
            <span class="fc-chip fc-chip--gold">VOLATILITY <b>5/5</b><span class="fc-bolts" aria-hidden="true">|||||</span></span>
            <span class="fc-chip fc-chip--armed" data-armed hidden>ARMED</span>
          </div>
        </header>

        <div class="fc-slots__stage" data-stage></div>

        <div class="fc-slots__rail">
          <div class="fc-slots__console">
            <div class="fc-console__group">
              <label class="fc-field" for="fc-slot-bet">
                <span class="fc-field__label">BET</span>
                <select id="fc-slot-bet" class="fc-select" data-bet>${options}</select>
              </label>
              <button type="button" class="fc-toggle" data-ante aria-pressed="false">ANTE 1.25x<small>DOUBLE BONUS CHANCE</small></button>
              <button type="button" class="fc-toggle" data-buy aria-pressed="false">BUY FREE SPINS<small>100x BET</small></button>
            </div>
            <div class="fc-console__main">
              <button type="button" class="arcade-primary fc-spin" data-spin>SPIN</button>
              <div class="fc-auto">
                <button type="button" class="fc-toggle" data-auto="10">AUTO 10</button>
                <button type="button" class="fc-toggle" data-auto="50">AUTO 50</button>
                <button type="button" class="fc-toggle fc-toggle--stop" data-auto="stop" hidden>STOP</button>
              </div>
              <button type="button" class="fc-toggle" data-turbo aria-pressed="false">TURBO</button>
            </div>
          </div>

          <p class="fc-slots__status" data-status role="status" aria-live="polite">Press SPIN to play with fake F$.</p>
        </div>
      </section>
    `;
  }

  private buildStage(): void {
    if (!this.stageEl) return;
    this.cellMap.clear();
    if (this.mode === 'olympus') {
      this.stageEl.innerHTML = `
        <div class="fc-olympus">
          <div class="fc-cabinet cabinet-frame">
            <div class="fc-cabinet__marquee">
              <span>OLYMPUS TUMBLE</span>
              <span class="fc-cabinet__scatter" data-scatter>SC 0</span>
            </div>
            <div class="fc-grid" data-grid role="grid" aria-label="Six columns by five rows of simulated slot symbols"></div>
            <div class="fc-cabinet__readout">
              <span class="fc-readout__label">WIN</span>
              <span class="fc-readout__value gold-number" data-win>F$0.00</span>
            </div>
            <div class="fc-bonus-banner" data-bonus hidden>
              FREE SPINS <b data-fs-left>15</b>
            </div>
            <div class="fc-spotlight" data-spotlight hidden aria-hidden="true"></div>
          </div>
          <aside class="fc-mascot" aria-label="Olympus mascot">
            <span class="fc-mascot__halo" aria-hidden="true"></span>
            <img class="fc-mascot__img" data-zeus data-fallback="mascot-zeus" src="${assets.getUrl('mascot-zeus')}" alt="Zeus, the Olympus mascot" draggable="false" />
            <div class="fc-crest" data-crest hidden>
              <span>GLOBAL MULTIPLIER</span>
              <b class="gold-number" data-gmult>0x</b>
            </div>
            <div class="fc-bolt" data-bolt hidden aria-hidden="true"></div>
            <p class="fc-mascot__caption">SIMULATED MASCOT</p>
          </aside>
        </div>
      `;
      this.gridEl = this.stageEl.querySelector('[data-grid]') as HTMLElement;
      this.winEl = this.stageEl.querySelector('[data-win]') as HTMLElement;
      this.scatterEl = this.stageEl.querySelector('[data-scatter]') as HTMLElement;
      this.crestEl = this.stageEl.querySelector('[data-crest]') as HTMLElement;
      this.gmultEl = this.stageEl.querySelector('[data-gmult]') as HTMLElement;
      this.fsBanner = this.stageEl.querySelector('[data-bonus]') as HTMLElement;
      this.fsLeftEl = this.stageEl.querySelector('[data-fs-left]') as HTMLElement;
      this.spotlightEl = this.stageEl.querySelector('[data-spotlight]') as HTMLElement;
      this.boltEl = this.stageEl.querySelector('[data-bolt]') as HTMLElement;
      this.fullBoardEl = null;
      this.renderTumbleGrid(this.idleTumbleGrid(), true);
      this.bindFallbacks(this.stageEl);
    } else {
      this.stageEl.innerHTML = `
        <div class="fc-rush">
          <div class="fc-temple">
            <div class="fc-temple__canopy" aria-hidden="true"></div>
            <div class="fc-temple__roof">
              <img class="fc-temple__tiger" data-fallback="mascot-tiger" src="${assets.getUrl('mascot-tiger')}" alt="Fortune Tiger mascot" draggable="false" />
              <span class="fc-temple__name">FORTUNE RUSH</span>
            </div>
            <div class="fc-rush__grid" data-grid role="grid" aria-label="Three by three simulated slot reels"></div>
            <div class="fc-rush__banner">
              <span class="fc-rush__banner-label">WIN</span>
              <b class="fc-rush__banner-value gold-number" data-win>F$0.00</b>
            </div>
            <div class="fc-fullboard" data-fullboard hidden>10X FULL BOARD!</div>
          </div>
          <aside class="fc-rush__side">
            <h3>FORTUNE RUSH TURBO</h3>
            <p class="fc-rush__copy">3x3 grid, 5 paylines, Golden Wild substitution. Full board pays 10x.</p>
            <p class="fc-rush__copy" data-respin>TIGER RESPIN: ABOUT 1 IN 15.5 SPINS</p>
            <div class="fc-paytable">
              <span>WILD 100x</span><span>INGOT 40x</span><span>JADE 20x</span><span>FIRECRACKER 10x</span>
              <span>ENVELOPE 6x</span><span>COIN BAG 4x</span><span>ORANGE 2.5x</span><span>LANTERN 1.2x</span>
            </div>
            <p class="fc-fineprint">Line pays are shown before the per-line division. Values are multiples of the bet.</p>
          </aside>
        </div>
      `;
      this.gridEl = this.stageEl.querySelector('[data-grid]') as HTMLElement;
      this.winEl = this.stageEl.querySelector('[data-win]') as HTMLElement;
      this.fullBoardEl = this.stageEl.querySelector('[data-fullboard]') as HTMLElement;
      this.scatterEl = null;
      this.crestEl = null;
      this.gmultEl = null;
      this.fsBanner = null;
      this.fsLeftEl = null;
      this.spotlightEl = null;
      this.boltEl = null;
      this.renderRushGrid(null);
      this.bindFallbacks(this.stageEl);
    }
  }

  private idleTumbleGrid(): TumbleCell[][] {
    const symbols = ['L1', 'L3', 'H1', 'L2', 'H3', 'L4', 'H2', 'L1', 'L3', 'H4'] as const;
    const grid: TumbleCell[][] = [];
    for (let col = 0; col < TUMBLE_COLS; col++) {
      const column: TumbleCell[] = [];
      for (let row = 0; row < TUMBLE_ROWS; row++) {
        column.push({ kind: 'symbol', symbol: symbols[(col * 3 + row * 2) % symbols.length] });
      }
      grid.push(column);
    }
    return grid;
  }

  // --------------------------------------------------------------- rendering

  private renderTumbleGrid(grid: TumbleCell[][], dim = false): void {
    if (!this.gridEl) return;
    this.gridEl.innerHTML = '';
    this.gridEl.classList.toggle('is-dim', dim);
    this.cellMap.clear();
    for (let row = 0; row < TUMBLE_ROWS; row++) {
      for (let col = 0; col < TUMBLE_COLS; col++) {
        const cell = grid[col][row];
        const el = document.createElement('div');
        el.className = `fc-cell${cell.kind === 'orb' ? ' fc-cell--orb' : ''}${dim ? ' is-dim' : ''}`;
        el.dataset.col = String(col);
        el.dataset.row = String(row);
        el.setAttribute('role', 'gridcell');
        el.innerHTML = cellMarkup(cell);
        el.setAttribute(
          'aria-label',
          cell.kind === 'orb' ? `Multiplier orb ${cell.value} times` : TUMBLE_SYMBOL_LABEL[cell.symbol]
        );
        this.gridEl.appendChild(el);
        this.cellMap.set(`${col}:${row}`, el);
      }
    }
    this.bindFallbacks(this.gridEl);
  }

  private renderRushGrid(cells: readonly string[] | null, locked: readonly number[] = []): void {
    if (!this.gridEl) return;
    this.gridEl.innerHTML = '';
    this.cellMap.clear();
    const idle = ['S7', 'S2', 'S5', 'S1', 'W', 'S3', 'S6', 'S4', 'S2'];
    const source = cells ?? idle;
    for (let i = 0; i < 9; i++) {
      const symbol = source[i] as keyof typeof RUSH_SYMBOL_ASSET;
      const el = document.createElement('div');
      const isLocked = locked.includes(i);
      el.className = `fc-cell fc-cell--rush${isLocked ? ' is-locked' : ''}${cells ? '' : ' is-dim'}`;
      el.dataset.index = String(i);
      el.setAttribute('role', 'gridcell');
      el.innerHTML = `
        <img class="fc-cell__img" src="${assets.getUrl(RUSH_SYMBOL_ASSET[symbol])}" alt="${RUSH_SYMBOL_LABEL[symbol]}" data-fallback="${RUSH_SYMBOL_ASSET[symbol]}" draggable="false" />
        ${isLocked ? '<span class="fc-cell__lock">LOCKED</span>' : ''}
      `;
      el.setAttribute('aria-label', `${RUSH_SYMBOL_LABEL[symbol]}${isLocked ? ', locked' : ''}`);
      this.gridEl.appendChild(el);
      this.cellMap.set(String(i), el);
    }
    this.bindFallbacks(this.gridEl);
  }

  private setWinText(value: number): void {
    if (this.winEl) this.winEl.textContent = money(value);
  }

  private setStatus(text: string): void {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  /** Swap a broken PNG for the procedural SVG fallback once. */
  private bindFallbacks(root: HTMLElement | null): void {
    root?.querySelectorAll<HTMLImageElement>('img[data-fallback]').forEach((img) => {
      if (img.dataset.bound === '1') return;
      img.dataset.bound = '1';
      img.addEventListener(
        'error',
        () => {
          const id = img.dataset.fallback ?? '';
          if (id) img.src = assets.getFallbackUrl(id);
        },
        { once: true }
      );
    });
  }

  // ------------------------------------------------------------- spin flow

  private startAuto(count: number): void {
    if (this.spinning) return;
    this.autoRemaining = count;
    this.syncAutoUi();
    void this.spin();
  }

  private syncAutoUi(): void {
    if (!this.autoStop || !this.auto10 || !this.auto50) return;
    const running = this.autoRemaining > 0;
    this.autoStop.hidden = !running;
    this.auto10.disabled = running;
    this.auto50.disabled = running;
  }

  private syncArmed(): void {
    if (!this.armedEl) return;
    const armed = godMode.anyArmed();
    this.armedEl.hidden = !armed;
  }

  private syncModeUi(): void {
    this.host?.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      const active = btn.getAttribute('data-mode') === this.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const olympus = this.mode === 'olympus';
    if (this.anteBtn) {
      this.anteBtn.hidden = !olympus;
      this.anteBtn.disabled = this.spinning;
    }
    if (this.buyBtn) {
      this.buyBtn.hidden = !olympus;
      this.buyBtn.disabled = this.spinning;
    }
    if (!olympus) {
      this.ante = false;
      this.buy = false;
    }
  }

  private syncToggleUi(): void {
    this.anteBtn?.classList.toggle('is-active', this.ante);
    this.anteBtn?.setAttribute('aria-pressed', this.ante ? 'true' : 'false');
    this.buyBtn?.classList.toggle('is-active', this.buy);
    this.buyBtn?.setAttribute('aria-pressed', this.buy ? 'true' : 'false');
    this.turboBtn?.classList.toggle('is-active', this.turbo);
    this.turboBtn?.setAttribute('aria-pressed', this.turbo ? 'true' : 'false');
  }

  private refreshCostUi(): void {
    const bet = SLOT_BET_LADDER[this.betIndex];
    const cost = this.mode === 'olympus' && this.buy ? bet * 100 : this.mode === 'olympus' && this.ante ? bet * 1.25 : bet;
    this.setStatus(`Cost per spin: ${money(cost)}. Play money only.`);
  }

  private dur(ms: number): number {
    if (prefersReducedMotion()) return 0;
    return this.turbo ? Math.max(40, Math.round(ms * 0.42)) : ms;
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      if (ms <= 0) {
        resolve();
        return;
      }
      const id = window.setTimeout(() => {
        this.timers.delete(id);
        resolve();
      }, ms);
      this.timers.add(id);
    });
  }

  private async spin(): Promise<void> {
    if (this.spinning || !this.host) return;
    const bet = SLOT_BET_LADDER[this.betIndex];
    const ante = this.mode === 'olympus' && this.ante;
    const buy = this.mode === 'olympus' && this.buy;
    const cost = buy ? bet * 100 : ante ? bet * 1.25 : bet;

    if (!wallet.placeBet(cost, 'slots')) {
      this.setStatus(`Not enough fake balance for ${money(cost)}. Open FAKE LOAN for a fake bailout.`);
      window.dispatchEvent(new CustomEvent('fc:open-loan'));
      this.autoRemaining = 0;
      this.syncAutoUi();
      return;
    }

    this.spinning = true;
    this.token += 1;
    const token = this.token;
    this.syncModeUi();
    if (this.spinBtn) this.spinBtn.disabled = true;
    this.setWinText(0);
    if (this.crestEl) this.crestEl.hidden = true;
    if (this.gmultEl) this.gmultEl.textContent = '0x';

    let force: GodModeCommand | null = null;
    if (godMode.consume('slot_freespins')) force = 'slot_freespins';
    else if (godMode.consume('slot_500x_orb')) force = 'slot_500x_orb';
    this.syncArmed();

    const luck: LuckMode = wallet.getState().luckMode;
    sound.unlock();
    sound.play('reel-spin-whoosh', { volume: 0.7 });
    this.setStatus('Resolving simulated outcome...');

    if (this.mode === 'olympus') {
      const outcome = resolveTumbleSpin(slotsRng, bet, ante, buy, luck, force);
      this.unsettled = outcome.totalWin;
      this.unsettledBet = bet;
      this.unsettledStake = cost;
      await this.presentTumble(outcome, token);
    } else {
      const outcome = resolveRushSpin(slotsRng, bet, luck, force);
      this.unsettled = outcome.totalWin;
      this.unsettledBet = bet;
      this.unsettledStake = cost;
      await this.presentRush(outcome, token);
    }

    if (token !== this.token) return;
    this.settlePending();
    this.spinning = false;
    if (this.spinBtn) this.spinBtn.disabled = false;
    this.syncModeUi();
    this.syncAutoUi();

    if (this.autoRemaining > 0) {
      this.autoRemaining -= 1;
      this.syncAutoUi();
      if (this.autoRemaining > 0) {
        await this.wait(this.turbo ? 220 : 480);
        if (token !== this.token) return;
        void this.spin();
      } else {
        this.setStatus('Auto spin complete.');
      }
    }
  }

  private settlePending(): void {
    if (this.unsettled <= 0) return;
    const payout = this.unsettled;
    const stake = this.unsettledStake || this.unsettledBet || 1;
    this.unsettled = 0;
    this.unsettledBet = 0;
    this.unsettledStake = 0;
    wallet.addWin(payout, payout / stake, 'slots');
    const tier = getWinTier(payout / stake);
    if (tier !== 'none') {
      vfx.showWinTakeover(tier, payout, payout / stake);
    }
  }

  // -------------------------------------------------------------- olympus

  private async presentTumble(outcome: TumbleOutcome, token: number): Promise<void> {
    const chain = outcome.base;
    const baseGrid = chain.steps.length > 0 ? chain.steps[0].grid : chain.finalGrid;
    this.renderTumbleGrid(baseGrid);
    sound.play('reel-stop-thud', { volume: 0.6 });

    for (let i = 0; i < chain.steps.length; i++) {
      if (token !== this.token) return;
      const step = chain.steps[i];
      this.setWinText(chain.steps.slice(0, i + 1).reduce((sum, s) => sum + s.stepWin, 0));
      sound.play('tumble-shatter', { volume: 0.6 });
      step.wonCells.forEach((pos) => {
        const el = this.cellMap.get(`${pos.col}:${pos.row}`);
        if (el) el.classList.add('is-win');
      });
      await this.popWinners(step.wonCells, token);
      if (token !== this.token) return;

      const nextGrid = i + 1 < chain.steps.length ? chain.steps[i + 1].grid : chain.finalGrid;
      this.renderTumbleGrid(nextGrid);
      await this.dropIn();
      if (token !== this.token) return;
    }

    if (chain.orbSum > 0 && chain.clusterWin > 0) {
      await this.lightningStrike(chain.orbSum, chain.clusterWin * chain.orbSum, token);
      if (token !== this.token) return;
    }

    if (chain.scCount >= 3) {
      await this.scatterTease(chain.scCount, token);
      if (token !== this.token) return;
    }

    this.setWinText(chain.clusterWin * chain.orbMultiplier + chain.scatterWin);

    if (outcome.bonusTriggered) {
      await this.presentFreeSpins(outcome, token);
      if (token !== this.token) return;
    }

    this.setWinText(outcome.totalWin);
    this.setStatus(
      outcome.totalWin > 0
        ? `${outcome.bonusTriggered ? `Bonus complete. ${outcome.freeSpins.length} free spins. ` : ''}Spin win ${money(outcome.totalWin)}${outcome.capped ? ' (5000x cap)' : ''}.`
        : 'No winning cluster this spin.'
    );
    if (outcome.totalWin > 0) {
      sound.play('win-rollup-tick', { volume: 0.5 });
      const target = this.stageEl ?? this.host;
      if (target) {
        vfx.floatingText(target, `+${money(outcome.totalWin)}`, {
          color: '#ffc94a',
          size: 30
        });
      }
    }
    await this.wait(this.dur(320));
  }

  private async popWinners(
    wonCells: ReadonlyArray<{ col: number; row: number }>,
    token: number
  ): Promise<void> {
    const els = wonCells
      .map((pos) => this.cellMap.get(`${pos.col}:${pos.row}`))
      .filter((el): el is HTMLElement => Boolean(el));
    if (prefersReducedMotion()) {
      await this.wait(60);
      return;
    }
    els.forEach((el) => {
      gsap.killTweensOf(el);
      gsap.to(el, { scale: 1.08, duration: this.dur(140) / 1000, ease: 'power2.out' });
    });
    await this.wait(this.dur(140));
    if (token !== this.token) return;
    await Promise.all(
      els.map(
        (el) =>
          new Promise<void>((resolve) => {
            gsap.to(el, {
              scale: 0.2,
              opacity: 0,
              duration: this.dur(180) / 1000,
              ease: 'power2.in',
              onComplete: () => resolve()
            });
          })
      )
    );
  }

  private async dropIn(): Promise<void> {
    if (prefersReducedMotion()) {
      await this.wait(60);
      return;
    }
    const els = Array.from(this.cellMap.values());
    els.forEach((el, index) => {
      gsap.fromTo(
        el,
        { y: -26, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: this.dur(280) / 1000,
          delay: Math.min(0.18, (index % TUMBLE_COLS) * 0.012),
          ease: 'power3.out',
          clearProps: 'transform'
        }
      );
    });
    await this.wait(this.dur(280) + 60);
  }

  private async lightningStrike(orbSum: number, displayWin: number, token: number): Promise<void> {
    sound.play('lightning-orb-strike', { volume: 0.85 });
    if (this.boltEl) {
      this.boltEl.hidden = false;
      this.boltEl.classList.add('is-active');
    }
    if (!prefersReducedMotion()) {
      const cabinet = this.stageEl?.querySelector('.fc-cabinet') as HTMLElement | null;
      if (cabinet) {
        const tl = gsap.timeline();
        for (let i = 0; i < 3; i++) {
          tl.to(cabinet, { x: 4, duration: 0.05 })
            .to(cabinet, { x: -4, duration: 0.05 });
        }
        tl.to(cabinet, { x: 0, duration: 0.05, clearProps: 'transform' });
      }
      await this.wait(this.dur(180 + 260 + 100 + 320));
    } else {
      await this.wait(80);
    }
    if (token !== this.token) return;
    if (this.boltEl) {
      this.boltEl.classList.remove('is-active');
      this.boltEl.hidden = true;
    }
    const target = this.stageEl ?? this.host;
    if (target) {
      vfx.floatingText(target, `x${orbSum} MULTIPLIER`, { color: '#62eeff', size: 30 });
    }
    this.setWinText(displayWin);
  }

  private async scatterTease(count: number, token: number): Promise<void> {
    sound.play('scatter-tease-riser', { volume: 0.7 });
    if (this.spotlightEl) this.spotlightEl.hidden = false;
    if (this.scatterEl) this.scatterEl.textContent = `SC ${count}`;
    await this.wait(this.dur(500));
    if (token !== this.token) return;
    if (this.spotlightEl) this.spotlightEl.hidden = true;
  }

  private async presentFreeSpins(outcome: TumbleOutcome, token: number): Promise<void> {
    sound.play('slot-bonus-loop', { loop: true, volume: 0.4 });
    if (this.fsBanner) this.fsBanner.hidden = false;
    if (this.crestEl) this.crestEl.hidden = false;
    if (this.gmultEl) this.gmultEl.textContent = '0x';
    this.setStatus(`FREE SPINS triggered. ${outcome.freeSpins.length} simulated spins.`);

    for (let i = 0; i < outcome.freeSpins.length; i++) {
      if (token !== this.token) return;
      const fs = outcome.freeSpins[i];
      if (this.fsLeftEl) this.fsLeftEl.textContent = String(outcome.freeSpins.length - i);
      if (this.gmultEl) this.gmultEl.textContent = `${fs.globalMultiplierBefore}x`;
      this.renderTumbleGrid(fs.chain.finalGrid);
      this.setWinText(fs.win);
      const label = this.stageEl?.querySelector('.fc-cabinet__marquee span') as HTMLElement | null;
      if (label) label.textContent = `FREE SPIN ${fs.index}`;
      if (fs.win > 0) sound.play('win-rollup-tick', { volume: 0.4, playbackRate: 1.2 });
      await this.wait(this.dur(fs.chain.steps.length > 0 ? 620 : 420));
      if (token !== this.token) return;
      if (this.gmultEl) this.gmultEl.textContent = `${fs.globalMultiplierAfter}x`;
    }

    if (this.fsBanner) this.fsBanner.hidden = true;
    sound.stop('slot-bonus-loop');
    const label = this.stageEl?.querySelector('.fc-cabinet__marquee span') as HTMLElement | null;
    if (label) label.textContent = 'OLYMPUS TUMBLE';
  }

  // ------------------------------------------------------------------ rush

  private async presentRush(outcome: RushOutcome, token: number): Promise<void> {
    if (outcome.respin.active) {
      this.setStatus('TIGER RESPIN. Locked symbols hold while the rest respin.');
      for (let i = 0; i < outcome.respin.stages.length; i++) {
        if (token !== this.token) return;
        this.renderRushGrid(outcome.respin.stages[i], outcome.respin.lockedCells);
        sound.play('reel-stop-thud', { volume: 0.45, playbackRate: 1.1 + i * 0.05 });
        await this.wait(this.dur(300));
      }
      if (token !== this.token) return;
      this.setStatus(`Respin locked ${outcome.respin.lockedCells.length} of 9 cells.`);
    }

    this.renderRushGrid(outcome.cells, outcome.respin.lockedCells);
    this.setStatus('Reels stopped. Evaluating lines.');
    sound.play('reel-stop-thud', { volume: 0.7 });
    await this.wait(this.dur(180));
    if (token !== this.token) return;

    if (outcome.winningLines.length > 0) {
      outcome.winningLines.forEach((line) => {
        (RUSH_LINES[line] ?? []).forEach((index) => {
          this.cellMap.get(String(index))?.classList.add('is-win');
        });
      });
      sound.play('tumble-shatter', { volume: 0.65 });
      await this.wait(this.dur(220));
      if (token !== this.token) return;
    }

    if (outcome.fullBoard) {
      const mult = outcome.fullBoardMultiplier;
      if (this.fullBoardEl) {
        this.fullBoardEl.hidden = false;
        this.fullBoardEl.textContent = `${mult}X FULL BOARD!`;
        if (!prefersReducedMotion()) {
          gsap.fromTo(
            this.fullBoardEl,
            { scale: 2.1, opacity: 0, rotate: -8 },
            { scale: 1, opacity: 1, rotate: -3, duration: 0.32, ease: 'back.out(2)' }
          );
        }
      }
      sound.play('big-win-fanfare', { volume: 0.8 });
      const shakeTarget = this.stageEl ?? this.host;
      if (shakeTarget) vfx.shake(shakeTarget, 'medium');
      await this.wait(this.dur(620));
      if (token !== this.token) return;
    }

    this.setWinText(outcome.totalWin);
    this.setStatus(
      outcome.totalWin > 0
        ? `Line win ${money(outcome.totalWin)}${outcome.fullBoard ? ' with the 10x full board slam' : ''}.`
        : 'No winning line this spin.'
    );
    if (outcome.totalWin > 0) {
      const target = this.stageEl ?? this.host;
      if (target) {
        vfx.floatingText(target, `+${money(outcome.totalWin)}`, {
          color: '#37e779',
          size: 28
        });
      }
    }
    await this.wait(this.dur(280));
  }
}
