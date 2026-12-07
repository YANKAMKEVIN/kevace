import { describe, expect, it } from 'vitest';
import { CHARGE_SWEET, chargeGauge, hittable, incoming, landingCue } from '../src/render/reading';
import type { BallState } from '../src/match/types';

const ball = (o: Partial<BallState>): BallState => ({
  x: 0, y: 5, z: 1, vx: 0, vy: -20, vz: 0, spin: 0, mods: {} as BallState['mods'], hitter: 1, bounces: 0,
  firstBounce: null, serve: false, live: true, special: false, heavy: 0, push: 0, speed0: 20, ...o,
} as BallState);

describe('lire le jeu (1.5)', () => {
  it('la cible de rebond se resserre et se renforce à l’approche du rebond', () => {
    const far = landingCue(1.2)!;
    const near = landingCue(0.1)!;
    expect(near.r).toBeLessThan(far.r);
    expect(near.alpha).toBeGreaterThan(far.alpha);
    expect(landingCue(0)).toBeNull();
    expect(landingCue(3)).toBeNull();
  });

  it('la jauge de charge se remplit et passe en « Parfait » à partir de 0,35 s', () => {
    expect(chargeGauge(0).fill).toBe(0);
    expect(chargeGauge(1).fill).toBe(1);
    expect(chargeGauge(CHARGE_SWEET - 0.01).sweet).toBe(false);
    expect(chargeGauge(CHARGE_SWEET).sweet).toBe(true);
  });

  it('frappable : à portée et à bonne hauteur seulement', () => {
    expect(hittable(1, 1.3, 1)).toBe(true);
    expect(hittable(1.5, 1.3, 1)).toBe(false);
    expect(hittable(1, 1.3, 0.02)).toBe(false);
    expect(hittable(1, 1.3, 3)).toBe(false);
  });

  it('la cible ne s’affiche que pour une balle adverse qui arrive, avant son rebond', () => {
    expect(incoming(ball({}), 0)).toBe(true);
    expect(incoming(ball({ hitter: 0 }), 0)).toBe(false);
    expect(incoming(ball({ hitter: -1 }), 0)).toBe(false);
    expect(incoming(ball({ bounces: 1 }), 0)).toBe(false);
    expect(incoming(ball({ vy: 20 }), 0)).toBe(false);
    expect(incoming(ball({ hitter: 0, vy: 20 }), 1)).toBe(true);
    expect(incoming(ball({ live: false }), 0)).toBe(false);
  });
});
