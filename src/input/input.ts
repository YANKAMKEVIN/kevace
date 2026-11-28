/**
 * Entrées : clavier (un ou deux joueurs), manettes et commandes tactiles,
 * fusionnées en un état par joueur (axes + fronts montants des boutons).
 */
import type { ShotType } from '../match/types';

export interface PadState {
  /** Axes écran : x droite, y bas, dans [-1, 1]. */
  ax: number;
  ay: number;
  press: ShotType | null;
  hold: boolean;
  special: boolean;
  pause: boolean;
}

const emptyPad = (): PadState => ({ ax: 0, ay: 0, press: null, hold: false, special: false, pause: false });

type Binding = { up: string[]; down: string[]; left: string[]; right: string[]; lift: string[]; slice: string[]; lob: string[]; special: string[] };

const SOLO: Binding = {
  up: ['KeyW', 'KeyZ', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'KeyQ', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  lift: ['KeyJ', 'KeyF', 'Numpad1'],
  slice: ['KeyK', 'KeyG', 'Numpad2'],
  lob: ['KeyL', 'KeyH', 'Numpad3'],
  special: ['Space', 'KeyI', 'KeyT'],
};
const DUO_P1: Binding = { up: ['KeyW', 'KeyZ'], down: ['KeyS'], left: ['KeyA', 'KeyQ'], right: ['KeyD'], lift: ['KeyF'], slice: ['KeyG'], lob: ['KeyH'], special: ['KeyT'] };
const DUO_P2: Binding = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], lift: ['KeyJ', 'Numpad1'], slice: ['KeyK', 'Numpad2'], lob: ['KeyL', 'Numpad3'], special: ['KeyI', 'Numpad0'] };

export class Input {
  private down = new Set<string>();
  private edges = new Set<string>();
  /** État tactile écrit par les commandes à l'écran (joueur 1). */
  touch = emptyPad();
  private touchEdges: { press: ShotType | null; special: boolean; pause: boolean } = { press: null, special: false, pause: false };
  private padPrev: boolean[][] = [[], [], [], []];
  duo = false;
  lastDevice: 'clavier' | 'tactile' | 'manette' = 'clavier';

  constructor(target: Window | null = typeof window !== 'undefined' ? window : null) {
    if (!target) return;
    target.addEventListener('keydown', (e) => {
      const ev = e as KeyboardEvent;
      if ((ev.target as HTMLElement | null)?.tagName === 'INPUT') return;
      if (!this.down.has(ev.code)) this.edges.add(ev.code);
      this.down.add(ev.code);
      this.lastDevice = 'clavier';
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code) && document.body.dataset.screen === 'match') ev.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.down.delete((e as KeyboardEvent).code));
    target.addEventListener('blur', () => this.down.clear());
  }

  /** Simule une touche (tests). */
  key(code: string, isDown: boolean): void {
    if (isDown) {
      if (!this.down.has(code)) this.edges.add(code);
      this.down.add(code);
    } else this.down.delete(code);
  }

  touchPress(type: ShotType): void {
    this.touchEdges.press = type;
    this.touch.hold = true;
    this.lastDevice = 'tactile';
  }
  touchRelease(): void {
    this.touch.hold = false;
  }
  touchSpecial(): void {
    this.touchEdges.special = true;
  }
  touchPause(): void {
    this.touchEdges.pause = true;
  }

  private any(codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }
  private edge(codes: string[]): boolean {
    return codes.some((c) => this.edges.has(c));
  }

  private fromKeys(b: Binding): PadState {
    const s = emptyPad();
    s.ax = (this.any(b.right) ? 1 : 0) - (this.any(b.left) ? 1 : 0);
    s.ay = (this.any(b.down) ? 1 : 0) - (this.any(b.up) ? 1 : 0);
    s.press = this.edge(b.lift) ? 'lift' : this.edge(b.slice) ? 'slice' : this.edge(b.lob) ? 'lob' : null;
    s.hold = this.any(b.lift) || this.any(b.slice) || this.any(b.lob);
    s.special = this.edge(b.special);
    return s;
  }

  private fromGamepad(i: number): PadState | null {
    const gps = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = gps[i];
    if (!gp) return null;
    const prev = this.padPrev[i]!;
    const btn = (k: number): boolean => !!gp.buttons[k]?.pressed;
    const edge = (k: number): boolean => btn(k) && !prev[k];
    const s = emptyPad();
    const dz = (v: number): number => (Math.abs(v) < 0.2 ? 0 : v);
    s.ax = dz(gp.axes[0] ?? 0) + (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0);
    s.ay = dz(gp.axes[1] ?? 0) + (btn(13) ? 1 : 0) - (btn(12) ? 1 : 0);
    s.press = edge(0) ? 'lift' : edge(2) ? 'slice' : edge(3) || edge(1) ? 'lob' : null;
    s.hold = btn(0) || btn(1) || btn(2) || btn(3);
    s.special = edge(4) || edge(5) || edge(7);
    s.pause = edge(9);
    this.padPrev[i] = gp.buttons.map((b) => b.pressed);
    if (s.press || s.ax || s.ay) this.lastDevice = 'manette';
    return s;
  }

  /** État fusionné d'un joueur pour cette image (consomme les fronts). */
  read(player: 0 | 1): PadState {
    const keys = this.fromKeys(this.duo ? (player === 0 ? DUO_P1 : DUO_P2) : SOLO);
    const gp = this.fromGamepad(player);
    const s = keys;
    if (gp) {
      if (Math.abs(gp.ax) > Math.abs(s.ax)) s.ax = gp.ax;
      if (Math.abs(gp.ay) > Math.abs(s.ay)) s.ay = gp.ay;
      s.press = s.press ?? gp.press;
      s.hold = s.hold || gp.hold;
      s.special = s.special || gp.special;
      s.pause = gp.pause;
    }
    if (player === 0) {
      if (Math.abs(this.touch.ax) > Math.abs(s.ax)) s.ax = this.touch.ax;
      if (Math.abs(this.touch.ay) > Math.abs(s.ay)) s.ay = this.touch.ay;
      s.press = s.press ?? this.touchEdges.press;
      s.hold = s.hold || this.touch.hold;
      s.special = s.special || this.touchEdges.special;
      s.pause = s.pause || this.touchEdges.pause;
    }
    // Touche pause clavier : lue une seule fois par image (sinon en duo elle basculerait deux fois).
    if (player === 0 && this.edge(['Escape', 'KeyP'])) s.pause = true;
    return s;
  }

  /** À appeler une fois par image, après lecture des deux joueurs. */
  endFrame(): void {
    this.edges.clear();
    this.touchEdges = { press: null, special: false, pause: false };
  }

  pressedKey(code: string): boolean {
    return this.edges.has(code);
  }
}
