import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { sound } from './sound';
import type { WinTier } from './types';

const TIER_LABELS: Record<Exclude<WinTier, 'none'>, { title: string; accent: string }> = {
  nice: { title: 'NICE WIN!', accent: '#00f5a0' },
  big: { title: 'BIG WIN!', accent: '#ffd000' },
  mega: { title: 'MEGA WIN!', accent: '#ff2e93' },
  giga: { title: 'GIGA JACKPOT!', accent: '#00f5ff' }
};

class DopamineVFX {
  private activeModal: HTMLElement | null = null;

  public shake(target: HTMLElement, intensity: 'light' | 'medium' | 'heavy' = 'medium'): void {
    const px = intensity === 'heavy' ? 14 : intensity === 'medium' ? 8 : 4;
    const duration = intensity === 'heavy' ? 0.45 : 0.28;
    gsap.killTweensOf(target, 'x,y');
    gsap.fromTo(
      target,
      { x: -px, y: px * 0.5 },
      {
        x: 0,
        y: 0,
        duration,
        ease: 'elastic.out(1.4, 0.25)',
        clearProps: 'transform'
      }
    );
  }

  public coinFountain(origin: { x?: number; y?: number } = {}, count = 75): void {
    const x = origin.x ?? 0.5;
    const y = origin.y ?? 0.65;
    try {
      confetti({
        particleCount: count,
        spread: 85,
        startVelocity: 48,
        origin: { x, y },
        colors: ['#ffd000', '#ffe875', '#ff2e93', '#00f5ff', '#00f5a0']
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
    el.style.color = opts.color ?? '#ffd000';
    el.style.textShadow = '0 2px 10px rgba(0, 0, 0, 0.85), 0 0 18px currentColor';
    el.style.zIndex = '50';

    if (getComputedStyle(target).position === 'static') {
      target.style.position = 'relative';
    }
    target.appendChild(el);

    gsap.to(el, {
      y: -58,
      scale: 1.15,
      opacity: 0,
      duration: 0.95,
      ease: 'power2.out',
      onComplete: () => el.remove()
    });
  }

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

    this.dismissModal();

    const meta = TIER_LABELS[tier];
    const overlay = document.createElement('div');
    overlay.className = 'fc-win-takeover';
    overlay.innerHTML = `
      <div class="fc-win-card" style="--tier-accent: ${meta.accent}">
        <div class="fc-win-badge">${meta.title}</div>
        <div class="fc-win-mult">${multiplier.toFixed(2)}x</div>
        <div class="fc-win-amount">F$0.00</div>
        <button type="button" class="fc-win-close">COLLECT</button>
      </div>
    `;
    document.body.appendChild(overlay);
    this.activeModal = overlay;

    const card = overlay.querySelector('.fc-win-card') as HTMLElement;
    const amountEl = overlay.querySelector('.fc-win-amount') as HTMLElement;
    const closeBtn = overlay.querySelector('.fc-win-close') as HTMLButtonElement;

    sound.play('big-win-fanfare');
    this.coinFountain({ x: 0.5, y: 0.6 }, tier === 'giga' ? 140 : 90);
    this.shake(document.body, tier === 'giga' || tier === 'mega' ? 'heavy' : 'medium');

    gsap.fromTo(
      card,
      { scale: 0.35, opacity: 0, rotate: -6 },
      { scale: 1, opacity: 1, rotate: 0, duration: 0.45, ease: 'back.out(1.7)' }
    );

    const counter = { val: 0 };
    gsap.to(counter, {
      val: payout,
      duration: tier === 'giga' ? 2.2 : 1.4,
      ease: 'power2.out',
      onUpdate: () => {
        amountEl.textContent = `F$${counter.val.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        })}`;
      }
    });

    const finish = () => {
      this.dismissModal();
      onComplete?.();
    };

    closeBtn.addEventListener('click', finish);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) finish();
    });
  }

  private dismissModal(): void {
    if (this.activeModal) {
      this.activeModal.remove();
      this.activeModal = null;
    }
  }
}

export const vfx = new DopamineVFX();
