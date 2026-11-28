import { BALL_R, DT, G, HALF_L, HALF_W, LINE_TOL, NET_H, SERVICE_Y } from './constants';
import type { BallState } from './types';
import type { SurfaceDef } from '../data/venues';

/** Gravité effective : le lift fait plonger la balle, le slice la fait flotter. */
export function gravityOf(spin: number): number {
  return G * (1 + 0.32 * spin);
}

export type StepResult = 'none' | 'bounce' | 'net';

/**
 * Avance la balle d'un pas fixe. Renvoie 'bounce' si elle vient de rebondir,
 * 'net' si elle vient de toucher le filet.
 */
export function stepBall(b: BallState, surf: SurfaceDef, dt = DT, ignoreNet = false): StepResult {
  const descending = b.vz < 0;
  const g = gravityOf(b.spin) + (descending && b.bounces === 0 ? b.mods.dip : 0);
  const prevY = b.y;
  b.vx += (b.bounces === 0 ? b.mods.curve : b.mods.runAway) * dt;
  b.vz -= g * dt;
  // Légère traînée aérodynamique.
  const drag = 1 - 0.035 * dt;
  b.vx *= drag;
  b.vy *= drag;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  // Filet : traversée du plan y = 0 trop bas.
  if (!ignoreNet && (prevY < 0) !== (b.y < 0) && b.bounces === 0 && Math.abs(b.x) < HALF_W + 1.0) {
    if (b.z < NET_H + BALL_R) {
      b.y = prevY < 0 ? -0.05 : 0.05;
      b.vy *= -0.12;
      b.vx *= 0.3;
      b.vz = Math.min(b.vz, 0) * 0.3;
      return 'net';
    }
  }
  if (b.z <= BALL_R && b.vz < 0) {
    b.z = BALL_R;
    const grip = surf.grip;
    // Lift : rebond plus haut et accélération ; slice : rebond bas qui fuse.
    const cor = surf.cor * (1 + 0.18 * b.spin * grip) * b.mods.bounceMul;
    const keep = surf.keep * (1 + 0.07 * b.spin * grip) * b.mods.skidMul;
    b.vz = -b.vz * Math.max(0.25, Math.min(0.95, cor));
    b.vx *= keep;
    b.vy *= keep;
    b.spin *= 0.5;
    b.bounces++;
    if (b.vz < 0.6) b.vz = 0;
    return 'bounce';
  }
  return 'none';
}

/** La position de rebond est-elle bonne pour un échange (camp adverse du frappeur) ? */
export function inRallyArea(x: number, y: number, targetSide: 0 | 1): boolean {
  if (Math.abs(x) > HALF_W + LINE_TOL) return false;
  // Camp 0 = y < 0 (bas de l'écran), camp 1 = y > 0.
  return targetSide === 0 ? y < 0 && y >= -HALF_L - LINE_TOL : y > 0 && y <= HALF_L + LINE_TOL;
}

/**
 * Carré de service valide : en diagonale du serveur.
 * `serverSide` : camp du serveur ; `deuce` : service depuis la droite du serveur.
 */
export function inServiceBox(x: number, y: number, serverSide: 0 | 1, deuce: boolean): boolean {
  const targetSide = serverSide === 0 ? 1 : 0;
  const depthOk = targetSide === 1 ? y > 0 && y <= SERVICE_Y + LINE_TOL : y < 0 && y >= -SERVICE_Y - LINE_TOL;
  if (!depthOk) return false;
  // Le serveur du camp 0 à droite (x > 0) sert vers x < 0 côté adverse ; et inversement.
  const wantNeg = serverSide === 0 ? deuce : !deuce;
  return wantNeg ? x <= LINE_TOL && x >= -HALF_W - LINE_TOL : x >= -LINE_TOL && x <= HALF_W + LINE_TOL;
}

/** Échantillonne la trajectoire future (sans modifier la balle). */
export function predict(b: BallState, surf: SurfaceDef, maxT = 3, every = 2): { t: number; x: number; y: number; z: number; bounces: number }[] {
  const c: BallState = { ...b, mods: { ...b.mods } };
  const out: { t: number; x: number; y: number; z: number; bounces: number }[] = [];
  const n = Math.ceil(maxT / DT);
  for (let i = 1; i <= n; i++) {
    const r = stepBall(c, surf);
    if (r === 'net') break;
    if (i % every === 0) out.push({ t: i * DT, x: c.x, y: c.y, z: c.z, bounces: c.bounces });
    if (c.bounces >= 2) break;
    if (Math.abs(c.y) > HALF_L + 9) break;
  }
  return out;
}

/** Point de premier rebond prévu (ou null si filet / hors portée). */
export function predictBounce(b: BallState, surf: SurfaceDef): { x: number; y: number; t: number } | null {
  const c: BallState = { ...b, mods: { ...b.mods } };
  for (let i = 1; i < 600; i++) {
    const r = stepBall(c, surf);
    if (r === 'net') return null;
    if (r === 'bounce') return { x: c.x, y: c.y, t: i * DT };
  }
  return null;
}
