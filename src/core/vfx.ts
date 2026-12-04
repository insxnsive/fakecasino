import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { assets } from './assets';
import { sound } from './sound';
import type { WinTier } from './types';

const TIER_META: Record<Exclude<WinTier, 'none'>, { title: string; accent: string; duration: number; badge: string | null }> = {
  nice: { title: 'NICE WIN', accent: '#37e779', duration: 600, badge: null },
  big: { title: 'BIG WIN', accent: '#ffc94a', duration: 1000, badge: 'badge-big-win' },
  mega: { title: 'MEGA WIN', accent: '#ff38b8', duration: 1400, badge: 'badge-mega-win' },
  giga: { title: 'GIGA JACKPOT', accent: '#62eeff', duration: 1800, badge: 'badge-giga-jackpot' }
};

const TIER_RANK: Record<WinTier, number> = { none: 0, nice: 1, big: 2, mega: 3, giga: 4 };

/** True when motion should be suppressed: user setting or OS preference. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  if (document.body.classList.contains('fc-reduced-motion')) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function formatFakeMoney(value: number): string {
  return `F$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

class DopamineVFX {
  private activeModal: HTMLElement | null = null;
  private rollupTimer = 0;
  private autoCloseTimer = 0;
  private counterTween: gsap.core.Tween | null = null;
  private counting = false;
  private activeTier: WinTier = 'none';

  public shake(target: HTMLElement, intensity: 'light' | 'medium' | 'heavy' = 'medium'): void {
    if (prefersReducedMotion()) return;
    const el =
      target === document.body
        ? (document.querySelector('.fc-stage') as HTMLElement | null) ?? target
        : target;
    const px = intensity === 'heavy' ? 4 : intensity === 'medium' ? 3 : 2;
    const duration = 0.1;
    gsap.killTweensOf(el, 'x,y');
    gsap.fromTo(
      el,
      { x: -px, y: px * 0.5 },
      {
        x: 0,
        y: 0,
        duration,
        ease: 'power2.out',
        clearProps: 'transform'
      }
    );
  }

  public coinFountain(origin: { x?: number; y?: number } = {}, count = 75): void {
    if (prefersReducedMotion()) return;
    const x = origin.x ?? 0.5;
    const y = origin.y ?? 0.65;
    try {
      confetti({
        particleCount: count,
        spread: 85,
        startVelocity: 48,
        origin: { x, y },
        colors: ['#ffc94a', '#ffe875', '#ff38b8', '#62eeff', '#37e779']
      });
    } catch {
      // ignore headless canvas errors
    }
  }

  public floatingText(
    target: HTMLElement,
    text: string,
    opts: { x?: number; y?: number; color?: string; size?: number } = {}
  ): void {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.position = 'absolute';
    el.style.left = `${opts.x ?? target.clientWidth * 0.5}px`;
    el.style.top = `${opts.y ?? target.clientHeight * 0.45}px`;
    el.style.transform = 'translate(-50%, -50%)';
    el.style.pointerEvents = 'none';
    el.style.fontWeight = '900';
    el.style.fontSize = `${opts.size ?? 24}px`;
    el.style.color = opts.color ?? '#ffc94a';
    el.style.textShadow = '0 2px 10px rgba(0, 0, 0, 0.85), 0 0 18px currentColor';
    el.style.zIndex = '50';

    if (getComputedStyle(target).position === 'static') {
      target.style.position = 'relative';
    }
    target.appendChild(el);

    if (prefersReducedMotion()) {
      el.style.transition = 'opacity 160ms linear';
      el.style.opacity = '0';
      window.setTimeout(() => el.remove(), 180);
      return;
    }

    gsap.to(el, {
      y: -58,
      scale: 1.15,
      opacity: 0,
      duration: 0.95,
      ease: 'power2.out',
      onComplete: () => el.remove()
    });
  }

  /**
   * Tiered win takeover. Durations: nice 600ms, big 1000ms, mega 1400ms,
   * giga 1800ms before an idle hold. SKIP / COLLECT reveals the final
   * counted value if the rollup is still running, else closes. Escape does
   * the same. Reduced motion shows the final value immediately.
   */
  public showWinTakeover(
    tier: WinTier,
    payout: number,
    multiplier: number,
    onComplete?: () => void
  ): void {
    if (tier === 'none') {
      onComplete?.();
      return;
    }

    if (this.activeModal && TIER_RANK[tier] < TIER_RANK[this.activeTier]) return;

    this.dismissModal();
    this.activeTier = tier;

    const meta = TIER_META[tier];
    const reduced = prefersReducedMotion();
    const overlay = document.createElement('div');
    overlay.className = 'fc-win-takeover';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `${meta.title} ${multiplier.toFixed(2)} times`);

    const badgeUrl = meta.badge ? assets.getUrl(meta.badge) : null;
    overlay.innerHTML = `
      <div class="fc-win-card" style="--tier-accent: ${meta.accent}">
        ${badgeUrl ? `<img class="fc-win-badge-img" src="${badgeUrl}" data-fallback="${meta.badge}" alt="" aria-hidden="true" />` : ''}
        <div class="fc-win-badge">${meta.title}</div>
        <div class="fc-win-mult">${multiplier.toFixed(2)}x</div>
        <div class="fc-win-amount" aria-live="polite">${reduced ? formatFakeMoney(payout) : 'F$0.00'}</div>
        <div class="fc-win-sub">SIMULATED WIN</div>
        <button type="button" class="fc-win-close">SKIP / COLLECT</button>
      </div>
    `;
    document.body.appendChild(overlay);
    this.activeModal = overlay;
    overlay.querySelectorAll<HTMLImageElement>('img[data-fallback]').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          const id = img.getAttribute('data-fallback') ?? '';
          if (id) img.src = assets.getFallbackUrl(id);
        },
        { once: true }
      );
    });

    const card = overlay.querySelector('.fc-win-card') as HTMLElement;
    const amountEl = overlay.querySelector('.fc-win-amount') as HTMLElement;
    const closeBtn = overlay.querySelector('.fc-win-close') as HTMLButtonElement;

    sound.play('big-win-fanfare', { volume: tier === 'nice' ? 0.55 : 0.9 });
    if (tier === 'big' || tier === 'mega') {
      sound.play('voice-big-win', { volume: 0.7 });
    } else if (tier === 'giga') {
      sound.play('voice-mega-jackpot', { volume: 0.8 });
    }
    if (tier !== 'nice') {
      sound.play('coin-fountain-loop', { loop: true, volume: 0.45 });
    }

    if (reduced) {
      this.counting = false;
    } else {
      this.counting = true;
      gsap.fromTo(
        card,
        { scale: 0.35, opacity: 0, rotate: -6 },
        { scale: 1, opacity: 1, rotate: 0, duration: 0.45, ease: 'back.out(1.7)' }
      );
      this.coinFountain({ x: 0.5, y: 0.6 }, tier === 'giga' ? 140 : 90);
      this.shake(document.body, tier === 'giga' || tier === 'mega' ? 'heavy' : 'medium');

      const counter = { val: 0 };
      this.counterTween = gsap.to(counter, {
        val: payout,
        duration: meta.duration / 1000,
        ease: 'power2.out',
        onUpdate: () => {
          amountEl.textContent = formatFakeMoney(counter.val);
        },
        onComplete: () => {
          this.counting = false;
          amountEl.textContent = formatFakeMoney(payout);
        }
      });

      this.rollupTimer = window.setInterval(() => {
        sound.play('win-rollup-tick', { volume: 0.35, playbackRate: 1 + Math.random() * 0.3 });
      }, 90);
    }

    const finish = (): void => {
      const wasCounting = this.counting;
      if (this.counterTween) {
        this.counterTween.kill();
        this.counterTween = null;
      }
      if (this.rollupTimer) {
        window.clearInterval(this.rollupTimer);
        this.rollupTimer = 0;
      }
      if (wasCounting) {
        this.counting = false;
        amountEl.textContent = formatFakeMoney(payout);
        closeBtn.textContent = 'COLLECT';
        return;
      }
      this.dismissModal();
      onComplete?.();
    };

    closeBtn.addEventListener('click', finish);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) finish();
    });
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish();
      }
    };
    document.addEventListener('keydown', onKey);
    overlay.dataset.hasKeyHandler = '1';
    this.keyHandler = onKey;
    closeBtn.focus({ preventScroll: true });

    // Idle hold, then close so the cabinet is never blocked for long.
    this.autoCloseTimer = window.setTimeout(() => {
      if (this.activeModal !== overlay) return;
      if (this.counting) {
        finish();
        this.autoCloseTimer = window.setTimeout(finish, 1200);
        return;
      }
      finish();
    }, reduced ? 900 : meta.duration + 900);
  }

  private keyHandler: ((e: KeyboardEvent) => void) | null = null;

  public isTakeoverOpen(): boolean {
    return this.activeModal !== null;
  }

  public dismiss(): void {
    this.dismissModal();
  }

  private dismissModal(): void {
    if (this.counterTween) {
      this.counterTween.kill();
      this.counterTween = null;
    }
    if (this.rollupTimer) {
      window.clearInterval(this.rollupTimer);
      this.rollupTimer = 0;
    }
    if (this.autoCloseTimer) {
      window.clearTimeout(this.autoCloseTimer);
      this.autoCloseTimer = 0;
    }
    this.counting = false;
    sound.stop('coin-fountain-loop');
    this.activeTier = 'none';
    if (this.keyHandler) {
      document.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    if (this.activeModal) {
      this.activeModal.remove();
      this.activeModal = null;
    }
  }
}

export const vfx = new DopamineVFX();
