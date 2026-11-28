import { describe, expect, it } from 'vitest';
import { gravityOf, inRallyArea, inServiceBox, predict, predictBounce, stepBall } from '../src/match/ball';
import { newBall, NO_MODS } from '../src/match/types';
import { SURFACES } from '../src/data/venues';
import { HALF_L, HALF_W, NET_H, SERVICE_Y } from '../src/match/constants';
import { planServe, planShot, solveShot } from '../src/match/shots';
import { Rng } from '../src/core/rng';
import { playerById } from '../src/data/players';

const dur = SURFACES.dur;

describe('balle', () => {
  it('le lift alourdit la balle, le slice la fait flotter', () => {
    expect(gravityOf(1)).toBeGreaterThan(gravityOf(0));
    expect(gravityOf(-1)).toBeLessThan(gravityOf(0));
  });

  it('rebondit en perdant de la hauteur selon la surface', () => {
    const heights: Record<string, number> = {};
    for (const s of ['terre', 'gazon'] as const) {
      const b = { ...newBall(), z: 2, vz: 0, vy: 10 };
      let bounced = false;
      let apex = 0;
      for (let i = 0; i < 600; i++) {
        const r = stepBall(b, SURFACES[s], 1 / 120, true);
        if (r === 'bounce') bounced = true;
        if (bounced) apex = Math.max(apex, b.z);
        if (bounced && b.vz < 0) break;
      }
      heights[s] = apex;
    }
    expect(heights.terre).toBeGreaterThan(heights.gazon!);
  });

  it('touche le filet quand elle passe trop bas', () => {
    const b = { ...newBall(), y: -3, z: 0.5, vy: 20, vz: 0 };
    let hit = false;
    for (let i = 0; i < 60; i++) if (stepBall(b, dur) === 'net') hit = true;
    expect(hit).toBe(true);
    expect(b.y).toBeLessThan(0);
  });

  it('passe au-dessus du filet quand elle est haute', () => {
    const b = { ...newBall(), y: -3, z: 2, vy: 20, vz: 1 };
    for (let i = 0; i < 40; i++) expect(stepBall(b, dur)).not.toBe('net');
    expect(b.y).toBeGreaterThan(0);
  });

  it('zones de jeu : couloirs de simple et ligne de fond', () => {
    expect(inRallyArea(0, 5, 1)).toBe(true);
    expect(inRallyArea(HALF_W + 0.02, 5, 1)).toBe(true);
    expect(inRallyArea(HALF_W + 0.3, 5, 1)).toBe(false);
    expect(inRallyArea(0, HALF_L + 0.3, 1)).toBe(false);
    expect(inRallyArea(0, -5, 1)).toBe(false);
    expect(inRallyArea(0, -5, 0)).toBe(true);
  });

  it('carré de service en diagonale', () => {
    // Serveur du bas, côté droit (égalité) : carré gauche adverse.
    expect(inServiceBox(-2, 4, 0, true)).toBe(true);
    expect(inServiceBox(2, 4, 0, true)).toBe(false);
    expect(inServiceBox(2, 4, 0, false)).toBe(true);
    expect(inServiceBox(-2, SERVICE_Y + 0.5, 0, true)).toBe(false);
    // Serveur du haut, côté égalité : carré droit (x > 0) du bas.
    expect(inServiceBox(2, -4, 1, true)).toBe(true);
    expect(inServiceBox(-2, -4, 1, true)).toBe(false);
  });

  it('la prédiction concorde avec la simulation', () => {
    const b = { ...newBall(), y: -10, z: 1, vy: 18, vz: 4, spin: 0.5 };
    const bounce = predictBounce(b, dur)!;
    const pts = predict(b, dur, 3, 1);
    const first = pts.find((p) => p.bounces === 1)!;
    expect(Math.abs(first.y - bounce.y)).toBeLessThan(0.3);
  });
});

describe('résolution des coups', () => {
  const stats = playerById('kev').stats;
  for (const type of ['lift', 'slice', 'lob'] as const) {
    it(`atteint la cible visée (${type})`, () => {
      const plan = planShot({ side: 0, type, aimX: 0.5, aimY: 0.3, q: 1, stats, skill: 2, from: { x: 0, y: -11, z: 1 }, volley: false, special: null, incoming: 15 }, new Rng(1));
      const v = solveShot({ x: 0, y: -11, z: 1 }, plan, dur);
      const b = { ...newBall(), y: -11, z: 1, vx: v.vx, vy: v.vy, vz: v.vz, spin: plan.spin, mods: plan.mods };
      const land = predictBounce(b, dur)!;
      expect(land).not.toBeNull();
      expect(Math.hypot(land.x - plan.target.x, land.y - plan.target.y)).toBeLessThan(0.6);
      expect(v.netZ).toBeGreaterThan(NET_H);
    });
  }

  it('la balle courbe (Mirage) est corrigée pour retomber sur la cible', () => {
    const plan = planShot({ side: 0, type: 'lift', aimX: 0.8, aimY: 0.5, q: 1, stats, skill: 2, from: { x: 0, y: -11, z: 1 }, volley: false, special: 'mirage', incoming: 15 }, new Rng(3));
    expect(plan.mods.curve).not.toBe(0);
    const v = solveShot({ x: 0, y: -11, z: 1 }, plan, dur);
    const land = predictBounce({ ...newBall(), y: -11, z: 1, vx: v.vx, vy: v.vy, vz: v.vz, spin: plan.spin, mods: plan.mods }, dur)!;
    expect(Math.abs(land.x - plan.target.x)).toBeLessThan(0.6);
  });

  it('un mauvais timing disperse davantage', () => {
    const spread = (q: number): number => {
      const r = new Rng(9);
      let s = 0;
      for (let i = 0; i < 200; i++) {
        const p = planShot({ side: 0, type: 'lift', aimX: 0, aimY: 0, q, stats, skill: 1, from: { x: 0, y: -11, z: 1 }, volley: false, special: null, incoming: 15 }, r);
        s += Math.abs(p.target.x);
      }
      return s / 200;
    };
    expect(spread(0)).toBeGreaterThan(spread(1) * 1.5);
  });

  it('smash sur balle haute, amorti avec slice vers l’arrière', () => {
    const r = new Rng(2);
    const smash = planShot({ side: 0, type: 'lift', aimX: 0, aimY: 0, q: 1, stats, skill: 1, from: { x: 0, y: -3, z: 2.8 }, volley: true, special: null, incoming: 10 }, r);
    expect(smash.kind).toBe('smash');
    const drop = planShot({ side: 0, type: 'slice', aimX: 0, aimY: -1, q: 1, stats, skill: 1, from: { x: 0, y: -11, z: 1 }, volley: false, special: null, incoming: 10 }, r);
    expect(drop.kind).toBe('amorti');
    expect(Math.abs(drop.target.y)).toBeLessThan(4.5);
  });

  it('le service vise le bon carré', () => {
    for (const [side, deuce, sign] of [
      [0, true, -1],
      [0, false, 1],
      [1, true, 1],
      [1, false, -1],
    ] as const) {
      const p = planServe({ side, deuce, type: 'lob', aimX: 0, q: 1, stats, skill: 2, special: null }, new Rng(4));
      expect(Math.sign(p.target.x)).toBe(sign);
      expect(Math.sign(p.target.y)).toBe(side === 0 ? 1 : -1);
    }
  });

  it('les coups signature ont leur identité', () => {
    const r = new Rng(5);
    const base = { side: 0 as const, type: 'lift' as const, aimX: 0.5, aimY: 0, q: 1, stats, skill: 1, from: { x: 0, y: -11, z: 1 }, volley: false, incoming: 15 };
    expect(planShot({ ...base, special: 'seisme' }, r).speed).toBeGreaterThan(planShot({ ...base, special: null }, r).speed);
    expect(planShot({ ...base, special: 'vague' }, r).mods.bounceMul).toBeLessThan(1);
    expect(planShot({ ...base, special: 'rebond' }, r).mods.bounceMul).toBeGreaterThan(1);
    expect(planShot({ ...base, special: 'flamme' }, r).push).toBeGreaterThan(0);
    expect(planShot({ ...base, special: 'feinte' }, r).mods.dip).toBeGreaterThan(0);
    expect(planShot({ ...base, special: 'plume' }, r).mods.runAway).not.toBe(0);
    expect(NO_MODS.curve).toBe(0);
  });
});
