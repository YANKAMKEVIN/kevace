import { describe, expect, it } from 'vitest';
import { ARRET_S, ECHANGE_VISIBLE, eclats, forceFrappe, natureFrappe, onde, ONDE_S, palierEchange } from '../src/render/impact';
import { Fx } from '../src/render/fx';

describe('la frappe se sent', () => {
  it('la force grandit avec la vitesse et les coups marquants frappent plus fort', () => {
    expect(forceFrappe(60, 'normal')).toBeLessThan(forceFrappe(150, 'normal'));
    expect(forceFrappe(100, 'parfait')).toBeGreaterThan(forceFrappe(100, 'normal'));
    expect(forceFrappe(100, 'signature')).toBeGreaterThan(forceFrappe(100, 'smash'));
    for (const k of [0, 80, 400]) {
      const f = forceFrappe(k, 'signature');
      expect(f).toBeGreaterThanOrEqual(0.25);
      expect(f).toBeLessThanOrEqual(1);
    }
    expect(eclats(1)).toBeGreaterThan(eclats(0.25));
  });

  it("l'onde s'ouvre en décélérant et s'éteint", () => {
    expect(onde(0)).toEqual({ r: 0, a: 1 });
    expect(onde(ONDE_S).a).toBe(0);
    expect(onde(ONDE_S).r).toBe(1);
    expect(onde(ONDE_S / 2).r).toBeGreaterThan(0.5);
  });

  it("l'arrêt sur frappe est réservé aux coups marquants et reste bref", () => {
    expect(ARRET_S.normal).toBe(0);
    expect(natureFrappe('drive', true)).toBe('parfait');
    expect(natureFrappe('smash', false)).toBe('smash');
    expect(natureFrappe('special', true)).toBe('signature');
    for (const v of Object.values(ARRET_S)) expect(v).toBeLessThanOrEqual(0.12);
  });

  it("le compteur d'échange apparaît quand il dure, puis se dore", () => {
    expect(palierEchange(ECHANGE_VISIBLE - 1)).toBeNull();
    expect(palierEchange(4)).toEqual({ texte: 'Échange · 4', niveau: 1 });
    expect(palierEchange(10)?.niveau).toBe(2);
    expect(palierEchange(17)).toEqual({ texte: 'Échange fou · 17', niveau: 3 });
  });

  it("l'impact laisse une onde et des éclats, sans éclats en mouvement réduit", () => {
    const fx = new Fx();
    fx.impact(0, 0, 1, 1, '#fff');
    expect(fx.rings).toHaveLength(1);
    expect(fx.count).toBe(eclats(1));
    fx.update(ONDE_S + 0.01);
    expect(fx.rings).toHaveLength(0);
    const calme = new Fx();
    calme.impact(0, 0, 1, 1, '#fff', true);
    expect(calme.rings).toHaveLength(1);
    expect(calme.count).toBe(0);
  });
});
