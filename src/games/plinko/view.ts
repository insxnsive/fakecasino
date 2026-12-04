import { assets } from '../../core/assets';
import { godMode } from '../../core/godmode';
import { createRng } from '../../core/rng';
import { sound } from '../../core/sound';
import type { GodModeCommand } from '../../core/types';
import { prefersReducedMotion, vfx } from '../../core/vfx';
import { getWinTier, wallet } from '../../core/wallet';
import {
  boardGeometry,
  bucketTopY,
  bucketX,
  gateRow,
  gateX,
  gateY,
  lastContactIndex,
  resolveBallDrop,
  sampleBallPosition,
  tableFor,
  type FeverState,
  type PlinkoBallPath,
  type PlinkoEdge,
  type PlinkoRisk,
  type PlinkoRows
} from './engine';

const STYLE_ID = 'plk-styles';
const MAX_BALLS = 60;
const BET_LADDER = [1, 5, 10, 25, 50, 100, 250, 500];

const rng = createRng('plinko');

const STYLES = `
.plk-cabinet {
  --plk-gold: var(--imperial-gold, #ffc94a);
  --plk-gold-deep: var(--gold-deep, #7c3406);
  --plk-magenta: var(--plinko-magenta, #ff38b8);
  --plk-cyan: var(--electric-cyan, #62eeff);
  --plk-emerald: var(--jackpot-emerald, #37e779);
  --plk-plum: #2a0b33;
  --plk-floor: #120a1c;
  --plk-text: #fff9ee;
  --plk-muted: #d3cbdb;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 100%;
  padding: 12px;
  border-radius: 20px;
  border: 2px solid #e9a72c;
  background:
    radial-gradient(circle at 50% 12%, #45165f 0%, #2a0b33 42%, #160a22 72%, #0c0613 100%);
  box-shadow:
    inset 0 2px 0 #fff0a0,
    inset 0 -3px 0 #7a3a08,
    0 0 0 2px #a95a0b,
    0 14px 32px rgba(0, 0, 0, 0.6);
  color: var(--plk-text);
}
.plk-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 4px;
}
.plk-title {
  margin: 0;
  font-size: clamp(1.15rem, 2.2vw, 1.75rem);
  font-weight: 900;
  letter-spacing: 0.08em;
  line-height: 1.1;
  color: var(--plk-gold);
  text-shadow: 0 1px 0 #fff1a0, 0 2px 0 #b95e08, 0 3px 0 #713005, 0 8px 16px rgba(0, 0, 0, 0.8);
}
.plk-title span { color: var(--plk-magenta); }
.plk-head-badges { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.plk-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.07);
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.07em;
  color: var(--plk-muted);
}
.plk-tag--money { border-color: var(--plk-gold); color: var(--plk-gold); background: rgba(255, 201, 74, 0.12); }
.plk-tag--rigged { display: none; border-color: #ff8a63; color: #ffcf9e; background: rgba(255, 73, 59, 0.22); }
.plk-tag--rigged.is-on { display: inline-flex; }
.plk-tag--fever { display: none; border-color: var(--plk-magenta); color: #ffd7f2; background: rgba(255, 56, 184, 0.25); }
.plk-tag--fever.is-on { display: inline-flex; }
.plk-body {
  display: grid;
  grid-template-columns: 214px minmax(0, 1fr);
  gap: 12px;
  min-height: 0;
  flex: 1;
}
.plk-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.plk-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid rgba(255, 56, 184, 0.28);
  background: rgba(20, 8, 30, 0.72);
}
.plk-label {
  font-size: 0.64rem;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #e6b8ff;
  text-transform: uppercase;
}
.plk-chips { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.plk-chip,
.plk-seg button {
  min-height: 44px;
  min-width: 44px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: #241031;
  color: var(--plk-text);
  font: 800 0.78rem/1 Inter, system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.plk-chip:hover,
.plk-seg button:hover { border-color: var(--plk-gold); color: var(--plk-gold); }
.plk-chip.is-on,
.plk-seg button.is-on {
  border-color: var(--plk-gold);
  color: #16100b;
  background: linear-gradient(180deg, #fff4ad, #ffc94a 55%, #d9790b);
  box-shadow: 0 0 12px rgba(255, 201, 74, 0.4);
}
.plk-seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
.plk-drop {
  min-height: 58px;
  width: 100%;
  border-radius: 12px;
  border: 1px solid #9dffbd;
  color: #0b2417;
  background: linear-gradient(180deg, #8bffb5 0%, #37e779 45%, #0f9a52 100%);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.65),
    inset 0 -4px 0 rgba(0, 55, 24, 0.55),
    0 4px 0 #075227,
    0 8px 18px rgba(0, 0, 0, 0.5);
  font: 900 1rem/1.05 Inter, system-ui, sans-serif;
  letter-spacing: 0.05em;
  cursor: pointer;
}
.plk-drop small { display: block; margin-top: 3px; font-size: 0.72rem; font-weight: 800; letter-spacing: 0.02em; }
.plk-drop:active:not(:disabled) { transform: translateY(3px); box-shadow: inset 0 3px 8px rgba(0, 0, 0, 0.4), 0 1px 0 #075227; }
.plk-drop:disabled { filter: grayscale(0.7) brightness(0.65); cursor: not-allowed; }
.plk-hint { margin: 0; font-size: 0.66rem; line-height: 1.35; color: #c9b6dc; }
.plk-hint b { color: var(--plk-cyan); }
.plk-toggle {
  min-height: 44px;
  border-radius: 8px;
  border: 1px solid rgba(98, 238, 255, 0.4);
  background: rgba(98, 238, 255, 0.08);
  color: #bff8ff;
  font: 800 0.7rem/1.2 Inter, system-ui, sans-serif;
  letter-spacing: 0.05em;
  cursor: pointer;
}
.plk-toggle.is-on { background: rgba(98, 238, 255, 0.22); border-color: var(--plk-cyan); color: #ffffff; }
.plk-flight {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #c9b6dc;
}
.plk-flight strong { font-size: 1rem; color: var(--plk-cyan); font-variant-numeric: tabular-nums; }
.plk-fever-panel {
  display: none;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid var(--plk-magenta);
  background: linear-gradient(145deg, rgba(255, 56, 184, 0.24), rgba(50, 17, 67, 0.9));
  box-shadow: 0 0 18px rgba(255, 56, 184, 0.35);
}
.plk-fever-panel.is-on { display: flex; }
.plk-fever-timer { font-size: 1.5rem; font-weight: 900; line-height: 1; color: #fff2a1; font-variant-numeric: tabular-nums; }
.plk-fever-count { font-size: 0.68rem; font-weight: 800; letter-spacing: 0.06em; color: #ffd7f2; }
.plk-history { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; max-height: 150px; overflow: auto; }
.plk-history li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.05);
  font-size: 0.68rem;
  font-weight: 700;
  color: #d9cbe8;
}
.plk-history b { font-variant-numeric: tabular-nums; color: var(--plk-gold); }
.plk-history li.is-big b { color: #ff9ede; }
.plk-history .plk-empty { color: #a896b9; font-weight: 600; justify-content: center; }
.plk-stage-wrap { min-width: 0; min-height: 0; }
.plk-stage {
  position: relative;
  height: clamp(480px, 66vh, 760px);
  border-radius: 16px;
  border: 1px solid rgba(255, 56, 184, 0.5);
  background:
    radial-gradient(circle at 50% 8%, rgba(255, 56, 184, 0.18), transparent 55%),
    radial-gradient(circle at 50% 100%, rgba(255, 201, 74, 0.1), transparent 60%),
    #170a23;
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.75), 0 0 22px rgba(255, 56, 184, 0.18);
  overflow: hidden;
  isolation: isolate;
}
.plk-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.plk-fever-band {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  transition: opacity 300ms ease;
  box-shadow:
    inset 0 0 0 3px #ff38b8,
    inset 0 0 26px rgba(255, 56, 184, 0.55),
    inset 0 0 64px rgba(255, 201, 74, 0.18);
  animation: plk-hue 6s linear infinite;
}
.plk-fever-band.is-on { opacity: 0.9; }
@keyframes plk-hue { to { filter: hue-rotate(360deg); } }
.plk-fever-crest {
  position: absolute;
  top: 10px;
  right: 12px;
  display: none;
  width: 96px;
  padding: 6px;
  border-radius: 14px;
  text-align: center;
  background: rgba(18, 8, 26, 0.72);
  border: 1px solid var(--plk-magenta);
  box-shadow: 0 0 20px rgba(255, 56, 184, 0.4);
  pointer-events: none;
}
.plk-fever-crest.is-on { display: block; }
.plk-fever-crest img { display: block; width: 64px; height: 64px; margin: 0 auto 2px; object-fit: contain; }
.plk-fever-crest span { display: block; font-size: 0.62rem; font-weight: 900; letter-spacing: 0.08em; color: #ffd7f2; }
.plk-fever-crest b { display: block; font-size: 1.05rem; color: #fff2a1; font-variant-numeric: tabular-nums; }
.plk-armed {
  position: absolute;
  left: 50%;
  top: 8px;
  transform: translateX(-50%);
  display: none;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid #ffcf6b;
  background: rgba(124, 52, 6, 0.85);
  color: #fff2a1;
  font-size: 0.68rem;
  font-weight: 900;
  letter-spacing: 0.1em;
  white-space: nowrap;
  pointer-events: none;
}
.plk-armed.is-on { display: block; animation: plk-pulse 1.1s ease-in-out infinite; }
@keyframes plk-pulse { 50% { box-shadow: 0 0 18px rgba(255, 201, 74, 0.8); } }
.plk-toast {
  position: absolute;
  left: 50%;
  top: 46px;
  bottom: auto;
  transform: translate(-50%, -8px);
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--plk-gold);
  background: rgba(24, 10, 34, 0.92);
  color: var(--plk-gold);
  font-size: 0.8rem;
  font-weight: 900;
  letter-spacing: 0.04em;
  pointer-events: none;
  opacity: 0;
  transition: opacity 160ms ease, transform 160ms ease;
}
.plk-toast.is-on { opacity: 1; transform: translate(-50%, 0); }
.plk-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 900px) {
  .plk-body { grid-template-columns: 1fr; }
  .plk-controls { display: grid; grid-template-columns: 1fr 1fr; align-items: start; }
  .plk-history { max-height: 108px; }
}
@media (prefers-reduced-motion: reduce) {
  .plk-fever-band { animation: none; }
  .plk-armed.is-on { animation: none; }
}
`;

interface LiveBall {
  path: PlinkoBallPath;
  free: boolean;
  settled: boolean;
  crossed: number;
  gateFired: boolean;
  clankShown: boolean;
}

interface Ring {
  x: number;
  y: number;
  start: number;
}

interface Clank {
  x: number;
  y: number;
  start: number;
}

interface BucketPop {
  start: number;
}

let dispose: (() => void) | null = null;
let godHandler: ((cmd: GodModeCommand) => void) | null = null;

function formatMoney(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatMult(value: number): string {
  if (value >= 100) return `${Math.round(value)}x`;
  return `${Number(value.toFixed(2))}x`;
}

function ensureStyles(): void {
  if (document.querySelector(`style[data-plinko-styles]`)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.setAttribute('data-plinko-styles', '');
  el.textContent = STYLES;
  document.head.appendChild(el);
}

export function mountPlinko(container: HTMLElement): void {
  unmountPlinko();
  ensureStyles();
  container.innerHTML = `
    <section class="plk-cabinet">
      <header class="plk-head">
        <h2 class="plk-title">NEON PACHINKO <span>FEVER</span></h2>
        <div class="plk-head-badges">
          <span class="plk-tag plk-tag--money">PLAY MONEY ONLY</span>
          <span class="plk-tag plk-tag--rigged" data-rigged>RIGGED</span>
          <span class="plk-tag plk-tag--fever" data-fever-chip>RAINBOW FEVER</span>
        </div>
      </header>
      <div class="plk-body">
        <aside class="plk-controls">
          <div class="plk-group">
            <span class="plk-label">Bet per ball</span>
            <div class="plk-chips" data-bets></div>
          </div>
          <div class="plk-group">
            <span class="plk-label">Rows</span>
            <div class="plk-seg" data-rows></div>
            <span class="plk-label">Risk</span>
            <div class="plk-seg" data-risk></div>
          </div>
          <div>
            <button type="button" class="plk-drop arcade-primary" data-drop>DROP BALL<small data-stake>F$50.00</small></button>
          </div>
          <p class="plk-hint">HOLD <b>DROP BALL</b> to spam 8 per second. <b>SPACE</b> holds too. Cap 60 balls in flight.</p>
          <button type="button" class="plk-toggle" data-auto aria-pressed="false">AUTO DROP: OFF</button>
          <button type="button" class="plk-toggle" data-motion aria-pressed="false">MOTION: ON</button>
          <div class="plk-group">
            <div class="plk-flight"><span>IN FLIGHT</span><strong data-flight>0/60</strong></div>
            <div class="plk-flight"><span>BUCKET</span><strong data-last>--</strong></div>
          </div>
          <div class="plk-fever-panel" data-fever-panel>
            <span class="plk-label">Rainbow Fever</span>
            <span class="plk-fever-timer" data-fever-timer>15.0s</span>
            <span class="plk-fever-count" data-fever-count>FEVER x2: 0/40</span>
          </div>
          <div class="plk-group">
            <span class="plk-label">Recent hits (simulated)</span>
            <ul class="plk-history" data-history><li class="plk-empty">No drops yet</li></ul>
          </div>
        </aside>
        <div class="plk-stage-wrap">
          <div class="plk-stage" data-stage>
            <canvas class="plk-canvas" data-canvas role="img" aria-label="Neon Pachinko Fever board. Pegs, balls and multiplier buckets are drawn on canvas. Live results are listed in Recent hits."></canvas>
            <div class="plk-fever-band" data-fever-band></div>
            <div class="plk-fever-crest" data-fever-crest>
              <img alt="" data-fever-img />
              <span>FEVER</span>
              <b data-fever-crest-timer>15.0s</b>
            </div>
            <div class="plk-armed" data-armed>ARMED: 1000X EDGE BALL</div>
            <div class="plk-toast" data-toast></div>
            <div class="plk-live" data-live aria-live="polite"></div>
          </div>
        </div>
      </div>
    </section>
  `;

  const q = <T extends Element>(sel: string): T => {
    const el = container.querySelector(sel);
    if (!el) throw new Error(`plinko view missing ${sel}`);
    return el as T;
  };

  const stage = q<HTMLElement>('[data-stage]');
  const canvas = q<HTMLCanvasElement>('[data-canvas]');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const betsEl = q<HTMLElement>('[data-bets]');
  const rowsEl = q<HTMLElement>('[data-rows]');
  const riskEl = q<HTMLElement>('[data-risk]');
  const dropBtn = q<HTMLButtonElement>('[data-drop]');
  const stakeEl = q<HTMLElement>('[data-stake]');
  const autoBtn = q<HTMLButtonElement>('[data-auto]');
  const motionBtn = q<HTMLButtonElement>('[data-motion]');
  const flightEl = q<HTMLElement>('[data-flight]');
  const lastEl = q<HTMLElement>('[data-last]');
  const feverPanel = q<HTMLElement>('[data-fever-panel]');
  const feverTimer = q<HTMLElement>('[data-fever-timer]');
  const feverCount = q<HTMLElement>('[data-fever-count]');
  const feverChip = q<HTMLElement>('[data-fever-chip]');
  const feverBand = q<HTMLElement>('[data-fever-band]');
  const feverCrest = q<HTMLElement>('[data-fever-crest]');
  const feverCrestTimer = q<HTMLElement>('[data-fever-crest-timer]');
  const feverImg = q<HTMLImageElement>('[data-fever-img]');
  const armedEl = q<HTMLElement>('[data-armed]');
  const riggedEl = q<HTMLElement>('[data-rigged]');
  const toastEl = q<HTMLElement>('[data-toast]');
  const liveEl = q<HTMLElement>('[data-live]');
  const historyEl = q<HTMLUListElement>('[data-history]');

  const ctrl = new AbortController();
  const { signal } = ctrl;
  const timers = new Set<number>();
  const intervals = new Set<number>();

  let mounted = true;
  let raf = 0;
  let last = 0;
  let lastPegSound = 0;
  let lastFeverText = 0;
  let lastToast = 0;
  let floats = 0;

  let rows: PlinkoRows = 12;
  let risk: PlinkoRisk = 'medium';
  let stake = 50;

  let balls: LiveBall[] = [];
  let bucketPops: BucketPop[] = [];
  let rings: Ring[] = [];
  let clanks: Clank[] = [];
  let ringCursor = 0;

  let feverEndsAt = 0;
  let feverPaid = 0;
  let feverStake = 50;
  let showerQueue: { stake: number }[] = [];
  let showerTimers: number[] = [];

  let motionOff = prefersReducedMotion();
  let autoOn = false;
  let autoTimer = 0;
  let holdTimer = 0;
  let spaceHeld = false;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let scale = 1;
  let ox = 0;
  let oy = 0;
  let worldMaxY = 0.95;
  let pegCache: HTMLCanvasElement | null = null;
  let cacheRows = 0;
  let cacheW = 0;
  let cacheH = 0;
  let ballImg: HTMLImageElement | null = null;

  for (let i = 0; i < 120; i++) rings.push({ x: 0, y: 0, start: -1 });

  const nowSec = (): number => performance.now() / 1000;

  const computeLayout = (): void => {
    const geo = boardGeometry(rows);
    worldMaxY = bucketTopY(rows) + 1.15 * geo.dy;
    const minX = -0.03;
    const maxX = 1.03;
    const minY = -0.02;
    const worldW = maxX - minX;
    const worldH = worldMaxY - minY;
    scale = Math.min(W / worldW, H / worldH);
    ox = (W - worldW * scale) / 2 - minX * scale;
    oy = (H - worldH * scale) / 2 - minY * scale;
  };

  const px = (x: number): number => ox + x * scale;
  const py = (y: number): number => oy + y * scale;

  const resize = (): void => {
    const rect = stage.getBoundingClientRect();
    W = Math.max(280, Math.round(rect.width));
    H = Math.max(360, Math.round(rect.height || 560));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeLayout();
    buildPegCache();
  };

  const buildPegCache = (): void => {
    const geo = boardGeometry(rows);
    const cache = document.createElement('canvas');
    cache.width = canvas.width;
    cache.height = canvas.height;
    const c = cache.getContext('2d');
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = Math.max(2.1, geo.pegRadius * scale);

    for (let row = 0; row < rows; row++) {
      const count = row + 3;
      for (let i = 0; i < count; i++) {
        const x = px(0.5 + (i - (row + 2) / 2) * geo.dx);
        const y = py(geo.top + row * geo.dy);

        const halo = c.createRadialGradient(x, y, r * 0.2, x, y, r * 2.7);
        halo.addColorStop(0, 'rgba(255, 56, 184, 0.38)');
        halo.addColorStop(0.55, 'rgba(255, 56, 184, 0.14)');
        halo.addColorStop(1, 'rgba(255, 56, 184, 0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(x, y, r * 2.7, 0, Math.PI * 2);
        c.fill();

        const core = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.12, x, y, r);
        core.addColorStop(0, '#fff8cf');
        core.addColorStop(0.45, '#ffd35c');
        core.addColorStop(0.8, '#e08a10');
        core.addColorStop(1, '#8a4105');
        c.fillStyle = core;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.lineWidth = Math.max(0.6, r * 0.22);
        c.strokeStyle = 'rgba(122, 58, 8, 0.9)';
        c.stroke();
      }
    }

    pegCache = cache;
    cacheRows = rows;
    cacheW = canvas.width;
    cacheH = canvas.height;
  };

  const drawBoardPlate = (): void => {
    const geo = boardGeometry(rows);
    const plateTop = py(geo.top - 1.8 * geo.dy);
    const plateBottom = py(bucketTopY(rows) + geo.dy * 1.15);
    const plateLeft = px(-0.018);
    const plateRight = px(1.018);
    const plate = ctx.createLinearGradient(0, plateTop, 0, plateBottom);
    plate.addColorStop(0, 'rgba(46, 12, 58, 0.72)');
    plate.addColorStop(0.6, 'rgba(23, 8, 32, 0.66)');
    plate.addColorStop(1, 'rgba(12, 5, 18, 0.82)');
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.roundRect(plateLeft, plateTop, plateRight - plateLeft, plateBottom - plateTop, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 56, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  const addRing = (x: number, y: number, now: number): void => {
    const ring = rings[ringCursor % rings.length];
    ringCursor++;
    ring.x = x;
    ring.y = y;
    ring.start = now;
  };

  const bumpFloat = (): void => {
    floats++;
    const id = window.setTimeout(() => {
      floats = Math.max(0, floats - 1);
    }, 950);
    timers.add(id);
  };

  const showToast = (text: string, ms = 1400): void => {
    toastEl.textContent = text;
    toastEl.classList.add('is-on');
    const id = window.setTimeout(() => toastEl.classList.remove('is-on'), ms);
    timers.add(id);
  };

  const setFeverUI = (active: boolean): void => {
    feverPanel.classList.toggle('is-on', active);
    feverChip.classList.toggle('is-on', active);
    feverBand.classList.toggle('is-on', active);
    feverCrest.classList.toggle('is-on', active);
  };

  const updateFlight = (): void => {
    flightEl.textContent = `${balls.length}/${MAX_BALLS}`;
    const balance = wallet.getState().balance;
    dropBtn.disabled = balls.length >= MAX_BALLS || balance < stake;
    dropBtn.title = balls.length >= MAX_BALLS ? 'Ball cap reached' : balance < stake ? 'Not enough F$' : '';
  };

  const updateFeverCounter = (): void => {
    feverCount.textContent = `FEVER x2: ${Math.min(feverPaid, 40)}/40`;
  };

  const clearShowerTimers = (): void => {
    for (const id of showerTimers) {
      clearTimeout(id);
      timers.delete(id);
    }
    showerTimers = [];
  };

  const startFever = (triggerStake: number): void => {
    const now = nowSec();
    if (feverEndsAt > now) return;
    feverEndsAt = now + 15;
    feverPaid = 0;
    feverStake = triggerStake;
    setFeverUI(true);
    updateFeverCounter();
    feverTimer.textContent = '15.0s';
    feverCrestTimer.textContent = '15.0s';
    liveEl.textContent = 'Rainbow Fever started. Every bucket is doubled for 15 seconds.';
    sound.play('fever-siren-loop', { loop: true, volume: 0.5 });
    sound.play('voice-fever-mode', { volume: 0.9 });
    showToast('RAINBOW FEVER: BUCKETS x2', 2200);

    clearShowerTimers();
    showerQueue = [];
    for (let i = 0; i < 20; i++) showerQueue.push({ stake: feverStake });
    for (let i = 0; i < 20; i++) {
      const id = window.setTimeout(() => {
        timers.delete(id);
        showerTimers = showerTimers.filter((t) => t !== id);
        if (!mounted) return;
        const next = showerQueue.shift();
        if (next) launchFreeBall(next.stake);
      }, 150 * i);
      timers.add(id);
      showerTimers.push(id);
    }
  };

  const endFever = (): void => {
    feverEndsAt = 0;
    feverPaid = 0;
    setFeverUI(false);
    sound.stop('fever-siren-loop');
  };

  const feverStateFor = (freeShower: boolean): FeverState => ({
    active: feverEndsAt > nowSec(),
    endsAtSec: feverEndsAt,
    paidBoostBalls: feverPaid,
    freeShower
  });

  const spawnBall = (path: PlinkoBallPath, free: boolean): void => {
    balls.push({
      path,
      free,
      settled: false,
      crossed: -1,
      gateFired: false,
      clankShown: false
    });
    sound.play('ball-drop', { playbackRate: 0.94 + Math.random() * 0.12, volume: 0.55 });
    updateFlight();
  };

  const drop = (): void => {
    if (!mounted) return;
    if (balls.length >= MAX_BALLS) {
      const now = nowSec();
      if (now - lastToast > 0.7) {
        lastToast = now;
        showToast('IN FLIGHT CAP 60');
      }
      return;
    }
    const balance = wallet.getState().balance;
    if (balance < stake) {
      showToast('NOT ENOUGH F$');
      stopAuto();
      return;
    }
    const luck = wallet.getState().luckMode;
    const dropAt = nowSec();
    const fever = feverStateFor(false);
    if (!wallet.placeBet(stake, 'plinko')) {
      showToast('BET REJECTED');
      return;
    }
    let forced: PlinkoEdge | null = null;
    if (godMode.consume('plinko_1000x')) {
      forced = rng.next() < 0.5 ? 'left' : 'right';
      showToast('1000X EDGE BALL', 1200);
    }
    const path = resolveBallDrop(rng, { rows, risk, stake }, dropAt, luck, forced, fever);
    spawnBall(path, false);
    if (fever.active && feverPaid < 40) {
      feverPaid++;
      updateFeverCounter();
    }
    updateFlight();
  };

  const launchFreeBall = (freeStake: number): void => {
    if (!mounted || balls.length >= MAX_BALLS) return;
    const dropAt = nowSec();
    const path = resolveBallDrop(rng, { rows, risk, stake: freeStake }, dropAt, 'normal', null, {
      active: true,
      endsAtSec: feverEndsAt,
      paidBoostBalls: 40,
      freeShower: true
    });
    spawnBall(path, true);
  };

  const settleBall = (ball: LiveBall): void => {
    if (ball.settled) return;
    ball.settled = true;
    const { path } = ball;
    const paid = Math.round(path.payout * 100) / 100;
    if (path.payout > 0) {
      wallet.addWin(path.payout, path.effectiveMultiplier, 'plinko');
      sound.play(path.effectiveMultiplier >= 10 ? 'bucket-hit-jackpot' : 'bucket-hit-low', {
        volume: path.effectiveMultiplier >= 10 ? 0.8 : 0.4,
        playbackRate: 0.9 + Math.min(0.6, path.effectiveMultiplier * 0.01)
      });
    }

    const pop = bucketPops[path.bucketIndex];
    if (pop) pop.start = nowSec();

    const bucketPx = px(bucketX(path.rows, path.bucketIndex));
    const topPx = py(bucketTopY(path.rows));
    const hot = path.effectiveMultiplier >= 5;
    if (floats < 26) {
      bumpFloat();
      vfx.floatingText(stage, `F$${formatMoney(paid)}`, {
        x: bucketPx,
        y: topPx - 36,
        color: hot ? '#ffd7f2' : '#fff2a1',
        size: hot ? 22 : 15
      });
    }

    lastEl.textContent = formatMult(path.effectiveMultiplier);
    pushHistory(path);

    const tier = getWinTier(path.effectiveMultiplier);
    if (tier === 'nice') {
      showToast(`NICE WIN ${formatMult(path.effectiveMultiplier)}  F$${formatMoney(paid)}`, 1500);
    } else if (tier !== 'none') {
      vfx.showWinTakeover(tier, paid, path.effectiveMultiplier);
    }
    if (path.effectiveMultiplier >= 5) {
      liveEl.textContent = `Bucket ${path.bucketIndex}. ${formatMult(path.effectiveMultiplier)} paid F$${formatMoney(paid)}.`;
    }
  };

  const pushHistory = (path: PlinkoBallPath): void => {
    const empty = historyEl.querySelector('.plk-empty');
    if (empty) empty.remove();
    const li = document.createElement('li');
    if (path.effectiveMultiplier >= 5) li.classList.add('is-big');
    const left = document.createElement('span');
    left.textContent = path.effectiveMultiplier >= 5 ? 'SIM WIN' : 'SIM HIT';
    const right = document.createElement('b');
    right.textContent = `${formatMult(path.effectiveMultiplier)}  F$${formatMoney(Math.round(path.payout * 100) / 100)}`;
    li.append(left, right);
    historyEl.prepend(li);
    while (historyEl.children.length > 12) {
      historyEl.lastElementChild?.remove();
    }
  };

  const drainShowerQueue = (): void => {
    clearShowerTimers();
    if (showerQueue.length === 0) return;
    const now = nowSec();
    const fever: FeverState = {
      active: true,
      endsAtSec: Math.max(feverEndsAt, now + 15),
      paidBoostBalls: 40,
      freeShower: true
    };
    const pending = showerQueue;
    showerQueue = [];
    for (const item of pending) {
      const path = resolveBallDrop(rng, { rows, risk, stake: item.stake }, now, 'normal', null, fever);
      if (path.payout > 0) {
        wallet.addWin(path.payout, path.effectiveMultiplier, 'plinko');
      }
    }
  };

  const settleAll = (): void => {
    for (const ball of balls) {
      if (!ball.settled) {
        if (ball.path.triggeredFever && !ball.gateFired) {
          for (let i = 0; i < 20; i++) showerQueue.push({ stake: ball.path.stake });
        }
        ball.settled = true;
        if (ball.path.payout > 0) {
          wallet.addWin(ball.path.payout, ball.path.effectiveMultiplier, 'plinko');
        }
      }
    }
    drainShowerQueue();
    balls = [];
    updateFlight();
  };

  const rebuildBoard = (nextRows: PlinkoRows, nextRisk: PlinkoRisk): void => {
    settleAll();
    rows = nextRows;
    risk = nextRisk;
    bucketPops = [];
    for (let i = 0; i <= rows; i++) bucketPops.push({ start: -1 });
    ringCursor = 0;
    for (const ring of rings) ring.start = -1;
    clanks = [];
    computeLayout();
    buildPegCache();
    renderChips();
    updateFlight();
  };

  const renderChips = (): void => {
    betsEl.querySelectorAll<HTMLButtonElement>('[data-bet]').forEach((btn) => {
      btn.classList.toggle('is-on', Number(btn.dataset.bet) === stake);
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.bet) === stake));
    });
    rowsEl.querySelectorAll<HTMLButtonElement>('[data-rows]').forEach((btn) => {
      btn.classList.toggle('is-on', Number(btn.dataset.rows) === rows);
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.rows) === rows));
    });
    riskEl.querySelectorAll<HTMLButtonElement>('[data-risk]').forEach((btn) => {
      btn.classList.toggle('is-on', btn.dataset.risk === risk);
      btn.setAttribute('aria-pressed', String(btn.dataset.risk === risk));
    });
    stakeEl.textContent = `F$${formatMoney(stake)}`;
  };

  for (const value of BET_LADDER) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'plk-chip';
    btn.dataset.bet = String(value);
    btn.textContent = `F$${value}`;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener(
      'click',
      () => {
        stake = value;
        renderChips();
        updateFlight();
      },
      { signal }
    );
    betsEl.appendChild(btn);
  }

  for (const value of [8, 12, 16] as PlinkoRows[]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.rows = String(value);
    btn.textContent = String(value);
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => rebuildBoard(value, risk), { signal });
    rowsEl.appendChild(btn);
  }

  for (const value of ['low', 'medium', 'high'] as PlinkoRisk[]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.risk = value;
    btn.textContent = value === 'low' ? 'LOW' : value === 'medium' ? 'MED' : 'HIGH';
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => rebuildBoard(rows, value), { signal });
    riskEl.appendChild(btn);
  }

  const stopAuto = (): void => {
    if (autoTimer) {
      clearInterval(autoTimer);
      intervals.delete(autoTimer);
      autoTimer = 0;
    }
    autoOn = false;
    autoBtn.textContent = 'AUTO DROP: OFF';
    autoBtn.classList.remove('is-on');
    autoBtn.setAttribute('aria-pressed', 'false');
  };

  autoBtn.addEventListener(
    'click',
    () => {
      if (autoOn) {
        stopAuto();
        return;
      }
      autoOn = true;
      autoBtn.textContent = 'AUTO DROP: ON';
      autoBtn.classList.add('is-on');
      autoBtn.setAttribute('aria-pressed', 'true');
      autoTimer = window.setInterval(drop, 350);
      intervals.add(autoTimer);
    },
    { signal }
  );

  const applyMotion = (off: boolean): void => {
    motionOff = off;
    motionBtn.textContent = `MOTION: ${off ? 'OFF' : 'ON'}`;
    motionBtn.classList.toggle('is-on', !off);
    motionBtn.setAttribute('aria-pressed', String(off));
  };

  motionBtn.addEventListener(
    'click',
    () => {
      const reduce = !prefersReducedMotion();
      document.body.classList.toggle('fc-reduced-motion', reduce);
      applyMotion(prefersReducedMotion());
    },
    { signal }
  );

  const startHold = (): void => {
    if (holdTimer) return;
    drop();
    holdTimer = window.setInterval(drop, 125);
    intervals.add(holdTimer);
  };

  const stopHold = (): void => {
    if (!holdTimer) return;
    clearInterval(holdTimer);
    intervals.delete(holdTimer);
    holdTimer = 0;
  };

  dropBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sound.unlock();
    startHold();
  }, { signal });
  dropBtn.addEventListener('pointerup', stopHold, { signal });
  dropBtn.addEventListener('pointerleave', stopHold, { signal });
  dropBtn.addEventListener('pointercancel', stopHold, { signal });
  dropBtn.addEventListener('click', (e) => {
    if (e.detail === 0) drop();
  }, { signal });

  const shellOverlayOpen = (): boolean => {
    if (vfx.isTakeoverOpen()) return true;
    const modals = document.querySelectorAll<HTMLElement>('.fc-modal');
    for (const modal of modals) {
      if (!modal.hidden) return true;
    }
    return false;
  };

  const isInteractive = (el: Element | null): boolean => {
    if (!el || el === dropBtn) return false;
    const tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return true;
    if ((el as HTMLElement).isContentEditable) return true;
    return el.closest('[role="button"], [contenteditable="true"]') !== null;
  };

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat) return;
    if (shellOverlayOpen()) return;
    if (isInteractive(e.target as Element | null) || isInteractive(document.activeElement)) return;
    e.preventDefault();
    sound.unlock();
    spaceHeld = true;
    startHold();
  }, { signal });
  window.addEventListener('keyup', (e) => {
    if (e.code !== 'Space' || !spaceHeld) return;
    spaceHeld = false;
    stopHold();
  }, { signal });

  const unsubWallet = wallet.subscribe((state) => {
    riggedEl.classList.toggle('is-on', state.luckMode !== 'normal' || godMode.anyArmed());
    updateFlight();
  });

  const unsubGod = godMode.subscribe((armed) => {
    armedEl.classList.toggle('is-on', armed.has('plinko_1000x'));
    riggedEl.classList.toggle('is-on', wallet.getState().luckMode !== 'normal' || armed.size > 0);
  });

  applyMotion(prefersReducedMotion());

  void assets.getImage('prop-plinko-ball').then((img) => {
    if (mounted) ballImg = img;
  });
  void assets.getImage('badge-fever').then((img) => {
    if (mounted) feverImg.src = img.src;
  });

  const ro = new ResizeObserver(() => resize());
  ro.observe(stage);

  renderChips();
  bucketPops = [];
  for (let i = 0; i <= rows; i++) bucketPops.push({ start: -1 });
  resize();
  updateFlight();

  const bucketValue = (index: number): number => {
    const base = tableFor(rows, risk)[index];
    return feverEndsAt > nowSec() ? base * 2 : base;
  };

  const drawBuckets = (now: number): void => {
    const geo = boardGeometry(rows);
    const bucketW = geo.dx * scale;
    const bucketH = Math.max(34, geo.dy * scale * 1.02);
    const top = py(bucketTopY(rows));
    const feverOn = feverEndsAt > now;
    const baseFont = Math.max(12, Math.min(16, bucketW * 0.32));
    const plateW = Math.max(12, bucketW - 5);

    for (let k = 0; k <= rows; k++) {
      const cx = px(bucketX(rows, k));
      const x = cx - bucketW / 2 + 1;
      const edge = Math.abs(k - rows / 2) / (rows / 2);
      const pop = bucketPops[k];
      const elapsed = pop ? now - pop.start : 99;
      const popping = elapsed >= 0 && elapsed < 0.24;
      const popScale = popping ? 1 + 0.13 * Math.sin((Math.PI * elapsed) / 0.24) : 1;

      const fill = ctx.createLinearGradient(0, top, 0, top + bucketH);
      fill.addColorStop(0, feverOn ? '#3a0f3d' : '#260a31');
      fill.addColorStop(1, '#0d0413');
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(x, top, bucketW - 2, bucketH, Math.min(6, bucketW * 0.18));
      ctx.fill();

      ctx.lineWidth = popping ? 2.4 : 1.4;
      ctx.strokeStyle = `rgba(255, 56, 184, ${0.55 + edge * 0.4})`;
      if (popping || edge > 0.9) {
        ctx.shadowColor = feverOn ? '#ffd7f2' : '#ff38b8';
        ctx.shadowBlur = 8 + edge * 10;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      const value = bucketValue(k);
      const label = formatMult(value);
      ctx.font = `900 ${baseFont}px Inter, system-ui, sans-serif`;
      let labelSize = baseFont;
      let labelWidth = ctx.measureText(label).width;
      while (labelWidth > plateW - 4 && labelSize > 9) {
        labelSize -= 0.5;
        ctx.font = `900 ${labelSize}px Inter, system-ui, sans-serif`;
        labelWidth = ctx.measureText(label).width;
      }

      const plateH = Math.min(bucketH - 6, labelSize + 8);
      ctx.fillStyle = '#0b0410';
      ctx.beginPath();
      ctx.roundRect(cx - plateW / 2, top + (bucketH - plateH) / 2, plateW, plateH, 4);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, top + bucketH * 0.54);
      ctx.scale(popScale, popScale);
      ctx.font = `900 ${labelSize}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = feverOn ? '#fff3c4' : '#ffe9a8';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 1;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  };

  const drawGate = (now: number): void => {
    const gx = px(gateX(rows, now));
    const gy = py(gateY(rows));
    const geo = boardGeometry(rows);
    const gw = Math.max(46, geo.dx * scale * 3.8);
    const gh = Math.max(16, geo.dy * scale * 1.25);
    const feverOn = feverEndsAt > now;

    ctx.save();
    ctx.globalAlpha = feverOn ? 0.35 : 1;

    ctx.fillStyle = '#2b1202';
    ctx.beginPath();
    ctx.roundRect(gx - gw / 2 - 2, gy - gh / 2 - 2, gw + 4, gh + 4, (gh + 4) / 2);
    ctx.fill();

    const grad = ctx.createLinearGradient(0, gy - gh / 2, 0, gy + gh / 2);
    grad.addColorStop(0, '#fff6c6');
    grad.addColorStop(0.55, '#ffc94a');
    grad.addColorStop(1, '#b56a06');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(gx - gw / 2, gy - gh / 2, gw, gh, gh / 2);
    ctx.fill();
    ctx.strokeStyle = '#5a2a04';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#8a4a06';
    ctx.beginPath();
    ctx.roundRect(gx - gw * 0.08, gy - gh * 0.22, gw * 0.16, gh * 0.44, 2);
    ctx.fill();

    ctx.fillStyle = '#ffeaa0';
    ctx.strokeStyle = '#5a2a04';
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(gx + side * gw * 0.34, gy, gh * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(gx, gy - gh / 2 - gh * 0.55);
    ctx.lineTo(gx - gh * 0.28, gy - gh / 2);
    ctx.lineTo(gx + gh * 0.28, gy - gh / 2);
    ctx.closePath();
    ctx.fillStyle = '#ffcf5a';
    ctx.fill();
    ctx.strokeStyle = '#5a2a04';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  };

  const drawTrail = (ball: LiveBall, now: number): void => {
    if (motionOff) return;
    const geo = boardGeometry(ball.path.rows);
    const radius = Math.max(2, geo.ballRadius * scale);
    for (let i = 2; i <= 8; i++) {
      const t = now - i * 0.018;
      if (t < ball.path.dropTimeSec) break;
      const p = sampleBallPosition(ball.path, t, true);
      const alpha = 0.2 * (1 - i / 9);
      ctx.fillStyle = `rgba(255, 56, 184, ${alpha})`;
      ctx.beginPath();
      ctx.arc(px(p.x), py(p.y), radius * (1 - i * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const drawBall = (ball: LiveBall, now: number): void => {
    const p = sampleBallPosition(ball.path, now, motionOff);
    const geo = boardGeometry(ball.path.rows);
    const r = Math.max(3.4, geo.ballRadius * scale * 1.08);
    const x = px(p.x);
    const y = py(p.y);

    ctx.save();
    if (ballImg && ballImg.complete && ballImg.naturalWidth > 0) {
      const size = r * 3.4;
      ctx.globalAlpha = 0.4;
      ctx.drawImage(ballImg, x - size / 2, y - size / 2, size, size);
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = '#240208';
    ctx.beginPath();
    ctx.arc(x, y, r + 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff5f3a';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffd07a';
    ctx.lineWidth = Math.max(0.8, r * 0.2);
    ctx.stroke();

    ctx.fillStyle = '#fff6e6';
    ctx.beginPath();
    ctx.arc(x - r * 0.32, y - r * 0.34, Math.max(1, r * 0.34), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  const drawRings = (now: number): void => {
    for (const ring of rings) {
      if (ring.start < 0) continue;
      const elapsed = now - ring.start;
      if (elapsed < 0 || elapsed > 0.22) continue;
      const t = elapsed / 0.22;
      const radius = 1 + 1.5 * t;
      ctx.strokeStyle = `rgba(255, 56, 184, ${0.55 * (1 - t)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, Math.max(2, 4.5 * radius), 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const drawClanks = (now: number): void => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 11px Inter, system-ui, sans-serif';
    for (const clank of clanks) {
      const elapsed = now - clank.start;
      if (elapsed < 0 || elapsed > 0.5) continue;
      const t = elapsed / 0.5;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = '#ffe08a';
      ctx.shadowColor = '#ff38b8';
      ctx.shadowBlur = 6;
      ctx.fillText('CLANK', clank.x, clank.y - 8 - t * 16);
    }
    ctx.restore();
  };

  const render = (now: number): void => {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);

    drawBoardPlate();

    for (const ball of balls) {
      if (!motionOff) drawTrail(ball, now);
    }
    for (const ball of balls) {
      drawBall(ball, now);
    }

    if (pegCache && cacheRows === rows && cacheW === canvas.width && cacheH === canvas.height) {
      ctx.drawImage(pegCache, 0, 0, W, H);
    }

    drawBuckets(now);
    drawRings(now);
    drawGate(now);
    drawClanks(now);
  };

  const update = (now: number): void => {
    const frameMotion = prefersReducedMotion();
    if (frameMotion !== motionOff) applyMotion(frameMotion);
    const geo = boardGeometry(rows);
    let pegSounds = 0;

    for (let i = balls.length - 1; i >= 0; i--) {
      const ball = balls[i];
      if (ball.settled) {
        balls.splice(i, 1);
        continue;
      }

      if (ball.path.triggeredFever && !ball.gateFired) {
        const gateTime = ball.path.dropTimeSec + geo.t0 + (gateRow(ball.path.rows) - 0.5) * 0.16;
        if (now >= gateTime) {
          ball.gateFired = true;
          startFever(ball.path.stake);
        }
      }

      if (ball.path.clankedGate && !ball.clankShown) {
        const gateTime = ball.path.dropTimeSec + geo.t0 + (gateRow(ball.path.rows) - 0.5) * 0.16;
        if (now >= gateTime) {
          ball.clankShown = true;
          clanks.push({ x: px(gateX(ball.path.rows, gateTime)), y: py(gateY(ball.path.rows)) - 4, start: now });
          if (now - lastPegSound > 0.05) {
            lastPegSound = now;
            sound.play('bucket-hit-low', { volume: 0.18, playbackRate: 1.6 });
          }
        }
      }

      const contact = lastContactIndex(ball.path.rows, ball.path.dropTimeSec, now);
      if (contact > ball.crossed) {
        const from = ball.crossed + 1;
        const upto = Math.min(contact, ball.crossed + 4);
        for (let idx = from; idx <= upto; idx++) {
          const c = ball.path.contacts[idx];
          if (!c) continue;
          addRing(px(c.x), py(c.y), now);
          if (pegSounds < 2 && now - lastPegSound > 0.035) {
            pegSounds++;
            lastPegSound = now;
            sound.play('peg-plink-base', {
              playbackRate: 0.85 + c.row * 0.045,
              volume: 0.32
            });
          }
        }
        ball.crossed = contact;
      }

      if (now >= ball.path.settleTimeSec) {
        settleBall(ball);
        balls.splice(i, 1);
      }
    }

    if (feverEndsAt > 0) {
      const left = feverEndsAt - now;
      if (left <= 0) {
        endFever();
      } else if (now - lastFeverText > 0.09) {
        lastFeverText = now;
        const text = `${left.toFixed(1)}s`;
        feverTimer.textContent = text;
        feverCrestTimer.textContent = text;
      }
    }

    if (clanks.length > 24) clanks = clanks.slice(-24);
    updateFlight();
  };

  const loop = (ms: number): void => {
    if (!mounted) return;
    const now = ms / 1000;
    if (now - last < 0.001) {
      raf = requestAnimationFrame(loop);
      return;
    }
    last = now;
    update(now);
    render(now);
    raf = requestAnimationFrame(loop);
  };

  raf = requestAnimationFrame(loop);

  dispose = () => {
    mounted = false;
    cancelAnimationFrame(raf);
    raf = 0;
    ctrl.abort();
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const id of intervals) clearInterval(id);
    intervals.clear();
    autoTimer = 0;
    holdTimer = 0;
    ro.disconnect();
    unsubWallet();
    unsubGod();
    settleAll();
    sound.stop('fever-siren-loop');
    document.querySelector(`style[data-plinko-styles]`)?.remove();
    container.innerHTML = '';
  };

  godHandler = (cmd: GodModeCommand) => {
    if (!mounted || cmd !== 'plinko_1000x') return;
    rebuildBoard(16, 'high');
    armedEl.classList.add('is-on');
    showToast('ARMED: 1000X EDGE BALL', 2000);
    if (balls.length === 0) {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (mounted) drop();
      }, 320);
      timers.add(id);
    }
  };
}

export function unmountPlinko(): void {
  godHandler = null;
  if (dispose) {
    dispose();
    dispose = null;
  }
}

export function triggerPlinkoGodMode(cmd: GodModeCommand): void {
  godHandler?.(cmd);
}
