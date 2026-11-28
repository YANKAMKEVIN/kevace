/** Commandes tactiles : joystick virtuel flottant à gauche, boutons de frappe à droite. */
import type { Input } from './input';
import type { ShotType } from '../match/types';

export function mountTouch(root: HTMLElement, input: Input, leftHanded: boolean): () => void {
  const wrap = document.createElement('div');
  wrap.className = `touch ${leftHanded ? 'gaucher' : ''}`;
  wrap.innerHTML = `
    <div class="stick-zone" data-testid="stick"><div class="stick-base"><div class="stick-knob"></div></div></div>
    <div class="shot-pad">
      <button class="shot lob" data-shot="lob" aria-label="Lob">Lob</button>
      <button class="shot slice" data-shot="slice" aria-label="Slice">Slice</button>
      <button class="shot lift" data-shot="lift" aria-label="Frappe" data-testid="touch-lift">Frappe</button>
      <button class="shot soleil" data-special="1" aria-label="Coup signature" data-testid="touch-special">☀</button>
    </div>`;
  root.appendChild(wrap);
  const zone = wrap.querySelector<HTMLElement>('.stick-zone')!;
  const base = wrap.querySelector<HTMLElement>('.stick-base')!;
  const knob = wrap.querySelector<HTMLElement>('.stick-knob')!;
  let stickId: number | null = null;
  let ox = 0;
  let oy = 0;
  const R = 56;
  const setKnob = (dx: number, dy: number): void => {
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const onDown = (e: PointerEvent): void => {
    if (stickId !== null) return;
    stickId = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    const r = zone.getBoundingClientRect();
    ox = e.clientX;
    oy = e.clientY;
    base.style.left = `${e.clientX - r.left}px`;
    base.style.top = `${e.clientY - r.top}px`;
    base.classList.add('active');
    input.lastDevice = 'tactile';
  };
  const onMove = (e: PointerEvent): void => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    setKnob(dx, dy);
    const k = (v: number): number => (Math.abs(v) < 0.18 ? 0 : v);
    input.touch.ax = k(dx / R);
    input.touch.ay = k(dy / R);
  };
  const onUp = (e: PointerEvent): void => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    input.touch.ax = 0;
    input.touch.ay = 0;
    setKnob(0, 0);
    base.classList.remove('active');
  };
  zone.addEventListener('pointerdown', onDown);
  zone.addEventListener('pointermove', onMove);
  zone.addEventListener('pointerup', onUp);
  zone.addEventListener('pointercancel', onUp);
  for (const b of wrap.querySelectorAll<HTMLButtonElement>('.shot')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.classList.add('down');
      if (b.dataset.special) input.touchSpecial();
      else input.touchPress(b.dataset.shot as ShotType);
    });
    const up = (): void => {
      b.classList.remove('down');
      if (!b.dataset.special) input.touchRelease();
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
  }
  return () => wrap.remove();
}

export function setSpecialReady(root: HTMLElement, ready: boolean, armed: boolean): void {
  const b = root.querySelector<HTMLElement>('.shot.soleil');
  if (!b) return;
  b.classList.toggle('ready', ready);
  b.classList.toggle('armed', armed);
}
