<div align="center">
  <img src="public/assets/images/badge-giga-jackpot.png" width="120" alt="Neon Mirage: Fortune Overdrive" />

  <h1>Neon Mirage: Fortune Overdrive</h1>

  <p><strong>100% local play-money simulator using virtual F$ currency only. Zero real money, zero deposits, zero withdrawals, zero external accounts.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/currency-F%24%20Play%20Money%20Only-ffc94a?style=flat-square" alt="Play Money Only" />
    <img src="https://img.shields.io/badge/runtime-Vite%20%2B%20TypeScript-3178c6?style=flat-square" alt="Vite and TypeScript" />
    <img src="https://img.shields.io/badge/games-Slots%20%7C%20Plinko%20%7C%20Crash-ff38b8?style=flat-square" alt="3 Games" />
    <img src="https://img.shields.io/badge/audio-23%20ElevenLabs%20MP3s-37e779?style=flat-square" alt="23 ElevenLabs MP3s" />
    <img src="https://img.shields.io/badge/sprites-21%20Cutout%20PNGs-62eeff?style=flat-square" alt="21 Cutout PNGs" />
  </p>

  <p>A local browser arcade built with TypeScript, HTML5 Canvas, GSAP, and Web Audio. Play three high-contrast casino games with virtual FakeBucks (F$), deterministic math, and rigged simulation presets.</p>

  [Quickstart](#quickstart) · [Games](#games) · [Meta Systems](#meta-systems) · [Simulation & Math](#simulation--math) · [Assets & Audio](#assets--audio) · [Architecture](#architecture)
</div>

<p align="center">
  <img src="docs/screenshots/slots-olympus.png" width="49%" alt="Gates of Fortune 6x5 Olympus Tumble" />
  <img src="docs/screenshots/slots-rush.png" width="49%" alt="Gates of Fortune 3x3 Fortune Rush" />
</p>
<p align="center">
  <img src="docs/screenshots/plinko-fever.png" width="49%" alt="Neon Pachinko Fever" />
  <img src="docs/screenshots/astro-crash.png" width="49%" alt="AstroCrash" />
</p>
<p align="center">
  <img src="docs/screenshots/win-takeover.png" width="49%" alt="Win Takeover Overlay" />
  <img src="docs/screenshots/loan-shark.png" width="49%" alt="Midnight Loan Shark Bailout Modal" />
</p>

## Quickstart

Install dependencies and start the local dev server:

```bash
npm install
npm run dev
```

Build the production bundle and run TypeScript type checking:

```bash
npm run build
```

Pass `?seed=42` (or any integer seed) in the URL to lock the Mulberry32 PRNG streams across reloads for repeatable spins, ball drops, and crash rounds:

```text
http://127.0.0.1:5173/?seed=42
```

## Games

| Game | Mechanics | Controls & Modes |
| --- | --- | --- |
| Gates of Fortune | 6x5 Olympus Tumble (8+ matching symbols anywhere, 2x to 500x additive multiplier orbs, 15 free spins with persistent multiplier, 5000x win cap) and 3x3 Fortune Rush Turbo (5 paylines, Wilds, Tiger Respin locks, 10x full-board slam) | Switchable Olympus and Rush cabinets, Ante Bet (1.25x scatter weight), 100x Buy Free Spins, Turbo Spin, and God-Mode triggers |
| Neon Pachinko Fever | Symmetrical 8, 12, or 16-row peg pyramid with Low, Medium, and High risk tables up to 1000x; moving gold Fever Chucker gate triggers 15s Rainbow Fever with a 20-ball free shower | Hold-to-spam drop (up to 60 active balls), Space-bar drop, Auto Drop, and 2x Fever multiplier boost |
| AstroCrash | Exponential flight curve `M(t) = e^(0.065*t)` across 4 visual altitude phases driven by wall-clock time; 3% instant 1.00x crash for 97% RTP | Dual independent `BET A` and `BET B` consoles, Auto Cashout, 50% split cashout, 25-round history ribbon, 40-bot simulated players rail, and clickable `FAKE RAIN +F$500` chat drops |

## Meta Systems

| System | Purpose | Details |
| --- | --- | --- |
| FakeBucks (`F$`) Wallet | Persistent local balance and progression | Stored in `localStorage` under `fakecasino_wallet_v1` starting at `F$10,000`, with cross-tab sync, lifetime wagered/won totals, net PnL, and VIP ranks from `Bronze Tourist` to `Omega Whale` |
| Midnight Loan Shark | Zero-consequence bailouts when broke | Offers `Borrow F$10,000`, `Pawn Virtual Chronograph +F$25,000`, and the `Whale Bailout Wheel` while tracking fake debt with explicit `NO REAL DEBT` labels |
| God-Mode Drawer | Simulation presets and deterministic triggers | Switches between `Normal`, `Streamer`, and `Pain` luck modes and queues one-shot triggers (`slot_freespins`, `slot_500x_orb`, `plinko_1000x`, `crash_100x`) with `RIGGED` and `ARMED` status badges |
| Dopamine Win Takeover | Full-screen payout celebration | Four tiers (`NICE WIN` at 5x+, `BIG WIN` at 15x+, `MEGA WIN` at 50x+, `GIGA JACKPOT` at 200x+) with rolling counters, confetti bursts, sound cues, and `SKIP` / `COLLECT` controls |

## Simulation & Math

Every round resolves its outcome in TypeScript before animations play. Bets are deducted on placement, and switching games mid-round settles any unpaid outcome or refunds queued crash bets automatically so no virtual balance is lost or duplicated.

The shared PRNG in `src/core/rng.ts` uses Mulberry32 with isolated named streams per game and shell feature. When `?seed=` is present in the query string, every spin, Plinko path, crash point, and bailout wheel spin replays deterministically. Payout tables were verified against Monte Carlo and exact binomial simulations (around 97% normal RTP across all three games, boosted in Streamer mode, and reduced in Pain mode).

## Assets & Audio

All 21 sprite cutouts (`mascot-*`, `sym-*`, `badge-*`, `prop-*`) live in `public/assets/images/` alongside `image-manifest.json` and 21 procedural SVG fallbacks. Prompts and background-keying notes are documented in [docs/CHATGPT-PROMPTS.md](docs/CHATGPT-PROMPTS.md).

All 23 sound effects, ambient loops, and announcer voice lines live in `public/assets/audio/` with `audio-manifest.json`. `src/core/sound.ts` decodes the MP3 bank through the Web Audio API with master mute, volume control, and pitch shifting, and falls back to synthesized Web Audio tones if a file is unavailable.

## Architecture

```text
fakecasino/
├── DESIGN.md                     # Neon Mirage design tokens, layout, and motion rules
├── docs/
│   ├── CHATGPT-PROMPTS.md        # Sprite sheet generation prompts and keying notes
│   └── screenshots/              # 1440x900 live captures of all games and overlays
├── public/assets/
│   ├── audio/                    # 23 ElevenLabs MP3 files + audio-manifest.json
│   └── images/                   # 21 cutout PNGs, 21 fallback SVGs, image-manifest.json
└── src/
    ├── main.ts                   # Shell, ticker, lobby, loan shark modal, God-Mode drawer
    ├── style.css                 # Design system CSS variables and component styles
    ├── core/
    │   ├── assets.ts             # Manifest image loader with SVG data-URL fallbacks
    │   ├── godmode.ts            # One-shot deterministic trigger queue
    │   ├── rng.ts                # Seeded Mulberry32 PRNG streams (?seed=N)
    │   ├── sound.ts              # Web Audio MP3 mixer + procedural synth fallbacks
    │   ├── types.ts              # Shared GameModule, WalletState, and GodMode types
    │   ├── vfx.ts                # Screen shake, confetti, floating text, win takeover
    │   └── wallet.ts             # LocalStorage F$ wallet and VIP rank store
    └── games/
        ├── slots/                # Gates of Fortune (engine.ts, view.ts, index.ts)
        ├── plinko/               # Neon Pachinko Fever (engine.ts, view.ts, index.ts)
        └── crash/                # AstroCrash (engine.ts, view.ts, index.ts)
```
