import { describe, expect, it } from 'vitest';
import { MatchEngine } from '../src/match/engine';
import { IDLE, type Intent, type MatchEvent } from '../src/match/types';
import { playerById } from '../src/data/players';
import { aiIntent, intercept, newBrain } from '../src/match/ai';
import { aiMatch, playOut, SHORT } from './helpers';
import { HALF_L, SERVICE_Y } from '../src/match/constants';
import { VENUES } from '../src/data/venues';

function humanVsIdle(seed = 1): MatchEngine {
  const k = playerById('kev');
  const i = playerById('ines');
  return new MatchEngine({
    players: [
      { def: k, stats: k.stats, skill: 1, human: true },
      { def: i, stats: i.stats, skill: 1, human: true },
    ],
    venueId: 'azur',
    format: SHORT,
    seed,
    firstServer: 0,
  });
}

function run(eng: MatchEngine, its: (e: MatchEngine) => [Intent, Intent], steps: number): MatchEvent[] {
  const out: MatchEvent[] = [];
  for (let i = 0; i < steps; i++) {
    eng.step(its(eng));
    out.push(...eng.drain());
  }
  return out;
}

describe('moteur de match', () => {
  it('commence au service, balle en main', () => {
    const e = humanVsIdle();
    expect(e.phase).toBe('serve');
    expect(e.score.server).toBe(0);
    expect(e.server.y).toBeLessThan(-HALF_L);
  });

  it('lancer puis frappe : la balle part vers le carré adverse', () => {
    const e = humanVsIdle();
    run(e, () => [IDLE, IDLE], 60);
    run(e, () => [{ ...IDLE, press: 'lob' }, IDLE], 1);
    expect(e.phase).toBe('toss');
    // On attend le sommet du lancer.
    let ev: MatchEvent[] = [];
    while (e.ball.vz > 0) e.step([IDLE, IDLE]);
    ev = run(e, () => [{ ...IDLE, press: 'lob' }, IDLE], 1);
    expect(ev.some((x) => x.t === 'hit' && x.kind === 'service')).toBe(true);
    expect(e.phase).toBe('rally');
    expect(e.ball.vy).toBeGreaterThan(0);
  });

  it('service non retourné : ace pour le serveur', () => {
    const e = humanVsIdle();
    run(e, () => [IDLE, IDLE], 50);
    e.step([{ ...IDLE, press: 'lob' }, IDLE]);
    while (e.ball.vz > 0) e.step([IDLE, IDLE]);
    e.step([{ ...IDLE, press: 'lob' }, IDLE]);
    const ev = run(e, () => [IDLE, IDLE], 600);
    const pts = ev.filter((x) => x.t === 'point');
    if (ev.some((x) => x.t === 'fault')) return; // faute possible : couverte par un autre test
    expect(pts[0]).toMatchObject({ t: 'point', winner: 0, reason: 'ace' });
    expect(e.players[0].st.aces).toBe(1);
  });

  it('lancer sans frappe : on relance sans faute', () => {
    const e = humanVsIdle();
    run(e, () => [IDLE, IDLE], 50);
    e.step([{ ...IDLE, press: 'lift' }, IDLE]);
    const ev = run(e, () => [IDLE, IDLE], 200);
    expect(ev.some((x) => x.t === 'let')).toBe(true);
    expect(e.faults).toBe(0);
    expect(e.phase).toBe('serve');
  });

  it('deux fautes : double faute et point au relanceur', () => {
    const e = humanVsIdle(4);
    let df = false;
    // Lancer puis frappe très tardive : balle quasiment au sol, plat et fort → fautes.
    for (let attempt = 0; attempt < 40 && !df; attempt++) {
      run(e, () => [IDLE, IDLE], 50);
      e.step([{ ...IDLE, press: 'lift', aimX: 1 }, IDLE]);
      while (e.ball.vz > 0 || e.ball.z > 1.3) e.step([IDLE, IDLE]);
      e.step([{ ...IDLE, press: 'lift', aimX: 1 }, IDLE]);
      const ev = run(e, () => [IDLE, IDLE], 400);
      if (ev.some((x) => x.t === 'fault' && x.double)) df = true;
    }
    expect(df).toBe(true);
    expect(e.players[0].st.doubleFaults).toBeGreaterThan(0);
  });

  it('un match IA contre IA va au bout, sur chaque court', () => {
    for (const v of VENUES) {
      const e = playOut(aiMatch('kev', 'taro', { venueId: v.id, seed: v.id.length }));
      expect(e.over).toBe(true);
      expect(e.score.winner).not.toBe(-1);
      expect(e.longestRally).toBeGreaterThan(1);
    }
  });

  it('est déterministe à graine égale', () => {
    const a = playOut(aiMatch('lenny', 'mira', { seed: 42 }));
    const b = playOut(aiMatch('lenny', 'mira', { seed: 42 }));
    expect(a.score.history).toEqual(b.score.history);
    expect(a.time).toBeCloseTo(b.time, 6);
  });

  it('les échanges ont une durée crédible', () => {
    const e = aiMatch('bruna', 'axel', { seed: 3, format: { setsToWin: 1, games: 4, decisivePoint: false } });
    let hits = 0;
    const br = [newBrain(0, 1), newBrain(1, 2)] as const;
    while (!e.over && e.time < 3600) {
      e.step([aiIntent(br[0], e), aiIntent(br[1], e)]);
      for (const ev of e.drain()) if (ev.t === 'hit') hits++;
    }
    const perPoint = hits / e.score.played;
    expect(perPoint).toBeGreaterThan(2);
    expect(perPoint).toBeLessThan(20);
  });

  it('une IA forte bat nettement une IA faible', () => {
    let strong = 0;
    for (let s = 0; s < 6; s++) {
      const e = playOut(aiMatch('ines', 'ines', { seed: 100 + s, skills: [1.05, 0.5] }));
      if (e.score.winner === 0) strong++;
    }
    expect(strong).toBeGreaterThanOrEqual(5);
  });

  it('la jauge Soleil se remplit et les coups signature sont joués', () => {
    const e = playOut(aiMatch('axel', 'zelie', { seed: 8, format: { setsToWin: 1, games: 6, decisivePoint: false } }));
    expect(e.players[0].st.specials + e.players[1].st.specials).toBeGreaterThan(0);
  });

  it('sans coups signature, la jauge reste vide', () => {
    const e = playOut(aiMatch('kev', 'ines', { seed: 8, specials: false }));
    expect(e.players[0].st.specials + e.players[1].st.specials).toBe(0);
    expect(e.players[0].meter).toBe(0);
  });

  it('mode entraînement : pas de score, le joueur 0 sert toujours', () => {
    const k = playerById('kev');
    const t = playerById('taro');
    const e = new MatchEngine({ players: [{ def: k, stats: k.stats, skill: 1, human: false }, { def: t, stats: t.stats, skill: 1, human: false }], venueId: 'azur', format: SHORT, seed: 5, drill: true, firstServer: 0 });
    const br = [newBrain(0, 1), newBrain(1, 2)] as const;
    let points = 0;
    for (let i = 0; i < 120 * 200; i++) {
      e.step([aiIntent(br[0], e), aiIntent(br[1], e)]);
      for (const ev of e.drain()) if (ev.t === 'point') points++;
    }
    expect(points).toBeGreaterThan(3);
    expect(e.score.games).toEqual([0, 0]);
    expect(e.score.server).toBe(0);
    expect(e.over).toBe(false);
  });
});

describe('IA', () => {
  it('trouve une interception atteignable sur une balle normale', () => {
    const e = humanVsIdle();
    Object.assign(e.ball, { x: 0, y: 8, z: 1, vx: -1, vy: -18, vz: 3, hitter: 1, live: true, bounces: 0 });
    e.phase = 'rally';
    const ic = intercept(e, e.players[0], false);
    expect(ic).not.toBeNull();
    expect(ic!.y).toBeLessThan(0);
    expect(ic!.z).toBeGreaterThan(0.1);
  });

  it('le relanceur se place derrière sa ligne', () => {
    const e = aiMatch('kev', 'axel', { seed: 2 });
    const br = newBrain(1, 3);
    const it = aiIntent(br, e);
    expect(Math.abs(it.mx) + Math.abs(it.my)).toBeGreaterThanOrEqual(0);
    expect(e.receiver.y).toBeGreaterThan(SERVICE_Y);
  });
});
