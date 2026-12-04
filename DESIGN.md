# DESIGN.md: Neon Mirage / Fortune Overdrive

## Intent
A fictional, local-only arcade casino. Make the game stages gloriously excessive, while keeping betting controls, results and balance immediately readable. Label all value `F$` and clearly show `PLAY MONEY ONLY` in the shell. Simulated players, chat, wins, loans and rain must be visibly labeled `SIMULATED` or `FAKE`. No real money, deposits, cash prizes or real social claims.

## Reference translation
- Fortune Tiger image: vertical vermilion temple, gold-rimmed 3x3 reels, friendly oversized mascot above, emerald win strip and chunky gold numbers.
- Olympus image: six-column, five-row purple reel field, theatrical gold frame, jewel symbols and an oversized mascot at the right. Use an original character and unique artifacts.
- Plinko image: fuchsia triangular peg field, coral glass balls, luminous orange-gold buckets and deep plum negative space.
- Aviator image: dark radial flight stage, readable rising curve, central multiplier, horizontal history and two green action consoles with side rails.
- Spaceman image: purple space, glowing planet, caped astronaut, warm gold multiplier, visible auto and half-cashout controls. Create a distinct character and world.

## Copy-ready tokens
Paste into `src/style.css`. Load Inter locally if available; otherwise system fonts work offline. Decorative display stays Inter so numbers and UI remain coherent. Gold text shadow does not create a gradient; pair it with the optional class recipe below.

```css
:root {
  color-scheme: dark;
  --font-display: Inter, ui-sans-serif, system-ui, sans-serif;
  --font-hud: Inter, ui-sans-serif, system-ui, sans-serif;
  --font-body: Inter, ui-sans-serif, system-ui, sans-serif;
  --weight-body: 600;
  --weight-heading: 800;
  --weight-display: 900;
  --size-caption: 0.75rem;
  --size-ui: 0.875rem;
  --size-body: 1rem;
  --size-heading: 1.25rem;
  --size-title: clamp(1.75rem, 3vw, 3rem);
  --size-multiplier: clamp(3rem, 7vw, 7rem);
  --line-ui: 1.4;

  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-5: 1.25rem;
  --space-6: 1.5rem;
  --space-8: 2rem;
  --radius-sm: 0.375rem;
  --radius-input: 0.5rem;
  --radius-button: 0.625rem;
  --radius-panel: 1rem;
  --radius-cabinet: 1.25rem;
  --radius-pill: 999px;
  --target-min: 44px;

  --floor: #0c0b10;
  --floor-raised: #18171e;
  --surface: #282632;
  --surface-hover: #373440;
  --surface-input: #111016;
  --surface-glass: rgba(31, 24, 43, 0.94);
  --velvet-crimson: #4a101d;
  --velvet-purple: #321143;
  --cabinet-well: #1d1029;
  --border-subtle: #625a6c;
  --border-gold-dark: #7a3a08;
  --border-gold: #e9a72c;
  --border-gold-light: #fff0a0;
  --text: #fff9ee;
  --text-muted: #d3cbdb;
  --text-dim: #b7adbf;
  --text-on-bright: #16100b;
  --focus: #8af5ff;
  --danger: #ff6a6d;
  --success: #8dffb2;

  --imperial-gold: #ffc94a;
  --gold-light: #fff2a1;
  --gold-mid: #ed9e18;
  --gold-deep: #7c3406;
  --jackpot-emerald: #37e779;
  --emerald-deep: #087c3b;
  --plinko-magenta: #ff38b8;
  --crash-red-orange: #ff493b;
  --cosmic-ultraviolet: #9c58ff;
  --electric-cyan: #62eeff;

  --gradient-gold: linear-gradient(180deg, #fff4ad 0%, #ffc94a 36%, #d9790b 60%, #fff0a0 78%, #a34a08 100%);
  --gradient-emerald: linear-gradient(180deg, #8bffb5 0%, #37e779 38%, #079647 100%);
  --gradient-velvet: linear-gradient(145deg, #4a101d, #321143 65%, #1d1029);
  --gradient-glass: linear-gradient(145deg, rgba(91, 63, 117, 0.4), rgba(15, 13, 23, 0.96));

  --shadow-gold-frame: inset 0 2px 0 #fff0a0, inset 0 -3px 0 #7a3a08, 0 0 0 2px #a95a0b, 0 6px 0 #542006, 0 12px 24px rgba(0, 0, 0, 0.6);
  --shadow-arcade-button: inset 0 2px 0 rgba(255, 255, 255, 0.65), inset 0 -4px 0 rgba(0, 55, 24, 0.55), 0 4px 0 #075227, 0 8px 18px rgba(0, 0, 0, 0.5);
  --shadow-arcade-pressed: inset 0 3px 8px rgba(0, 0, 0, 0.4), 0 1px 0 #075227;
  --shadow-neon-magenta: inset 0 0 5px rgba(255, 56, 184, 0.7), 0 0 4px #ff38b8, 0 0 18px rgba(255, 56, 184, 0.55);
  --shadow-neon-cyan: inset 0 0 4px rgba(98, 238, 255, 0.65), 0 0 5px #62eeff, 0 0 18px rgba(98, 238, 255, 0.45);
  --shadow-modal: 0 24px 80px rgba(0, 0, 0, 0.8), 0 0 0 1px #e9a72c;
  --text-shadow-gold: 0 1px 0 #fff1a0, 0 2px 0 #b95e08, 0 3px 0 #713005, 0 5px 0 #4d1c06, 0 7px 12px rgba(0, 0, 0, 0.8), 0 0 18px rgba(255, 190, 48, 0.4);
  --text-shadow-neon: 0 0 4px currentColor, 0 0 14px rgba(255, 56, 184, 0.65);
  --text-shadow-readable: 0 2px 3px #000, 0 0 8px #000;

  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-impact: cubic-bezier(0.2, 0.8, 0.2, 1);
  --duration-fast: 120ms;
  --duration-ui: 180ms;
  --duration-impact: 320ms;
  --z-stage: 0;
  --z-controls: 10;
  --z-header: 20;
  --z-drawer: 30;
  --z-modal: 40;
  --z-toast: 50;
}
```

```css
.hud-number {
  font-family: var(--font-hud);
  font-variant-numeric: tabular-nums;
  font-weight: var(--weight-display);
}
.gold-number {
  color: var(--imperial-gold);
  text-shadow: var(--text-shadow-gold);
}
.gold-number__fill {
  background: var(--gradient-gold);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}
.cabinet-frame {
  border: 2px solid var(--border-gold);
  border-radius: var(--radius-cabinet);
  box-shadow: var(--shadow-gold-frame);
}
.neon-frame {
  border: 1px solid var(--plinko-magenta);
  box-shadow: var(--shadow-neon-magenta);
}
.arcade-primary {
  min-height: var(--target-min);
  color: var(--text-on-bright);
  background: var(--gradient-emerald);
  border: 1px solid #9dffbd;
  border-radius: var(--radius-button);
  box-shadow: var(--shadow-arcade-button);
  font: 800 var(--size-ui)/1 var(--font-body);
}
.arcade-primary:active:not(:disabled) {
  transform: translateY(3px);
  box-shadow: var(--shadow-arcade-pressed);
}
:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 3px;
}
```

For gradient lettering, put `.gold-number__fill` inside `.gold-number`; keep the parent shadow and legible solid-color fallback. Never apply glow to small body text. Ensure every functional label has at least 4.5:1 contrast against its actual composited background, 3:1 for large text and component boundaries; bright green buttons use dark text. Check actual rendered colors, including images and gradients, during implementation.

## Shared construction and states
- Canvas is obsidian, with dark raised panels and 1px subtle borders. Spend vivid color on the game stage, primary action and focused highlights, not every panel at once. Cards use 16px radius, buttons 10px, inputs 8px, status history pills fully rounded. Standard panel padding 16px, stage gaps 12px, shell gutters 16px.
- Labels and body: Inter 600, 14 to 16px, line-height 1.4. Panel headings: 20px/800. Hero headings: `clamp(28px, 3vw, 48px)`/900. Multipliers: `clamp(48px, 7vw, 112px)`/900, tabular numerals, 1.0 line-height. Keep full numbers visible without clipping; scale down or wrap at narrow widths.
- Green is the actionable start, bet and cashout family. Gold denotes rewards and cabinet trim. Cyan is focus or selected utility. Magenta and purple belong to game stages. Red marks crash or danger. All statuses also use explicit text, never color alone.
- Buttons: default raised bevel; hover brighter with 120ms color change; pressed travels 3px; keyboard focus has cyan 3px outline; disabled has muted fill and explicit reason when needed. Use 44px minimum target dimensions. Do not rely on hover for touch.
- Inputs show visible labels, units and validation; no placeholder-only labeling. Keep controls stable when balances and multipliers change. Error text persists until corrected. Loading has a labeled static skeleton, empty feeds say `No simulated activity yet`, and asset failure renders a distinct procedural fallback rather than a broken image.
- All animation is decorative and must follow actual engine events. It must not change an outcome, delay an actionable cashout or suggest a guaranteed win. Keep overlays and particles `pointer-events: none` except their actual buttons.

## Shell, ticker and overlays
- Desktop: 64px header with original wordmark, `PLAY MONEY ONLY`, F$ balance, sound/motion controls and God-Mode trigger. Below it a 36px simulated-winner ticker, then left 72px navigation and fluid stage. Lobby uses three full-bleed illustrated 16px-radius game cards with strong titles, one-line descriptions and 44px `PLAY` controls; target 3 columns above 1024px, 2 at 768px and 1 below 768px. Never invent real users or real payouts.
- Ticker: single line, dark plum ground, gold leading `SIMULATED WINS` badge, F$ amounts and game link. Scroll at a readable steady 25px/s, pause on hover and focus, provide a visible pause button, and disable auto-scroll in reduced motion. Do not continuously announce it to screen readers.
- Loan Shark: explicit `FAKE LOAN` and `NO REAL DEBT` labels, original character, velvet dialog, gold frame, clear F$ consequences and one distinct action per option. Modal has a visible close control, focus trap, Escape support and returns focus to opener. Avoid implying real credit. The drawer uses the same modal behavior on mobile.
- God-Mode: right drawer up to 360px wide, header `SIMULATION CONTROLS`, visible current preset, radio selection and separate force-event buttons. Keep state plainly labeled `RIGGED` while a non-normal preset or forced outcome is active; use confirmation or status text when an event is armed. Never imply a claimed RTP has been validated by this visual spec.
- Win takeover: tier labels `NICE WIN` 5x, `BIG WIN` 15x, `MEGA WIN` 50x, `GIGA JACKPOT` 200x+, per the plan. Use a dark scrim, centered gold title and count, particles behind text and skip/close control. Small tier 600ms, big 1000ms, mega 1400ms, giga 1800ms before any optional idle hold. Count only the engine-provided amount, reveal final value immediately when skipped, and never block time-critical game controls. No screen-wide strobing.

## Slots: Gates of Fortune
- Desktop stage: gold-framed center reel cabinet at roughly 70% stage width, original floating mascot on the right at 20% and a 10% breathing margin. Put controls beneath the frame: bet, spin, turbo, ante, free-spin purchase and a labeled five-bolt volatility badge. The gold frame uses a purple well, 2px rim, 6px lower lip and jewel artwork occupying about 78% of each cell. The current mode and bet remain visible.
- Olympus mode: 6 columns by 5 rows, square cells, 4px gaps, grid area aspect ratio approximately 6:5. A winning set gets a gold 2px cell outline and 140ms pop to 1.08; remove matched symbols with 180ms shrink/fade, then drop new symbols in 280ms with `--ease-out`. Sequential cascades remain readable and counts reflect engine settlement.
- Mascot-triggered multiplier orb: 180ms launch, 260ms travel, 100ms impact ring and 320ms value reveal. Orb color by tier with readable `2x` to `500x` text, bright core and cyan lightning accent. Confine shake to the cabinet, max 4px for 100ms. Show final applied multiplier as text; no fabricated result.
- Fortune Rush mode: portrait temple cabinet with 3x3 square reels, scalloped green roof, chubby original mascot perched above and emerald payout strip below. Locking symbols receive a gold outline and `LOCKED` label; respin motion restarts only unlocked cells. On a confirmed full board, show the specified 10x full-board slam as gold type, not a prospective promise.
- Scatter tease: after the third scatter is actually present, pause decorative reel animation for a 500ms spotlight sweep and show `SCATTER` count; do not imply a feature was awarded until the engine confirms it. Use a continuous soft red-gold sweep, not rapid flashes. Provide instant presentation in reduced motion.

## Neon Pachinko Fever
- Center a symmetrical pyramid inside a portrait plum cabinet, with header for 8, 12 or 16 rows and low, medium or high risk, then the board, bucket rail and a persistent drop control plus F$ amount. Define normalized board coordinates so peg positions and artwork track the physics: row `r` has `r + 3` pegs centered at `x = 0.5 + (i - (r + 2)/2) * dx`; `y = top + r * dy`; reserve margins for ball radius, glow and bucket widths. Derive bucket count and positions from the actual physics contract, not decorative labels.
- Pegs: 4 to 7px gold cores with soft fuchsia halos, scaled with board size. On a real collision, an expanding outline from 1x to 2.5x over 220ms; no permanent flashes. Ball: coral-to-red radial highlight with a 6 to 10 sample translucent magenta trail, on a canvas layer below pegs and above board. Cap visible trails and ring effects independently from physics; 50 or more active balls must remain visibly trackable without changing outcomes.
- Buckets: equal-width dark plum wells with thick hot-pink outlines, gold multiplier numerals and stable, engine-provided values. Color intensity rises toward edge buckets; never change bucket odds or labels visually. Hit gives a 240ms rim glow and numeric pop; show the actual settled F$ payout.
- Fever Chucker: readable gold gate above buckets, physically aligned to the actual collision zone. Sweep smoothly; only animate a trigger when engine confirms passage. Fever shows a persistent `FEVER` badge, remaining seconds and updated effective bucket values. Rainbow effect is a slowly moving hue band, not a strobe; make the 20-ball shower distinguishable from ordinary drops. Restore normal labels when engine ends Fever.

## AstroCrash
- Desktop at 1280px and wider: 200px simulated bets rail, fluid center stage with a minimum 480px, 220px simulated chat rail, 12px gaps. History sits across the center top; the two equal-width bet consoles sit below the stage. Smaller desktops can collapse side rails into labeled drawers rather than squeeze the central controls.
- Stage: black-to-ultraviolet base, low-contrast radial rays, distant stars, a pink cratered planet and a red-orange flight path. Layer order: background, rays, planet, flight path, original caped astronaut, multiplier, controls. Maintain clear negative space behind the multiplier with a dark scrim. Numeric readout uses `--size-multiplier`, gold fill and bevel, with high-contrast fallback; visible state text reads `WAITING`, `IN FLIGHT`, `CASHED OUT` or `CRASHED`.
- Animate astronaut along the actual engine curve using a warm dotted trail. Tie position and readout to engine time, never to an independent decorative timer. At crash, freeze the final number and show `CRASHED AT` with a 250ms contained burst; at cashout, show the settled F$ result and a brief green rim. Avoid obscuring the buttons.
- Each console explicitly identifies `BET A` or `BET B`, F$ amount, `AUTO CASHOUT`, `50% AUTO CASHOUT`, `BET`, `CASHOUT` and `CASHOUT 50%` as applicable. Controls remain independently labeled, disabled when the engine says the action is unavailable, and do not imply a half-cashout calculation beyond the engine contract. Show remaining active stake after a partial cashout.
- Left rail: `SIMULATED PLAYERS`, compact 40-player list with bet, multiplier and outcome; use text labels in addition to green or red. Right rail: `SIMULATED CHAT`, short generated messages and an explicitly `FAKE RAIN` banner with a 44px claim control when available. It is local fiction, not a real multiplayer chat. History is 25 engine-provided values, with blue below 2x, purple from 2x to below 10x, pink/gold from 10x; the printed number is authoritative.

## Responsive, motion and accessibility
- At 768px to 1279px, retain a full-width stage and move secondary rails to drawers; at under 768px stack consoles, put optional feeds behind labeled tabs, and keep the active game and primary controls in the normal scroll flow. Avoid horizontal page scrolling; clip only decorative layers. Respect safe-area insets, dynamic viewport height and 200% zoom.
- Provide a visible motion setting and honor `prefers-reduced-motion`: no shake, flash, trailing particles, auto-scrolling ticker, orbit or traveling mascot; show static outcome, current gate position and final values. No full-screen flashing or repeated high-contrast strobes. Provide independently operable mute and volume controls; audio starts only after user interaction.
- All actions are keyboard accessible with visible focus. Use actual buttons, labels, dialogs and table semantics; don't use canvas alone for essential game state. Announce significant settled outcomes in a polite live region, not every tick, peg or chat message. Maintain text contrast over all illustrated backgrounds. Mark decorative images and particles as hidden from assistive technology.
- Aim for 60fps on typical hardware: transform and opacity for DOM transitions, cache static canvas layers, cap and recycle cosmetic particles, pause offscreen animation, and reduce cosmetic density on slow devices without affecting simulation. A fixed cap is a starting point, not a measured guarantee. Do not animate layout or large blurred shadows every frame.

This is a design specification only. No project files were edited, and rendered contrast, performance and accessibility have not yet been tested.