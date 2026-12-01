/**
 * Main fantôme du premier match : elle tapote le bouton Frappe (ou la touche J au clavier),
 * le bouton est éclairé et le reste de l'écran assombri par un voile. Rien ici ne prend les
 * touchers (pointer-events: none) : on frappe « à travers » la main.
 * Le DOM n'est réécrit que quand l'étape change.
 */
import type { GuideStep } from '../match/guide';

const HAND = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z"/></svg>';

export class GuideOverlay {
  private veil: HTMLElement;
  private wrap: HTMLElement;
  private tip: HTMLElement;
  private hand: HTMLElement;
  private kind = '';
  private placed = false;

  constructor(private root: HTMLElement, private touch: boolean) {
    this.veil = document.createElement('div');
    this.veil.className = 'guide-veil';
    this.wrap = document.createElement('div');
    this.wrap.className = `guide ${touch ? 'g-touch' : 'g-keys'}`;
    this.wrap.dataset.testid = 'guide';
    this.wrap.setAttribute('role', 'status');
    this.wrap.innerHTML = `<p class="guide-tip"></p>${touch ? '' : '<kbd class="guide-key">J</kbd>'}<div class="guide-hand" data-testid="guide-hand">${HAND}</div>`;
    this.tip = this.wrap.querySelector('.guide-tip')!;
    this.hand = this.wrap.querySelector('.guide-hand')!;
    this.wrap.hidden = true;
    this.veil.hidden = true;
    root.append(this.veil, this.wrap);
  }

  /** Affiche l'étape (null : rien à montrer pour l'instant). */
  update(step: GuideStep | null): void {
    const kind = step?.kind ?? '';
    if (kind === this.kind) return;
    this.kind = kind;
    const on = !!step;
    this.wrap.hidden = !on;
    this.veil.hidden = !on;
    this.root.classList.toggle('guiding', on);
    if (!step) return;
    this.tip.textContent = step.text;
    if (!this.placed) this.place();
  }

  /** Pose la main sur le bouton Frappe (tactile) ; au clavier, elle reste sur la touche J dessinée. */
  place(): void {
    if (!this.touch) return;
    const b = this.root.querySelector<HTMLElement>('.shot.lift')?.getBoundingClientRect();
    if (!b || !b.width) return;
    const r = this.root.getBoundingClientRect();
    // Le bout du doigt (29, 7 sur 64) juste sous le mot « Frappe », qui reste lisible.
    const k = (this.hand.offsetWidth || 56) / 64;
    this.hand.style.left = `${b.left - r.left + b.width / 2 - 29 * k}px`;
    this.hand.style.top = `${b.top - r.top + b.height * 0.62 - 7 * k}px`;
    this.tip.style.right = `${Math.max(8, r.right - b.right)}px`;
    this.tip.style.bottom = `${r.bottom - b.top + 96}px`;
    this.placed = true;
  }

  /** Le joueur a frappé : la main s'efface pour de bon. */
  remove(): void {
    this.root.classList.remove('guiding');
    this.veil.remove();
    this.wrap.remove();
  }
}
