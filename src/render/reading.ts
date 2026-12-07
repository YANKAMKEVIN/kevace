/**
 * Lire le jeu (version 1.5) : comme dans les bons jeux de tennis mobiles, le court montre au joueur
 * où la balle va rebondir (cible qui se resserre), sa zone de frappe (anneau qui s'allume quand la
 * balle est à portée) et la charge de son coup (arc qui se remplit, doré dans la fenêtre « Parfait »).
 * Les courbes sont des fonctions pures, testées dans tests/reading.test.ts.
 */
import { predictBounce } from '../match/ball';
import type { MatchEngine } from '../match/engine';
import { reachOf } from '../match/player';
import type { BallState } from '../match/types';
import type { Side } from '../match/scoring';
import type { Camera } from './camera';
import { CREAM, SUN } from './theme';

type Ctx = CanvasRenderingContext2D;

/** Durée de charge idéale (s) : au-delà de 0,35 s la frappe est pleine (voir engine.ts, 0,42 s). */
export const CHARGE_FULL = 0.42;
export const CHARGE_SWEET = 0.35;

/** Cible de rebond selon le temps restant avant le rebond (s) : rayon (m) et opacité. */
export function landingCue(tLeft: number): { r: number; alpha: number } | null {
  if (tLeft <= 0 || tLeft > 2.5) return null;
  const k = Math.min(1, tLeft / 1.2);
  return { r: 0.32 + k * 0.9, alpha: 0.95 - k * 0.5 };
}

/** Jauge de charge : remplissage (0 → 1) et vrai dans la fenêtre « Parfait ». */
export function chargeGauge(t: number): { fill: number; sweet: boolean } {
  const fill = Math.max(0, Math.min(1, t / CHARGE_FULL));
  return { fill, sweet: t >= CHARGE_SWEET };
}

/** La balle est-elle frappable (même règle de hauteur que le moteur, hors smash) ? */
export function hittable(d: number, reach: number, z: number): boolean {
  return d <= reach && z > 0.08 && z < 2.45;
}

/** La balle vient-elle vers ce côté (et peut-on prévoir son rebond) ? */
export function incoming(b: BallState, side: Side): boolean {
  if (!b.live || b.hitter === -1 || b.hitter === side || b.bounces > 0) return false;
  return side === 0 ? b.vy < 0 : b.vy > 0;
}

/** Ellipse au sol (cercle de rayon r autour de x, y) projetée. */
function groundRing(ctx: Ctx, cam: Camera, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const p = cam.project(x + Math.cos(a) * r, y + Math.sin(a) * r, 0);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
}

/** Arc au sol de 0 à `fill` tour, en partant de l'avant du joueur. */
function groundArc(ctx: Ctx, cam: Camera, x: number, y: number, r: number, fill: number, side: Side): void {
  const start = side === 0 ? Math.PI / 2 : -Math.PI / 2;
  const n = Math.max(2, Math.round(28 * fill));
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = start + (i / n) * fill * Math.PI * 2;
    const p = cam.project(x + Math.cos(a) * r, y + Math.sin(a) * r, 0);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
}

export class Reading {
  /** Côtés joués par un humain (les aides ne s'affichent que pour eux). */
  humans: [boolean, boolean] = [true, false];
  enabled = true;
  private key = '';
  private bounce: { x: number; y: number; at: number } | null = null;

  reset(): void {
    this.key = '';
    this.bounce = null;
  }

  /** Dessiné au sol, sous les joueurs et la balle. */
  draw(ctx: Ctx, cam: Camera, eng: MatchEngine, time: number): void {
    if (!this.enabled) return;
    const b = eng.ball;
    ctx.save();
    ctx.lineCap = 'round';
    for (const side of [0, 1] as Side[]) {
      if (!this.humans[side]) continue;
      const p = eng.players[side];
      this.drawLanding(ctx, cam, eng, side, time);
      // Zone de frappe : visible quand la balle arrive dans mon camp, allumée quand elle est à portée.
      const mine = b.live && b.hitter !== -1 && b.hitter !== side && (side === 0 ? b.y < 0 : b.y > 0);
      const reach = reachOf(p);
      if (mine) {
        const hot = hittable(Math.hypot(b.x - p.x, b.y - p.y), reach, b.z) && !(b.serve && b.bounces === 0);
        groundRing(ctx, cam, p.x, p.y, reach);
        ctx.fillStyle = hot ? 'rgba(242,182,50,0.28)' : 'rgba(244,234,210,0.08)';
        ctx.fill();
        ctx.strokeStyle = hot ? SUN : 'rgba(244,234,210,0.55)';
        ctx.lineWidth = hot ? 3 : 1.5;
        ctx.stroke();
      }
      if (p.charge) {
        const g = chargeGauge(p.charge.t);
        ctx.strokeStyle = 'rgba(42,29,23,0.45)';
        ctx.lineWidth = 6;
        groundRing(ctx, cam, p.x, p.y, reach * 0.62);
        ctx.stroke();
        ctx.strokeStyle = g.sweet ? '#fff3b0' : CREAM;
        ctx.lineWidth = g.sweet ? 6 : 4;
        if (g.sweet) {
          ctx.shadowColor = SUN;
          ctx.shadowBlur = 12;
        }
        groundArc(ctx, cam, p.x, p.y, reach * 0.62, g.fill, side);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }
    ctx.restore();
  }

  private drawLanding(ctx: Ctx, cam: Camera, eng: MatchEngine, side: Side, time: number): void {
    const b = eng.ball;
    if (!incoming(b, side)) return;
    const key = `${b.hitter}:${b.speed0.toFixed(3)}:${b.serve}`;
    if (key !== this.key) {
      this.key = key;
      const pb = predictBounce(b, eng.surf);
      this.bounce = pb ? { x: pb.x, y: pb.y, at: time + pb.t } : null;
    }
    if (!this.bounce) return;
    const cue = landingCue(this.bounce.at - time);
    if (!cue) return;
    const { x, y } = this.bounce;
    ctx.globalAlpha = cue.alpha;
    groundRing(ctx, cam, x, y, cue.r);
    ctx.fillStyle = 'rgba(242,182,50,0.18)';
    ctx.fill();
    ctx.strokeStyle = SUN;
    ctx.lineWidth = 4;
    ctx.stroke();
    groundRing(ctx, cam, x, y, 0.16);
    ctx.fillStyle = CREAM;
    ctx.fill();
    // repères en croix
    ctx.strokeStyle = 'rgba(244,234,210,0.9)';
    ctx.lineWidth = 2;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = cam.project(x + dx * (cue.r + 0.12), y + dy * (cue.r + 0.12), 0);
      const c = cam.project(x + dx * (cue.r + 0.42), y + dy * (cue.r + 0.42), 0);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
