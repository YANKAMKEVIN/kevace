import { DOUBLES_HALF_W, HALF_L, SERVICE_Y } from './constants';
import type { Intent, ShotKind, ShotType } from './types';
import type { Side } from './scoring';
import type { PlayerDef, Stats } from '../data/players';
import { approach, clamp } from '../core/math';

export interface PlayerStats {
  points: number;
  aces: number;
  doubleFaults: number;
  winners: number;
  errors: number;
  maxServe: number;
  specials: number;
  perfects: number;
  firstServesIn: number;
  firstServes: number;
}

export interface PlayerRt {
  side: Side;
  def: PlayerDef;
  stats: Stats;
  skill: number;
  human: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Frappe en préparation (bouton enfoncé avant l'arrivée de la balle). */
  charge: { type: ShotType; t: number } | null;
  /** Coup signature armé pour la prochaine frappe. */
  armed: boolean;
  /** Jauge Soleil (0..100). */
  meter: number;
  /** Animation de frappe en cours (secondes restantes). */
  swingT: number;
  swingKind: ShotKind;
  swingHand: 'coup-droit' | 'revers';
  /** Plongeon : temps restant au sol, direction. */
  diveT: number;
  diveDir: number;
  /** Phase de course (animation des jambes). */
  run: number;
  /** Célébration / déception à la fin du point (secondes). */
  moodT: number;
  mood: 'joie' | 'rage' | null;
  st: PlayerStats;
}

export function newStats(): PlayerStats {
  return { points: 0, aces: 0, doubleFaults: 0, winners: 0, errors: 0, maxServe: 0, specials: 0, perfects: 0, firstServesIn: 0, firstServes: 0 };
}

export function newPlayer(side: Side, def: PlayerDef, stats: Stats, skill: number, human: boolean): PlayerRt {
  return {
    side, def, stats, skill, human,
    x: 0, y: side === 0 ? -HALF_L - 0.8 : HALF_L + 0.8, vx: 0, vy: 0,
    charge: null, armed: false, meter: 0,
    swingT: 0, swingKind: 'lift', swingHand: 'coup-droit',
    diveT: 0, diveDir: 0, run: 0, moodT: 0, mood: null,
    st: newStats(),
  };
}

export const maxSpeed = (p: PlayerRt): number => 3.7 + p.stats.speed * 0.34;
export const reachOf = (p: PlayerRt): number => 1.12 + p.stats.touch * 0.025 + p.def.height * 0.12;

/** Le joueur fait face au filet : sa droite écran dépend de son camp. */
export function forehandSide(p: PlayerRt, ballX: number): 'coup-droit' | 'revers' {
  const right = p.side === 0 ? ballX > p.x : ballX < p.x;
  return right !== p.def.lefty ? 'coup-droit' : 'revers';
}

/** Déplacement selon l'intention (accélération bornée), avec limites du camp. */
export function movePlayer(p: PlayerRt, it: Intent, dt: number, lockY: number | null, xBand: [number, number] | null): void {
  let max = maxSpeed(p);
  if (p.diveT > 0) {
    p.diveT -= dt;
    p.vx *= 0.9;
    p.vy *= 0.9;
    max = 0;
  } else if (p.swingT > 0) max *= 0.35;
  else if (p.charge && p.charge.t > 0.12) max *= 0.5;
  const dirY = p.side === 0 ? 1 : -1;
  let mx = it.mx;
  let my = it.my;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  const tvx = mx * max;
  const tvy = my * dirY * max;
  const acc = 34 * dt;
  if (p.diveT <= 0) {
    p.vx = approach(p.vx, tvx, acc);
    p.vy = approach(p.vy, tvy, acc);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const lim = DOUBLES_HALF_W + 3.2;
  p.x = clamp(p.x, xBand ? xBand[0] : -lim, xBand ? xBand[1] : lim);
  if (lockY !== null) p.y = lockY;
  else if (p.side === 0) p.y = clamp(p.y, -HALF_L - 5.5, -0.6);
  else p.y = clamp(p.y, 0.6, HALF_L + 5.5);
  const sp = Math.hypot(p.vx, p.vy);
  p.run += sp * dt * 2.2;
  if (p.swingT > 0) p.swingT = Math.max(0, p.swingT - dt);
  if (p.moodT > 0) p.moodT = Math.max(0, p.moodT - dt);
}

/** Position de replacement par défaut (fond de court, ou filet pour les volleyeurs avancés). */
export function homeSpot(p: PlayerRt, atNet: boolean): { x: number; y: number } {
  const dirY = p.side === 0 ? -1 : 1;
  return { x: 0, y: dirY * (atNet ? SERVICE_Y - 2.2 : HALF_L + 0.9) };
}
