import { describe, expect, it } from 'vitest';
import { BEL_ECHANGE, Director, INTRO_S, PORTRAIT_ZOOM, REST_ZOOM, beauEchange, clampView, crowdLift, introView, restZoom, slowScale } from '../src/render/director';
import { Camera } from '../src/render/camera';
import { standBands } from '../src/render/backdrop';
import { DOUBLES_HALF_W, HALF_L } from '../src/match/constants';

const SCREENS: [number, number][] = [[1280, 720], [390, 844], [844, 390], [2532, 1170]];
/** L'image agrandie couvre-t-elle tout l'écran ? */
const covers = (v: { zoom: number; ox: number; oy: number }, w: number, h: number): boolean =>
  v.zoom >= 1 && Math.abs(v.ox) <= ((v.zoom - 1) * w) / 2 + 1e-6 && Math.abs(v.oy) <= ((v.zoom - 1) * h) / 2 + 1e-6;

describe('réalisation du match', () => {
  it('l’entrée part du haut du décor, se termine au cadre de jeu et ne montre jamais le bord de l’image', () => {
    for (const [w, h] of SCREENS) {
      const start = introView(0, w, h);
      expect(start.zoom).toBeGreaterThan(1.6);
      expect(start.oy).toBeGreaterThan(0); // image poussée vers le bas : on regarde le haut du décor
      let prev = start.zoom;
      for (let t = 0; t <= INTRO_S; t += 0.05) {
        const v = introView(t, w, h);
        expect(covers(v, w, h)).toBe(true);
        expect(v.zoom).toBeLessThanOrEqual(prev + 1e-9);
        prev = v.zoom;
      }
      const end = introView(INTRO_S, w, h);
      expect(end.zoom).toBeCloseTo(restZoom(w, h), 6);
      expect(end.ox).toBeCloseTo(0, 6);
      expect(end.oy).toBeCloseTo(0, 6);
    }
  });

  it('clampView ramène tout décalage excessif dans la marge', () => {
    const v = clampView({ zoom: 1.1, ox: 9999, oy: -9999 }, 1000, 500);
    expect(v.ox).toBeCloseTo(50);
    expect(v.oy).toBeCloseTo(-25);
    expect(clampView({ zoom: 0.5, ox: 3, oy: 3 }, 100, 100)).toEqual({ zoom: 1, ox: 0, oy: 0 });
  });

  it('le cadre couvre toujours l’écran, quoi qu’il arrive pendant le match', () => {
    for (const [w, h] of SCREENS) {
      const d = new Director();
      d.startIntro();
      let seed = 7;
      const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 900; i++) {
        if (i % 97 === 50) d.point(i % 2 ? 'decisif' : 'fort', rnd() * 1.4 - 0.2, rnd() * 1.4 - 0.2);
        d.update(1 / 60, rnd() * 4 - 2, i % 300 > 150);
        expect(covers(d.view(w, h), w, h)).toBe(true);
      }
    }
  });

  it('l’entrée se passe d’un appui et dure 2,6 s sinon', () => {
    const d = new Director();
    expect(d.introActive).toBe(false);
    d.startIntro();
    expect(d.introActive).toBe(true);
    d.update(1, 0, false);
    expect(d.introActive).toBe(true);
    expect(d.introK).toBeCloseTo(1 / INTRO_S);
    d.skipIntro();
    expect(d.introActive).toBe(false);
    d.startIntro();
    for (let i = 0; i < 160; i++) d.update(1 / 60, 0, false);
    expect(d.introActive).toBe(false);
  });

  it('un point décisif déclenche un ralenti qui revient à la vitesse normale, un point ordinaire non', () => {
    const d = new Director();
    d.point('fort', 0.5, 0.5);
    expect(d.timeScale).toBe(1);
    d.point('decisif', 0.3, 0.6);
    expect(d.timeScale).toBeCloseTo(0.3);
    expect(d.view(1280, 720).zoom).toBeGreaterThan(REST_ZOOM + 0.1);
    let prev = d.timeScale;
    for (let i = 0; i < 80; i++) {
      d.update(1 / 60, 0, false);
      expect(d.timeScale).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = d.timeScale;
    }
    expect(d.timeScale).toBe(1);
    for (let i = 0; i < 240; i++) d.update(1 / 60, 0, false);
    expect(d.view(1280, 720).zoom).toBeCloseTo(REST_ZOOM, 3);
  });

  it('en mode calme (IA en accéléré), ni ralenti ni mouvement de cadre', () => {
    const d = new Director();
    d.calm = true;
    d.point('decisif', 0.2, 0.2);
    expect(d.timeScale).toBe(1);
    expect(d.view(800, 600)).toEqual({ zoom: 1, ox: 0, oy: 0 });
    expect(d.cheer).toBe(1); // le public, lui, se lève quand même
  });

  it('le cadre suit la balle et se resserre sur les balles de set et de match', () => {
    const d = new Director();
    for (let i = 0; i < 120; i++) d.update(1 / 60, 1, false);
    const right = d.view(1280, 720);
    expect(right.ox).toBeLessThan(-2); // balle à droite : l'image glisse vers la gauche
    for (let i = 0; i < 240; i++) d.update(1 / 60, 0, true);
    expect(d.view(1280, 720).zoom).toBeGreaterThan(right.zoom + 0.02);
  });

  it('slowScale et crowdLift restent dans leurs bornes', () => {
    expect(slowScale(0, 1)).toBe(1);
    expect(slowScale(1, 1.1)).toBeCloseTo(0.3);
    expect(slowScale(0.1, 1.1)).toBeGreaterThan(0.7);
    expect(crowdLift(0, 3, 1, 2)).toBe(0);
    let max = 0;
    for (let c = 0; c < 28; c++) for (let t = 0; t < 2; t += 0.03) {
      const l = crowdLift(1, c, c % 5, t);
      expect(l).toBeGreaterThanOrEqual(0);
      expect(l).toBeLessThanOrEqual(1);
      max = Math.max(max, l);
    }
    expect(max).toBeGreaterThan(0.9);
    // Une ola : deux blocs voisins ne sautent pas en même temps.
    expect(crowdLift(1, 0, 0, 0.2)).not.toBeCloseTo(crowdLift(1, 4, 0, 0.2), 2);
  });
});

describe('stade', () => {
  it('les rangs du fond s’empilent de bas en haut, au-dessus du court, sur tous les écrans', () => {
    for (const [w, h] of SCREENS) {
      const cam = new Camera();
      cam.fit({ w, h, top: 80, bottom: 20 });
      const bands = standBands(cam);
      expect(bands).toHaveLength(5);
      const baseline = cam.project(0, HALF_L, 0).y;
      for (let i = 0; i < bands.length; i++) {
        expect(bands[i]!.bottom).toBeGreaterThan(bands[i]!.top);
        expect(bands[i]!.bottom).toBeLessThan(baseline);
        if (i) expect(bands[i]!.bottom).toBeLessThanOrEqual(bands[i - 1]!.top + 0.5);
      }
    }
  });

  it('l’œil de la caméra reste derrière la ligne de fond du joueur', () => {
    const cam = new Camera();
    cam.fit({ w: 844, h: 390, top: 60, bottom: 20 });
    expect(cam.eyeY).toBeLessThan(-HALF_L - 5);
  });

  it('au téléphone tenu droit, la caméra se rapproche d’un quart sans perdre le court', () => {
    for (const [w, h] of [[390, 844], [412, 915], [360, 780]] as [number, number][]) {
      expect(restZoom(w, h)).toBe(PORTRAIT_ZOOM);
      const cam = new Camera();
      const top = 78 + h * 0.08;
      const bottom = 190;
      cam.fit({ w, h, top, bottom });
      const d = new Director();
      for (const fond of [-1, 0, 1]) {
        for (let i = 0; i < 240; i++) d.update(1 / 60, 0, false, fond);
        const v = d.view(w, h);
        expect(v.zoom).toBeCloseTo(PORTRAIT_ZOOM, 3);
        const ecran = (x: number, y: number, z: number) => {
          const q = cam.project(x, y, z);
          return { x: w / 2 + v.ox + (q.x - w / 2) * v.zoom, y: h / 2 + v.oy + (q.y - h / 2) * v.zoom };
        };
        // Les quatre coins du court en double restent dans l'écran, au-dessus des commandes tactiles.
        for (const [x, y] of [[-DOUBLES_HALF_W, -HALF_L], [DOUBLES_HALF_W, -HALF_L], [-DOUBLES_HALF_W, HALF_L], [DOUBLES_HALF_W, HALF_L]] as [number, number][]) {
          const p = ecran(x, y, 0);
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(w);
          expect(p.y).toBeGreaterThan(top);
          expect(p.y).toBeLessThan(h - bottom + 60);
        }
        // Le joueur du bas, debout sur sa ligne de fond, mesure un quart de plus qu'avant.
        const pieds = cam.project(0, -HALF_L, 0);
        const tete = cam.project(0, -HALF_L, 1.8);
        expect((pieds.y - tete.y) * v.zoom).toBeGreaterThan((pieds.y - tete.y) * REST_ZOOM * 1.18);
      }
    }
    // Écran court (16:9) : pas la hauteur libre, le cadre ne change pas.
    expect(restZoom(360, 640)).toBeCloseTo(REST_ZOOM, 6);
    expect(restZoom(1280, 720)).toBe(REST_ZOOM);
    expect(restZoom(844, 390)).toBe(REST_ZOOM);
  });

  it('la caméra rapprochée suit la balle en profondeur ; en paysage, le cadre ne bouge pas', () => {
    const fond = (w: number, h: number, depth: number): number => {
      const d = new Director();
      for (let i = 0; i < 240; i++) d.update(1 / 60, 0, false, depth);
      return d.view(w, h).oy;
    };
    expect(fond(390, 844, 1)).toBeGreaterThan(30);
    expect(fond(390, 844, -1)).toBeLessThan(-15);
    expect(fond(390, 844, 0)).toBeCloseTo(0, 6);
    expect(fond(1280, 720, 1)).toBeCloseTo(0, 6);
  });

  it('un bel échange (10 frappes) conclu par un coup gagnant passe au ralenti', () => {
    expect(BEL_ECHANGE).toBe(10);
    expect(beauEchange(10, true)).toBe(true);
    expect(beauEchange(14, true)).toBe(true);
    expect(beauEchange(9, true)).toBe(false);
    expect(beauEchange(15, false)).toBe(false);
  });
});
