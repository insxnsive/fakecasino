import './style.css';
import { assets } from './core/assets';
import { godMode } from './core/godmode';
import { createRng } from './core/rng';
import { sound } from './core/sound';
import type { GameId, GameModule, GodModeCommand, LuckMode } from './core/types';
import { wallet } from './core/wallet';
import { crashGame } from './games/crash';
import { plinkoGame } from './games/plinko';
import { slotsGame } from './games/slots';

const GAMES: Record<GameId, GameModule> = {
  slots: slotsGame,
  plinko: plinkoGame,
  crash: crashGame
};

/** Seeded stream for shell-side cosmetics such as the bailout wheel. */
const shellRng = createRng('shell');

const GAME_LABEL: Record<GameId, string> = {
  slots: 'Gates of Fortune',
  plinko: 'Neon Pachinko Fever',
  crash: 'AstroCrash'
};

const FORCE_BUTTONS: Array<{ cmd: GodModeCommand; label: string }> = [
  { cmd: 'slot_freespins', label: 'Force Slot Free Spins' },
  { cmd: 'slot_500x_orb', label: 'Drop 500x Lightning Orb' },
  { cmd: 'plinko_1000x', label: 'Force 1000x Plinko Edge' },
  { cmd: 'crash_100x', label: 'Force 100x+ AstroCrash' }
];

const TICKER_HITS: Array<{ name: string; mult: string; amount: string; game: GameId }> = [
  { name: 'Simulated_Tiger88', mult: '500.00x', amount: 'F$25,000.00', game: 'slots' },
  { name: 'Simulated_ZeusFan', mult: '41.20x', amount: 'F$2,060.00', game: 'slots' },
  { name: 'Simulated_PegPirate', mult: '120.00x', amount: 'F$6,000.00', game: 'plinko' },
  { name: 'Simulated_AstroAce', mult: '18.40x', amount: 'F$1,840.00', game: 'crash' },
  { name: 'Simulated_JadeCat', mult: '10.00x', amount: 'F$500.00', game: 'slots' },
  { name: 'Simulated_TurboTuna', mult: '76.50x', amount: 'F$3,825.00', game: 'plinko' },
  { name: 'Simulated_LunaLoop', mult: '9.70x', amount: 'F$970.00', game: 'crash' },
  { name: 'Simulated_CrownKid', mult: '250.00x', amount: 'F$12,500.00', game: 'slots' }
];

let activeGameId: GameId = 'slots';
let loanAutoShown = false;
let lastFocused: HTMLElement | null = null;

function money(value: number): string {
  return `F$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function tickerMarkup(): string {
  const items = TICKER_HITS.map(
    (hit) =>
      `<button type="button" class="fc-ticker__item" data-game="${hit.game}">
        <b>${hit.name}</b> hit <b class="gold-number">${hit.mult}</b> (${hit.amount}) on ${GAME_LABEL[hit.game]}
      </button>`
  ).join('');
  return `${items}${items}`;
}

function bootstrap(): void {
  const app = document.getElementById('app');
  if (!app) return;

  void assets.loadManifest();

  app.innerHTML = `
    <div class="fc-shell">
      <header class="fc-header">
        <div class="fc-header__brand">
          <span class="fc-header__wordmark">NEON MIRAGE</span>
          <span class="fc-header__tag">FORTUNE OVERDRIVE</span>
        </div>
        <span class="fc-pill fc-pill--play">PLAY MONEY ONLY</span>
        <span class="fc-chip fc-chip--rigged" data-rigged hidden>RIGGED</span>
        <div class="fc-header__wallet">
          <div class="fc-wallet">
            <span class="fc-wallet__label">BALANCE</span>
            <b class="hud-number gold-number" data-balance>F$0.00</b>
          </div>
          <div class="fc-pnl" data-pnl>+F$0.00</div>
          <div class="fc-vip" data-vip>Bronze Tourist</div>
        </div>
        <div class="fc-header__actions">
          <button type="button" class="fc-btn fc-btn--gold" data-loan>FAKE LOAN</button>
          <button type="button" class="fc-btn" data-mute aria-pressed="false">SFX ON</button>
          <label class="fc-volume">
            <span>VOLUME</span>
            <input type="range" min="0" max="1" step="0.05" value="0.7" data-volume />
          </label>
          <button type="button" class="fc-btn" data-motion aria-pressed="false">MOTION: FULL</button>
          <button type="button" class="fc-btn fc-btn--cyan" data-drawer-open>GOD MODE</button>
        </div>
      </header>

      <div class="fc-ticker" data-ticker>
        <span class="fc-ticker__badge">SIMULATED WINS</span>
        <div class="fc-ticker__viewport">
          <div class="fc-ticker__track" data-ticker-track>${tickerMarkup()}</div>
        </div>
        <button type="button" class="fc-ticker__pause" data-ticker-pause aria-pressed="false">PAUSE</button>
      </div>

      <div class="fc-main">
        <nav class="fc-tabs" aria-label="Games">
          <button type="button" class="fc-tab is-active" data-nav="slots">Gates of Fortune</button>
          <button type="button" class="fc-tab" data-nav="plinko">Neon Pachinko Fever</button>
          <button type="button" class="fc-tab" data-nav="crash">AstroCrash</button>
          <button type="button" class="fc-tab fc-tab--lobby" data-lobby-toggle aria-expanded="true" aria-controls="fc-lobby">LOBBY</button>
        </nav>

        <section class="fc-lobby" id="fc-lobby" aria-label="Lobby">
          <article class="fc-lobby-card fc-lobby-card--gold">
            <img src="${assets.getUrl('mascot-zeus')}" data-fallback="mascot-zeus" alt="Zeus mascot for Gates of Fortune" />
            <h2>Gates of Fortune</h2>
            <p>6x5 Olympus Tumble and 3x3 Fortune Rush Turbo.</p>
            <button type="button" class="arcade-primary fc-lobby-card__play" data-play="slots">PLAY</button>
          </article>
          <article class="fc-lobby-card fc-lobby-card--magenta">
            <img src="${assets.getUrl('prop-plinko-ball')}" data-fallback="prop-plinko-ball" alt="Plinko ball for Neon Pachinko Fever" />
            <h2>Neon Pachinko Fever</h2>
            <p>Multi-ball peg pyramid with a rainbow fever gate.</p>
            <button type="button" class="arcade-primary fc-lobby-card__play" data-play="plinko">PLAY</button>
          </article>
          <article class="fc-lobby-card fc-lobby-card--violet">
            <img src="${assets.getUrl('mascot-spaceman')}" data-fallback="mascot-spaceman" alt="Spaceman for AstroCrash" />
            <h2>AstroCrash</h2>
            <p>Rocket multiplier with dual bet panels and 50% cashout.</p>
            <button type="button" class="arcade-primary fc-lobby-card__play" data-play="crash">PLAY</button>
          </article>
        </section>

        <main class="fc-stage" id="fc-stage" aria-live="off"></main>
      </div>

      <footer class="fc-footer">
        <span>SIMULATED PLAY ONLY. NO REAL MONEY, DEPOSITS, PRIZES OR DEBTS.</span>
        <span>LOCAL BUILD. ALL WINS AND LOSSES ARE FAKE.</span>
      </footer>
    </div>

    <div class="fc-modal" data-loan-modal hidden>
      <div class="fc-modal__card" role="dialog" aria-modal="true" aria-labelledby="fc-loan-title">
        <button type="button" class="fc-modal__close" data-loan-close aria-label="Close fake loan dialog">X</button>
        <div class="fc-modal__head">
          <img class="fc-modal__mascot" src="${assets.getUrl('mascot-loanshark')}" data-fallback="mascot-loanshark" alt="Loan Shark mascot" />
          <div>
            <p class="fc-eyebrow">FAKE LOAN / NO REAL DEBT</p>
            <h2 id="fc-loan-title">MIDNIGHT LOAN SHARK</h2>
            <p class="fc-modal__copy">The shark only deals in F$. Nothing here is real credit and nothing is ever repaid from a real account.</p>
          </div>
        </div>
        <p class="fc-debt">FAKE DEBT: <b class="hud-number" data-debt>F$0.00</b></p>
        <div class="fc-loan-options">
          <button type="button" class="fc-loan-option" data-bailout="10000">
            <span class="fc-loan-option__title">Borrow F$10,000</span>
            <span class="fc-loan-option__meta">9,000% FAKE APR. Fictional and unenforceable.</span>
          </button>
          <button type="button" class="fc-loan-option" data-bailout="25000">
            <span class="fc-loan-option__title">Pawn Virtual Chronograph</span>
            <span class="fc-loan-option__meta">+F$25,000 fake value. The watch does not exist.</span>
          </button>
          <button type="button" class="fc-loan-option" data-wheel>
            <span class="fc-loan-option__title">Spin the Whale Bailout Wheel</span>
            <span class="fc-loan-option__meta">+F$5,000 to F$100,000 in fake F$.</span>
          </button>
        </div>
        <p class="fc-fineprint">Bailouts add fake balance and a fake debt counter. There is no repayment, interest, or collection.</p>
      </div>
    </div>

    <div class="fc-modal" data-drawer hidden>
      <div class="fc-drawer" role="dialog" aria-modal="true" aria-labelledby="fc-drawer-title">
        <header class="fc-drawer__head">
          <h2 id="fc-drawer-title">SIMULATION CONTROLS</h2>
          <button type="button" class="fc-btn" data-drawer-close aria-label="Close simulation controls">CLOSE</button>
        </header>
        <p class="fc-drawer__current">CURRENT PRESET: <b data-current-preset>Normal Casino Math</b></p>
        <fieldset class="fc-presets">
          <legend>LUCK PRESET</legend>
          <label><input type="radio" name="fc-luck" value="normal" checked /> Normal Casino Math (about 97% RTP)</label>
          <label><input type="radio" name="fc-luck" value="streamer" /> Streamer Sponsor Luck (about 135-150% RTP)</label>
          <label><input type="radio" name="fc-luck" value="pain" /> House Always Wins (about 60-70% RTP)</label>
        </fieldset>
        <h3 class="fc-drawer__sub">FORCE EVENT</h3>
        <div class="fc-force">
          ${FORCE_BUTTONS.map(
            (item) => `<button type="button" class="fc-force__btn" data-force="${item.cmd}">${item.label}</button>`
          ).join('')}
        </div>
        <p class="fc-drawer__armed" data-armed-status>No forced outcomes armed.</p>
        <p class="fc-fineprint">RIGGED stays visible while a non-normal preset or a forced outcome is active. RTP labels are design targets, not live measurements.</p>
      </div>
    </div>
  `;

  const q = <T extends HTMLElement>(selector: string): T => app.querySelector(selector) as T;

  const bindFallbacks = (root: HTMLElement) => {
    root.querySelectorAll<HTMLImageElement>('img[data-fallback]').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          const id = img.dataset.fallback ?? '';
          if (id) img.src = assets.getFallbackUrl(id);
        },
        { once: true }
      );
    });
  };
  bindFallbacks(app);

  const balanceEl = q<HTMLElement>('[data-balance]');
  const pnlEl = q<HTMLElement>('[data-pnl]');
  const vipEl = q<HTMLElement>('[data-vip]');
  const riggedEl = q<HTMLElement>('[data-rigged]');
  const muteEl = q<HTMLButtonElement>('[data-mute]');
  const volumeEl = q<HTMLInputElement>('[data-volume]');
  const motionEl = q<HTMLButtonElement>('[data-motion]');
  const stageEl = q<HTMLElement>('#fc-stage');
  const tabsEl = q<HTMLElement>('.fc-tabs');
  const lobbyEl = q<HTMLElement>('#fc-lobby');
  const lobbyToggle = q<HTMLButtonElement>('[data-lobby-toggle]');
  const ticker = q<HTMLElement>('[data-ticker]');
  const tickerTrack = q<HTMLElement>('[data-ticker-track]');
  const tickerPause = q<HTMLButtonElement>('[data-ticker-pause]');
  const loanModal = q<HTMLElement>('[data-loan-modal]');
  const drawer = q<HTMLElement>('[data-drawer]');
  const presetLabel = q<HTMLElement>('[data-current-preset]');
  const armedStatus = q<HTMLElement>('[data-armed-status]');

  // ---------------------------------------------------------------- wallet

  wallet.subscribe((state) => {
    balanceEl.textContent = money(state.balance);
    const pnl = state.netPnL;
    pnlEl.textContent = `${pnl >= 0 ? '+' : '-'}${money(Math.abs(pnl))}`;
    pnlEl.classList.toggle('is-negative', pnl < 0);
    vipEl.textContent = state.vipRank;
    q<HTMLElement>('[data-debt]').textContent = money(state.debtToShark);

    if (state.balance < 1 && !loanAutoShown && loanModal.hidden) {
      loanAutoShown = true;
      openLoan();
    }
    if (state.balance >= 1) loanAutoShown = false;

    const rigged = state.luckMode !== 'normal' || godMode.anyArmed();
    riggedEl.hidden = !rigged;

    app.querySelectorAll<HTMLInputElement>('input[name="fc-luck"]').forEach((input) => {
      input.checked = input.value === state.luckMode;
    });
    presetLabel.textContent =
      state.luckMode === 'normal'
        ? 'Normal Casino Math'
        : state.luckMode === 'streamer'
          ? 'Streamer Sponsor Luck'
          : 'House Always Wins';
  });

  godMode.subscribe((armed) => {
    const rigged = wallet.getState().luckMode !== 'normal' || armed.size > 0;
    riggedEl.hidden = !rigged;
    app.querySelectorAll<HTMLButtonElement>('[data-force]').forEach((btn) => {
      const cmd = btn.getAttribute('data-force') as GodModeCommand | null;
      const isArmed = cmd ? armed.has(cmd) : false;
      btn.classList.toggle('is-armed', isArmed);
      btn.setAttribute('aria-pressed', isArmed ? 'true' : 'false');
    });
    armedStatus.textContent =
      armed.size > 0 ? `ARMED: ${Array.from(armed).join(', ')}. Fires on the next bet in that game.` : 'No forced outcomes armed.';
  });

  // ----------------------------------------------------------------- sound

  muteEl.addEventListener('click', () => {
    sound.unlock();
    const next = !sound.isMuted();
    sound.setMuted(next);
    muteEl.textContent = next ? 'SFX OFF' : 'SFX ON';
    muteEl.setAttribute('aria-pressed', next ? 'true' : 'false');
  });

  volumeEl.addEventListener('input', () => {
    sound.unlock();
    sound.setVolume(Number(volumeEl.value));
  });

  // ---------------------------------------------------------------- motion

  const setMotion = (reduced: boolean) => {
    document.body.classList.toggle('fc-reduced-motion', reduced);
    motionEl.textContent = reduced ? 'MOTION: REDUCED' : 'MOTION: FULL';
    motionEl.setAttribute('aria-pressed', reduced ? 'true' : 'false');
  };
  motionEl.addEventListener('click', () => {
    setMotion(!document.body.classList.contains('fc-reduced-motion'));
  });
  setMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------------------------------------------------------------- ticker

  let tickerPaused = false;
  const sizeTicker = () => {
    const half = tickerTrack.scrollWidth / 2;
    if (half > 0) tickerTrack.style.animationDuration = `${half / 25}s`;
  };
  requestAnimationFrame(sizeTicker);

  tickerPause.addEventListener('click', () => {
    tickerPaused = !tickerPaused;
    ticker.classList.toggle('is-paused', tickerPaused);
    tickerPause.textContent = tickerPaused ? 'RESUME' : 'PAUSE';
    tickerPause.setAttribute('aria-pressed', tickerPaused ? 'true' : 'false');
  });

  tickerTrack.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-game]');
    if (!target) return;
    const id = target.getAttribute('data-game') as GameId | null;
    if (id) switchGame(id);
  });

  // ------------------------------------------------------------------ tabs

  const switchGame = (nextId: GameId) => {
    if (!GAMES[nextId] || nextId === activeGameId) return;
    GAMES[activeGameId].unmount();
    activeGameId = nextId;
    app.querySelectorAll<HTMLElement>('[data-nav]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-nav') === nextId);
    });
    sound.unlock();
    GAMES[nextId].mount(stageEl);
  };

  tabsEl.addEventListener('click', (event) => {
    const nav = (event.target as HTMLElement).closest<HTMLElement>('[data-nav]');
    if (nav) {
      const id = nav.getAttribute('data-nav') as GameId | null;
      if (id) switchGame(id);
    }
  });

  app.querySelectorAll<HTMLElement>('[data-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-play') as GameId | null;
      if (id) switchGame(id);
    });
  });

  if (window.innerWidth < 768) {
    lobbyEl.hidden = true;
    lobbyToggle.setAttribute('aria-expanded', 'false');
  }

  lobbyToggle.addEventListener('click', () => {
    const open = lobbyEl.hidden;
    lobbyEl.hidden = !open;
    lobbyToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // ----------------------------------------------------------- loan dialog

  const openLoan = () => {
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    loanModal.hidden = false;
    q<HTMLButtonElement>('[data-loan-close]').focus({ preventScroll: true });
  };

  const closeLoan = () => {
    loanModal.hidden = true;
    lastFocused?.focus({ preventScroll: true });
  };

  q<HTMLButtonElement>('[data-loan]').addEventListener('click', openLoan);
  q<HTMLButtonElement>('[data-loan-close]').addEventListener('click', closeLoan);
  loanModal.addEventListener('click', (event) => {
    if (event.target === loanModal) closeLoan();
  });

  loanModal.querySelectorAll<HTMLButtonElement>('[data-bailout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const amount = Number(btn.getAttribute('data-bailout') ?? '0');
      if (!Number.isFinite(amount) || amount <= 0) return;
      wallet.takeLoanSharkBailout(amount, btn.querySelector('.fc-loan-option__title')?.textContent ?? 'Fake bailout');
      closeLoan();
      toast(`Fake bailout added ${money(amount)}. No real debt.`);
    });
  });

  q<HTMLButtonElement>('[data-wheel]').addEventListener('click', () => {
    const steps = Math.floor(shellRng.next() * 20);
    const amount = 5000 + steps * 5000;
    wallet.takeLoanSharkBailout(amount, 'Whale Bailout Wheel');
    closeLoan();
    toast(`Whale wheel landed on ${money(amount)}. Fake F$ only.`);
  });

  // --------------------------------------------------------------- drawer

  const openDrawer = () => {
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    drawer.hidden = false;
    q<HTMLButtonElement>('[data-drawer-close]').focus({ preventScroll: true });
  };
  const closeDrawer = () => {
    drawer.hidden = true;
    lastFocused?.focus({ preventScroll: true });
  };
  q<HTMLButtonElement>('[data-drawer-open]').addEventListener('click', openDrawer);
  q<HTMLButtonElement>('[data-drawer-close]').addEventListener('click', closeDrawer);
  drawer.addEventListener('click', (event) => {
    if (event.target === drawer) closeDrawer();
  });

  drawer.querySelectorAll<HTMLInputElement>('input[name="fc-luck"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      wallet.setLuckMode(input.value as LuckMode);
      toast(`Luck preset set to ${input.value}. RIGGED label is visible when not normal.`);
    });
  });

  drawer.querySelectorAll<HTMLButtonElement>('[data-force]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cmd = btn.getAttribute('data-force') as GodModeCommand | null;
      if (!cmd) return;
      godMode.arm(cmd);
      GAMES[activeGameId].triggerGodMode?.(cmd);
      toast(`Forced outcome armed: ${cmd}. Fires on this game's next bet.`);
    });
  });

  // --------------------------------------------------------- focus + keys

  const trapFocus = (container: HTMLElement, event: KeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const focusables = Array.from(
      container.querySelectorAll<HTMLElement>('button, input, select, [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!loanModal.hidden) {
      closeLoan();
      return;
    }
    if (!drawer.hidden) closeDrawer();
  });

  document.addEventListener('keydown', (event) => {
    if (!loanModal.hidden) trapFocus(loanModal, event);
    else if (!drawer.hidden) trapFocus(drawer, event);
  });

  // Cross-component request from the game view when a bet is unaffordable.
  window.addEventListener('fc:open-loan', openLoan);

  // ---------------------------------------------------------------- toast

  const toast = (text: string): void => {
    const existing = document.querySelector('.fc-toast');
    existing?.remove();
    const el = document.createElement('div');
    el.className = 'fc-toast';
    el.setAttribute('role', 'status');
    el.textContent = text;
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 3200);
  };

  // -------------------------------------------------------------- preload

  const primeAudio = () => {
    sound.unlock();
    void sound.preload([
      'reel-spin-whoosh',
      'reel-stop-thud',
      'tumble-shatter',
      'lightning-orb-strike',
      'scatter-tease-riser',
      'big-win-fanfare',
      'win-rollup-tick',
      'slot-bonus-loop',
      'coin-fountain-loop'
    ]);
    window.removeEventListener('pointerdown', primeAudio);
    window.removeEventListener('keydown', primeAudio);
  };
  window.addEventListener('pointerdown', primeAudio);
  window.addEventListener('keydown', primeAudio);

  GAMES[activeGameId].mount(stageEl);
}

bootstrap();
